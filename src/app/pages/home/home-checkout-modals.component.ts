import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    HostListener,
    OnDestroy,
    QueryList,
    ViewChildren,
    effect,
    inject,
    input,
    signal
} from '@angular/core';
import { CommonModule, CurrencyPipe, DatePipe } from '@angular/common';
import { FormsModule, NgModel } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { DropdownModule } from 'primeng/dropdown';
import { InputTextModule } from 'primeng/inputtext';
import { TextareaModule } from 'primeng/textarea';
import { TagModule } from 'primeng/tag';
import { MessageService } from 'primeng/api';
import { lastValueFrom } from 'rxjs';
import { OrderService } from '../../core/services/order/order.service';
import { CartService } from '../../core/services/cart/cart.service';
import { PaymentService } from '../../core/services/payment/payment.service';
import { ProductService } from '../../core/services/product/product.service';
import { GtagService } from '../../core/services/gtag/gtag.service';
import { JourneyService } from '../../core/services/tracking/journey.service';
import { District, districts } from '../../data/bangladesh-data';
import { CartItem } from '../../models/cart.model';
import { Order } from '../../models/order.model';

@Component({
    selector: 'app-home-checkout-modals',
    imports: [
        CommonModule,
        FormsModule,
        ButtonModule,
        DialogModule,
        DropdownModule,
        InputTextModule,
        TextareaModule,
        TagModule,
        CurrencyPipe,
        DatePipe
    ],
    templateUrl: './home-checkout-modals.component.html',
    styleUrls: ['./home-checkout-modals.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class HomeCheckoutModalsComponent implements OnDestroy {
    static readonly QUOTE_OWNER = 'home-checkout-modal';
    checkoutRequested = input(false);

    loading = signal<boolean>(false);
    displayCheckoutModal = false;
    displayOrderSuccessModal = false;
    displayPaymentMethodModal = false;
    displayPaymentSuccessModal = false;
    displayTrackOrderModal = false;
    displayFinalSuccessModal = false;
    displayCodConfirmModal = false;
    selectedPaymentMethod: 'COD' | 'bKash' | null = null;
    isPaymentSelected = false;
    bkashTrxId = '';
    bkashPhone = '';
    trackPhone = '';
    trackedOrders = signal<Order[]>([]);
    trackingLoading = signal<boolean>(false);
    hasSearched = signal<boolean>(false);
    deliveryLocation: 'Inside Dhaka' | 'Outside Dhaka' = 'Inside Dhaka';
    currentDeliveryCharge = 0;
    districts: District[] = districts;
    subDistricts: string[] = [];
    placedOrderId = '';
    placedOrderNumber = '';
    private checkoutIdempotencyKey = '';
    private lastCheckoutSignature = '';
    currentPaymentId: number | null = null;
    transactionId = '';
    emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
    phoneRegex = /^(?:\+88|88)?(01[3-9]\d{8})$/; // Bangladeshi Phone Number
    postalCodeRegex = /^\d{4}$/; // Exact 4 digits

    couponInput = '';
    appliedCouponCode = '';

    get quote() {
        return this.cartService.quote();
    }
    get quoteLoading() {
        return this.cartService.quoteLoading();
    }
    get quoteError(): string | null {
        return this.cartService.quoteError();
    }
    get quoteProblems(): string[] {
        return this.quote?.problems || [];
    }
    get subtotalAmount(): number {
        if (this.quote?.subtotal != null) return Number(this.quote.subtotal);
        return this.cartService.subTotal();
    }
    get productDiscountAmount(): number {
        return Number(this.quote?.product_discount || 0);
    }
    get comboSavingsAmount(): number {
        return Number(this.quote?.combo_discount || 0);
    }
    get couponDiscountAmount(): number {
        return Number(this.quote?.coupon?.discount || 0);
    }
    get deliveryAmount(): number {
        if (this.quote?.delivery_charge != null) return Number(this.quote.delivery_charge);
        return this.currentDeliveryCharge;
    }
    get totalAmount(): number {
        if (this.quote?.total != null) return Number(this.quote.total);
        return this.getTotalPrice();
    }

    applyCoupon() {
        const code = this.couponInput.trim();
        if (!code) return;
        this.appliedCouponCode = code;
        this.cartService.fetchQuote(this.checkoutForm.district, this.checkoutForm.phoneNumber, this.appliedCouponCode);
    }

    removeCoupon() {
        this.appliedCouponCode = '';
        this.couponInput = '';
        this.cartService.fetchQuote(this.checkoutForm.district, this.checkoutForm.phoneNumber, null);
    }

    @ViewChildren(NgModel) formControls!: QueryList<NgModel>;

    checkoutForm = {
        fullName: '',
        email: '',
        phoneNumber: '',
        district: '',
        subDistrict: '',
        postalCode: '',
        fullAddress: '',
        additionalInfo: ''
    };

    constructor(
        private orderService: OrderService,
        private messageService: MessageService,
        private paymentService: PaymentService,
        private productService: ProductService,
        public cartService: CartService,
        private gtagService: GtagService,
        private journeyService: JourneyService,
        private cdr: ChangeDetectorRef
    ) {
        effect(() => {
            if (this.checkoutRequested()) {
                this.openCheckout();
            }
        });
    }

    ngOnDestroy() {
        this.armAbandonClockIfActive();
        this.cartService.setQuoteWanted(HomeCheckoutModalsComponent.QUOTE_OWNER, false);
    }

    onCheckoutModalHide() {
        this.displayCheckoutModal = false;
        this.cartService.setQuoteWanted(HomeCheckoutModalsComponent.QUOTE_OWNER, false);
    }

    @HostListener('window:beforeunload', ['$event'])
    onBeforeUnload() {
        this.armAbandonClockIfActive();
    }

    private armAbandonClockIfActive() {
        if (!this.displayOrderSuccessModal || this.cartService.isEmpty()) {
            return;
        }
        this.cartService.markCheckoutLeft();
    }

    // Replaces confirmPayment and integration into placeOrder
    get isFormAndPaymentValid(): boolean {
        let valid = this.isCheckoutFormValid && this.isPaymentSelected;
        return valid;
    }

    get isCheckoutFormValid(): boolean {
        const { fullName, email, phoneNumber, district, postalCode, fullAddress, subDistrict } = this.checkoutForm;

        // Basic existence check (Removed postalCode form strict requirements)
        const basicValidation = fullName && email && phoneNumber && district && fullAddress;

        // Sub-district check
        const subDistrictValidation = this.subDistricts.length > 0 ? !!subDistrict : true;

        const isEmailValid = !email || this.emailRegex.test(email);
        const isPhoneValid = this.phoneRegex.test(phoneNumber);
        // Postal code is optional, but if present must be valid
        const isPostalCodeValid = !postalCode || this.postalCodeRegex.test(postalCode);

        const isValid = !!(basicValidation && subDistrictValidation && isEmailValid && isPhoneValid && isPostalCodeValid);

        return isValid;
    }

    openCheckout() {
        if (this.cartService.isEmpty()) {
            this.messageService.add({ severity: 'warn', summary: 'Cart is Empty', detail: 'Add items to cart first' });
            return;
        }
        this.cartService.setQuoteWanted(HomeCheckoutModalsComponent.QUOTE_OWNER, true);
        // The quote is the authority on price and stock; it reports "no longer for sale"
        // and "only N left". Refreshing every cart line separately cost one request per
        // line and bought nothing (B7).
        this.cartService.fetchQuote(this.checkoutForm.district, this.checkoutForm.phoneNumber, this.appliedCouponCode);

        // Reset payment method to default to ensure modal logic works
        this.resetIdempotencyKey();
        this.selectedPaymentMethod = null;
        this.displayCheckoutModal = true;
    }

    onDistrictChange(event: any) {
        const districtName = event.value;
        const selectedDistrict = this.districts.find(d => d.name === districtName);
        this.subDistricts = selectedDistrict ? selectedDistrict.subDistricts : [];
        this.checkoutForm.subDistrict = '';

        // Automated Delivery Charge Calculation
        if (districtName === 'Tangail') {
            this.currentDeliveryCharge = 70;
            this.deliveryLocation = 'Inside Dhaka';
        } else {
            this.currentDeliveryCharge = 130;
            this.deliveryLocation = 'Outside Dhaka';
        }
        this.cartService.fetchQuote(districtName, this.checkoutForm.phoneNumber, this.appliedCouponCode);
    }

    onPhoneNumberChange(val: string) {
        this.checkoutForm.phoneNumber = val;
        this.cartService.fetchQuote(this.checkoutForm.district, val, this.appliedCouponCode);
    }

    updateQuantity(item: CartItem, change: number) {
        this.cartService.updateQuantity(item, change);
    }

    getSubTotal(): number {
        return this.cartService.subTotal();
    }

    getTotalPrice(): number {
        return this.getSubTotal() + this.currentDeliveryCharge;
    }

    placeOrder() {
        // The amount shown must be the amount charged. A quote that is still loading,
        // that failed, or that no longer describes the cart cannot be charged.
        if (!this.cartService.canCheckout()) {
            this.messageService.add({
                life: 2000,
                severity: 'error',
                summary: 'Pricing Not Ready',
                detail: this.quoteError || 'Wait for the cart to be priced before placing the order.'
            });
            return;
        }

        if (this.quoteProblems.length > 0) {
            this.messageService.add({
                severity: 'error',
                summary: 'Action Required',
                detail: this.quoteProblems[0]
            });
            return;
        }

        if (!this.isCheckoutFormValid) {
            this.messageService.add({
                life: 2000,
                severity: 'error',
                summary: 'Validation Error',
                detail: 'Please fill all required fields correctly.'
            });

            // Mark all fields as touched to trigger UI validation messages
            if (this.formControls) {
                this.formControls.forEach(control => {
                    control.control.markAsTouched();
                });
            }
            return;
        }

        // Close the checkout modal and open the payment selection modal
        this.displayCheckoutModal = false;
        this.cartService.setQuoteWanted(HomeCheckoutModalsComponent.QUOTE_OWNER, false);
        this.displayOrderSuccessModal = true;
        this.journeyService.track('begin_checkout');
        this.selectedPaymentMethod = null;
        this.bkashPhone = this.checkoutForm.phoneNumber;
        // Reset placedOrderId to ensure a new order is created
        this.placedOrderId = '';
    }

    trackOrder() {
        if (!this.trackPhone) {
            this.showError('Please enter a phone number or order number');
            return;
        }

        const input = this.trackPhone.trim().toUpperCase();
        this.trackingLoading.set(true);
        this.hasSearched.set(true);

        if (input.startsWith('ORD-')) {
            // Track by order number
            this.orderService.trackOrderByNumber(input).subscribe({
                next: (order) => {
                    this.trackedOrders.set(order ? [order] : []);
                    this.trackingLoading.set(false);
                    this.cdr.markForCheck();
                },
                error: (err) => {
                    console.error('Tracking by number failed', err);
                    this.trackedOrders.set([]);
                    this.trackingLoading.set(false);
                    this.showError('Order number not found.');
                    this.cdr.markForCheck();
                }
            });
        } else {
            // Track by phone
            this.orderService.trackOrdersByPhone(this.trackPhone).subscribe({
                next: (orders) => {
                    this.trackedOrders.set(orders.sort((a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()));
                    this.trackingLoading.set(false);
                    this.cdr.markForCheck();
                },
                error: (err) => {
                    console.error('Tracking failed', err);
                    this.trackedOrders.set([]);
                    this.trackingLoading.set(false);
                    this.cdr.markForCheck();
                }
            });
        }
    }

    showError(msg: any, status?: number) {
        let detail = msg;
        if (typeof msg === 'object' && msg !== null) {
            try {
                detail = JSON.stringify(msg);
            } catch (e) {
                detail = String(msg);
            }
        }
        const summary = status ? `Error (${status})` : 'Validation Error';
        this.messageService.add({ severity: 'error', summary: summary, detail: detail });
    }

    resetCheckoutForm() {
        this.checkoutForm = {
            fullName: '',
            email: '',
            phoneNumber: '',
            district: '',
            subDistrict: '',
            postalCode: '',
            fullAddress: '',
            additionalInfo: ''
        };
        this.subDistricts = [];
        this.isPaymentSelected = false;
        this.selectedPaymentMethod = null;
        this.displayCodConfirmModal = false;
        this.bkashTrxId = '';
        this.bkashPhone = '';
        this.resetIdempotencyKey();
    }

    private getOrCreateIdempotencyKey(): string {
        const signature = JSON.stringify({
            phone: this.checkoutForm.phoneNumber,
            address: this.checkoutForm.fullAddress,
            items: this.cartService.cart().map(i => ({ id: i.product?.id, q: i.quantity })),
            combos: this.cartService.combos().map(c => ({ id: c.combo.id, q: c.quantity, picks: c.picks })),
            coupon: this.appliedCouponCode
        });
        if (!this.checkoutIdempotencyKey || this.lastCheckoutSignature !== signature) {
            this.checkoutIdempotencyKey = crypto.randomUUID();
            this.lastCheckoutSignature = signature;
        }
        return this.checkoutIdempotencyKey;
    }

    private resetIdempotencyKey() {
        this.checkoutIdempotencyKey = '';
        this.lastCheckoutSignature = '';
    }

    selectPaymentMethod(method: 'COD' | 'bKash') {
        this.selectedPaymentMethod = method;
        this.isPaymentSelected = true;

        if (method === 'COD') {
            this.displayCodConfirmModal = true;
        }
    }

    cancelCOD() {
        this.displayCodConfirmModal = false;
        this.selectedPaymentMethod = null;
        this.isPaymentSelected = false;
    }

    async proceedWithCOD() {
        this.displayCodConfirmModal = false;
        await this.confirmCOD();
    }

    async confirmCOD() {
        if (!this.cartService.canCheckout()) {
            this.showError(this.quoteError || 'The cart total is not up to date yet. Please try again.');
            return;
        }
        this.loading.set(true);
        const orderData = this.prepareOrderData('COD');

        try {
            const order = await lastValueFrom(this.orderService.createOrder(orderData, this.getOrCreateIdempotencyKey()));
            this.placedOrderId = order.id || '';
            this.placedOrderNumber = order.orderNumber || this.placedOrderId;

            // Since it's COD, we can directly show success
            this.messageService.add({
                life: 2000,
                severity: 'success',
                summary: 'Order Confirmed',
                detail: 'Your COD order has been placed successfully.'
            });
            this.displayOrderSuccessModal = false;
            this.displayFinalSuccessModal = true;
            this.cdr.markForCheck();

            // Clear cart and reset
            const cartItems = [...this.cartService.cart()];
            this.gtagService.trackPurchase(this.placedOrderNumber || this.placedOrderId, this.getTotalPrice(), cartItems);
            this.cartService.clearAbandonClock();
            this.cartService.clearCart();
            this.resetCheckoutForm();
        } catch (err) {
            console.error('COD Order creation failed', err);
            this.showError('Failed to place order. Please try again.');
        } finally {
            this.loading.set(false);
        }
    }

    async submitBkashPayment() {
        if (!this.bkashTrxId || !this.bkashPhone) {
            this.showError('Transaction ID and Phone Number are required');
            return;
        }

        const cleanTrx = this.bkashTrxId.toUpperCase().trim();
        if (!/^[A-Z0-9]{10}$/.test(cleanTrx)) {
            this.showError('bKash Transaction ID must be exactly 10 alphanumeric characters (e.g. BL99K7M80J)');
            return;
        }

        if (!this.cartService.canCheckout()) {
            this.showError(this.quoteError || 'The cart total is not up to date yet. Please try again.');
            return;
        }

        this.loading.set(true);

        // Step 1: Create the order if it doesn't exist yet
        if (!this.placedOrderId) {
            const orderData = this.prepareOrderData('bKash');
            try {
                const order = await lastValueFrom(this.orderService.createOrder(orderData, this.getOrCreateIdempotencyKey()));
                this.placedOrderId = order.id || '';
                this.placedOrderNumber = order.orderNumber || this.placedOrderId;
            } catch (err) {
                console.error('bKash Order creation failed', err);
                this.showError('Failed to create order before payment. Please try again.');
                this.loading.set(false);
                return;
            }
        }

        const oid = this.placedOrderId;

        // Sanitize phone number
        let cleanPhone = this.bkashPhone.replace(/\D/g, '');
        if (cleanPhone.length > 11) {
            cleanPhone = cleanPhone.slice(-11);
        }

        const payload = {
            transaction_id: cleanTrx,
            sender_phone: cleanPhone
        };

        // Step 2: Submit the transaction details
        try {
            await lastValueFrom(this.orderService.submitTrx(oid, payload, this.checkoutForm.phoneNumber));

            // Success Logic
            this.messageService.add({
                life: 2000,
                severity: 'success',
                summary: 'Payment Submitted',
                detail: 'Your payment has been submitted for verification.'
            });
            this.displayOrderSuccessModal = false;
            this.displayFinalSuccessModal = true;
            this.cdr.markForCheck();

            // Clear cart and reset
            const cartItems = [...this.cartService.cart()];
            this.gtagService.trackPurchase(this.placedOrderNumber || this.placedOrderId, this.getTotalPrice(), cartItems);
            this.cartService.clearAbandonClock();
            this.cartService.clearCart();
            this.resetCheckoutForm();
        } catch (err: any) {
            console.error('Payment submission failed:', err);
            let detailedError = 'Failed to submit payment. Please check your Transaction ID and try again.';
            if (err.error?.detail) {
                detailedError = typeof err.error.detail === 'string' ? err.error.detail : JSON.stringify(err.error.detail);
            }
            this.showError(detailedError, err.status);
            // Note: We leave placedOrderId so the user can retry submitting the transaction
        } finally {
            this.loading.set(false);
        }
    }

    copyBkashNumber(num: string) {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
            navigator.clipboard.writeText(num).then(() => {
                this.messageService.add({
                    severity: 'info',
                    summary: 'Copied',
                    detail: 'bKash number copied to clipboard!'
                });
            }).catch(() => {});
        }
    }

    private prepareOrderData(paymentMethod: 'COD' | 'bKash'): any {
        return {
            ...this.checkoutForm,
            items: this.cartService.cart(),
            combos: this.cartService.combos().map(c => ({
                combo_id: c.combo.id,
                quantity: c.quantity,
                ...(c.picks && c.picks.length ? { picks: c.picks } : {})
            })),
            couponCode: this.appliedCouponCode || undefined,
            totalAmount: this.totalAmount,
            status: 'Pending' as 'Pending',
            paymentMethod: paymentMethod,
            deliveryLocation: this.deliveryLocation,
            deliveryCharge: this.deliveryAmount,
            orderDate: new Date()
        };
    }
}
