import { CartComponent } from './cart.component';

describe('CartComponent cash memo names', () => {
    let component: any;
    let cartItems: any[];
    let cartCombos: any[];

    beforeEach(() => {
        cartItems = [{ product: { id: 'shared', name: 'Cart product', price: 999 }, quantity: 9 }];
        cartCombos = [{
            combo: {
                id: 'catalog-combo',
                items: [
                    { product: { id: 'shared', name: 'Cart product', price: 999 }, quantity: 8 },
                    { product: { id: 'combo-only', name: 'Bundle product', price: 888 }, quantity: 7 }
                ]
            },
            quantity: 6
        }];
        component = Object.create(CartComponent.prototype);
        component.cartService = { cart: () => cartItems, combos: () => cartCombos };
        component.checkoutForm = { fullName: 'Customer' };
        component.createdOrderObj = {
            items: [
                { product: { id: 'combo-only', name: '' }, quantity: 2, unit_price: 120,
                    price_at_purchase: 150, discount_per_unit: 30, combo_discount_per_unit: 10,
                    order_combo_id: 'sold-combo-1' },
                { product: { id: 'shared', name: '' }, quantity: 3, unit_price: 200,
                    price_at_purchase: 250, discount_per_unit: 50, order_combo_id: null },
                { product_id: 'shared', quantity: 4, unit_price: 180,
                    price_at_purchase: 250, discount_per_unit: 70, order_combo_id: 'sold-combo-2' }
            ],
            combos: [{ id: 'sold-combo-1', name: 'Bundle Offer' }],
            combo_savings: 20,
            deliveryCharge: 70,
            totalAmount: 1630,
            discountAmount: 100
        };
    });

    for (const method of ['Cash on Delivery', 'bKash']) {
        it(`snapshots named standalone and combo lines for ${method} before cart clearing`, () => {
            component.saveCashMemoData(method);
            cartItems.length = 0;
            cartCombos.length = 0;

            expect(component.orderedItems.map((item: any) => item.product.name))
                .toEqual(['Bundle product', 'Cart product', 'Cart product']);
            expect(component.orderPaymentMethod).toBe(method);
            expect(component.orderFormSnapshot).toEqual({ fullName: 'Customer' });
            expect(component.orderFormSnapshot).not.toBe(component.checkoutForm);
        });
    }

    it('matches shuffled lines by ID, preserving sold rows and all non-name fields', () => {
        const original = structuredClone(component.createdOrderObj);
        component.saveCashMemoData('Cash on Delivery');

        const expected = structuredClone(original.items);
        expected[0].product.name = 'Bundle product';
        expected[1].product.name = 'Cart product';
        expected[2].product = { name: 'Cart product' };
        expect(component.orderedItems).toEqual(expected);
        expect(component.createdOrderObj).toEqual(original);
        expect(component.orderCombos).toEqual(original.combos);
        expect(component.orderComboSavings).toBe(20);
        expect(component.orderDeliveryCharge).toBe(70);
        expect(component.orderTotal).toBe(1630);
        expect(component.orderDiscount).toBe(100);
    });

    it('preserves saved nested names, item names and product titles', () => {
        const items = [
            { product: { id: 'shared', name: 'Sold name' } },
            { product: { id: 'shared', name: '' }, name: 'Saved item name' },
            { product: { id: 'shared', name: '', title: 'Saved title' } }
        ];
        component.createdOrderObj.items = items;
        component.saveCashMemoData('Cash on Delivery');

        expect(component.orderedItems).toEqual(items);
        items.forEach((item, index) => expect(component.orderedItems[index]).toBe(item));
    });

    it('fills whitespace-only names but leaves unknown and absent IDs unchanged', () => {
        const unknown = { product: { id: 'unknown', name: '' }, quantity: 1 };
        const absent = { quantity: 2 };
        component.createdOrderObj.items = [
            { product: { id: 'shared', name: '  ' } }, unknown, absent
        ];
        component.saveCashMemoData('Cash on Delivery');

        expect(component.orderedItems[0].product.name).toBe('Cart product');
        expect(component.orderedItems[1]).toBe(unknown);
        expect(component.orderedItems[2]).toBe(absent);
    });
});

import { PLATFORM_ID, signal } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { CartService } from '../../core/services/cart/cart.service';
import { OrderService } from '../../core/services/order/order.service';
import { ProductService } from '../../core/services/product/product.service';
import { JourneyService } from '../../core/services/tracking/journey.service';

describe('CartComponent full coverage', () => {
    let component: CartComponent;
    let fixture: ComponentFixture<CartComponent>;
    let cartServiceMock: any;
    let orderServiceSpy: jasmine.SpyObj<OrderService>;
    let messageServiceSpy: jasmine.SpyObj<MessageService>;
    let journeyServiceSpy: jasmine.SpyObj<JourneyService>;
    let routerSpy: jasmine.SpyObj<Router>;

    beforeEach(async () => {
        cartServiceMock = {
            quote: signal<any>(null),
            quoteLoading: signal(false),
            quoteError: signal<string | null>(null),
            subTotal: signal(400),
            cart: signal([{ product: { id: 'p1', name: 'Clay Pot', price: 400, imageUrl: 'pot.jpg' }, quantity: 1 }]),
            combos: signal([{
                combo: {
                    id: 'c1',
                    kind: 'mix_and_match',
                    combo_price: '300',
                    items: [{ product: { id: 'p2', name: 'Lamp', price: 200 }, quantity: 1 }]
                },
                quantity: 2,
                picks: ['p2', 'p2']
            }]),
            isEmpty: jasmine.createSpy('isEmpty').and.returnValue(false),
            canCheckout: jasmine.createSpy('canCheckout').and.returnValue(true),
            fetchQuote: jasmine.createSpy('fetchQuote'),
            setQuoteWanted: jasmine.createSpy('setQuoteWanted'),
            handleAbandonedCart: jasmine.createSpy('handleAbandonedCart'),
            updateQuantity: jasmine.createSpy('updateQuantity'),
            changeComboPicks: jasmine.createSpy('changeComboPicks'),
            markCheckoutLeft: jasmine.createSpy('markCheckoutLeft'),
            clearAbandonClock: jasmine.createSpy('clearAbandonClock'),
            clearCart: jasmine.createSpy('clearCart'),
            totalItems: signal(1),
            removeCombo: jasmine.createSpy('removeCombo'),
            removeComboFromCart: jasmine.createSpy('removeComboFromCart'),
            updateComboQuantity: jasmine.createSpy('updateComboQuantity'),
            getItemSubtotal: jasmine.createSpy('getItemSubtotal').and.callFake((item: any) => (item.product?.effective_price ?? item.product?.price ?? 0) * item.quantity),
            getItemPrice: jasmine.createSpy('getItemPrice').and.callFake((item: any) => item.product?.effective_price ?? item.product?.price ?? 0),
            getComboTotal: jasmine.createSpy('getComboTotal').and.returnValue(0)
        };

        orderServiceSpy = jasmine.createSpyObj('OrderService', ['createOrder', 'submitTrx']);
        messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
        journeyServiceSpy = jasmine.createSpyObj('JourneyService', ['track']);
        routerSpy = jasmine.createSpyObj('Router', ['navigate']);

        await TestBed.configureTestingModule({
            imports: [CartComponent],
            providers: [
                provideNoopAnimations(),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: CartService, useValue: cartServiceMock },
                { provide: OrderService, useValue: orderServiceSpy },
                { provide: ProductService, useValue: { getImageUrl: (u: any) => u || '' } },
                { provide: MessageService, useValue: messageServiceSpy },
                { provide: JourneyService, useValue: journeyServiceSpy },
                { provide: Router, useValue: routerSpy },
                { provide: PLATFORM_ID, useValue: 'browser' }
            ]
        }).compileComponents();

        spyOn(window, 'scrollTo');
        fixture = TestBed.createComponent(CartComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should initialize and clean up on destroy', () => {
        expect(cartServiceMock.setQuoteWanted).toHaveBeenCalledWith(CartComponent.QUOTE_OWNER, true);
        expect(cartServiceMock.handleAbandonedCart).toHaveBeenCalled();

        (component as any).draftClearTimer = setTimeout(() => {}, 1000);
        component.showPaymentSection = true;
        component.onBeforeUnload();
        expect(cartServiceMock.markCheckoutLeft).toHaveBeenCalled();

        component.ngOnDestroy();
        expect(cartServiceMock.setQuoteWanted).toHaveBeenCalledWith(CartComponent.QUOTE_OWNER, false);
    });

    it('should compute quote getters with and without quote', () => {
        expect(component.quote).toBeNull();
        expect(component.quoteLoading).toBeFalse();
        expect(component.quoteError).toBeNull();
        expect(component.quoteProblems).toEqual([]);
        expect(component.subtotalAmount).toBe(400);
        expect(component.productDiscountAmount).toBe(0);
        expect(component.comboSavingsAmount).toBe(0);
        expect(component.couponDiscountAmount).toBe(0);
        expect(component.deliveryAmount).toBe(0);
        expect(component.totalAmount).toBe(400);

        cartServiceMock.quote.set({
            subtotal: 500,
            product_discount: 20,
            combo_discount: 10,
            coupon: { discount: 30 },
            delivery_charge: 70,
            total: 510,
            problems: ['Warning']
        });

        expect(component.quoteProblems).toEqual(['Warning']);
        expect(component.subtotalAmount).toBe(500);
        expect(component.productDiscountAmount).toBe(20);
        expect(component.comboSavingsAmount).toBe(10);
        expect(component.couponDiscountAmount).toBe(30);
        expect(component.deliveryAmount).toBe(70);
        expect(component.totalAmount).toBe(510);
    });

    it('should apply/remove coupon and handle combo helpers', () => {
        component.couponInput = '  ';
        component.applyCoupon();
        component.couponInput = 'SAVE20';
        component.applyCoupon();
        expect(component.appliedCouponCode).toBe('SAVE20');
        component.removeCoupon();
        expect(component.appliedCouponCode).toBe('');

        const cartCombo = cartServiceMock.combos()[0];
        component.openChangeCombo(cartCombo);
        expect(component.changePickerVisible()).toBeTrue();
        component.onComboChanged({ combo: cartCombo.combo, picks: ['p2'] });
        expect(cartServiceMock.changeComboPicks).toHaveBeenCalledWith(cartCombo, ['p2']);

        expect(component.getComboDisplayItems(null as any)).toEqual([]);
        expect(component.getComboDisplayItems({ combo: null } as any)).toEqual([]);
        expect(component.getComboDisplayItems(cartCombo)[0].quantity).toBe(4);
        expect(component.getComboDisplayItems({ combo: { kind: 'mix_and_match', items: [{ product: { id: 'p2' } }] }, quantity: 1 } as any)[0].quantity).toBe(1);
        expect(component.getComboDisplayItems({ combo: { kind: 'mix_and_match', items: [{ product: null }] }, quantity: 1, picks: ['missing'] } as any).length).toBe(1);
        expect(component.getComboDisplayItems({ combo: { kind: 'fixed', items: [{ product: { id: 'p2' }, quantity: 2 }] }, quantity: 2 } as any)[0].quantity).toBe(4);
        expect(component.getComboDisplayItems({ combo: { kind: 'fixed', items: [{ product: { id: 'p2' } }] }, quantity: 2 } as any)[0].quantity).toBe(2);
        expect(component.getComboLineTotal(cartCombo)).toBe(600);
        expect(component.getComboLineTotal({ combo: { combo_price: 150 }, quantity: 2 } as any)).toBe(300);
        expect(component.getComboLineTotal({ combo: { combo_price: 0 }, quantity: 2 } as any)).toBe(0);

        component.comboToChange.set(null);
        component.onComboChanged({ combo: cartCombo.combo, picks: ['p2'] });
    });

    it('should handle form fields, district, phone, quantity, and draft clearing', () => {
        component.onFullNameChange('   Alice');
        expect(component.checkoutForm.fullName).toBe('Alice');
        component.onFullNameChange('');
        expect(component.checkoutForm.fullName).toBe('');

        component.onDistrictChange({ value: 'Tangail' });
        expect(component.currentDeliveryCharge).toBe(70);
        expect(component.deliveryLocation).toBe('Inside Dhaka');

        component.onDistrictChange({ value: 'Dhaka' });
        expect(component.currentDeliveryCharge).toBe(130);
        expect(component.deliveryLocation).toBe('Outside Dhaka');

        component.onDistrictChange({ value: 'Unknown' });
        expect(component.subDistricts).toEqual([]);

        component.onPhoneNumberChange('01712345678');
        expect(component.checkoutForm.phoneNumber).toBe('01712345678');

        const item = cartServiceMock.cart()[0];
        component.updateQuantity(item, 1);
        component.removeItem(item);
        expect(cartServiceMock.updateQuantity).toHaveBeenCalledTimes(2);

        component.clearCheckoutDraft(false);
        cartServiceMock.isEmpty.and.returnValue(true);
        component.clearCheckoutDraft(true);
        cartServiceMock.isEmpty.and.returnValue(false);
        component.clearCheckoutDraft(true);
        expect(cartServiceMock.clearCart).toHaveBeenCalledTimes(1);

        component.resetCheckoutForm();
        expect(component.showPaymentSection).toBeFalse();
    });

    it('should validate and proceed to payment', fakeAsync(() => {
        cartServiceMock.isEmpty.and.returnValue(true);
        component.proceedToPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn' }));

        cartServiceMock.isEmpty.and.returnValue(false);
        cartServiceMock.canCheckout.and.returnValue(false);
        cartServiceMock.quoteError.set('Quote stale');
        component.proceedToPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Quote stale' }));
        cartServiceMock.quoteError.set(null);
        component.proceedToPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Pricing Not Ready' }));

        cartServiceMock.canCheckout.and.returnValue(true);
        cartServiceMock.quote.set({ problems: ['Bad item'] });
        component.proceedToPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Action Required' }));

        cartServiceMock.quote.set(null);
        const markAsTouched = jasmine.createSpy('markAsTouched');
        component.formControls = [{ control: { markAsTouched } }] as any;
        component.proceedToPayment();
        expect(markAsTouched).toHaveBeenCalled();

        // Check formControls falsy & subDistricts validation & email/postal validation
        (component as any).formControls = null;
        component.subDistricts = ['Sadar'];
        component.checkoutForm = {
            fullName: 'Alice',
            email: 'bad-email',
            phoneNumber: '01712345678',
            district: 'Tangail',
            subDistrict: '',
            postalCode: '12',
            fullAddress: 'Street 1',
            additionalInfo: ''
        };
        component.proceedToPayment();
        expect(component.isCheckoutFormValid).toBeFalse();

        component.checkoutForm.subDistrict = 'Sadar';
        component.checkoutForm.email = 'alice@example.com';
        component.checkoutForm.postalCode = '1900';
        expect(component.isCheckoutFormValid).toBeTrue();

        const scrollIntoView = jasmine.createSpy('scrollIntoView');
        spyOn(document, 'getElementById').and.returnValue({ scrollIntoView } as any);
        component.proceedToPayment();
        tick(100);
        expect(component.showPaymentSection).toBeTrue();
        expect(scrollIntoView).toHaveBeenCalled();
        expect(journeyServiceSpy.track).toHaveBeenCalledWith('begin_checkout');
    }));

    it('should handle COD and bKash payment flows including fallback cash memo', async () => {
        component.selectPaymentMethod('COD');
        expect(component.displayCodConfirmModal).toBeTrue();
        component.cancelCOD();
        expect(component.selectedPaymentMethod).toBeNull();

        cartServiceMock.canCheckout.and.returnValue(false);
        cartServiceMock.quoteError.set('Quote err');
        await component.confirmCOD();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Quote err' }));
        cartServiceMock.quoteError.set(null);
        await component.confirmCOD();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Pricing Not Ready' }));

        cartServiceMock.canCheckout.and.returnValue(true);
        // Test fallback cash memo with effective_price missing & quantity missing & no picks on combo
        cartServiceMock.cart.set([{ product: null, quantity: 1 }]);
        cartServiceMock.combos.set([{
            combo: {
                id: 'c2',
                kind: 'fixed',
                combo_price: 200,
                items: [{ product: { id: 'p3', name: 'Vase', price: 250 } }]
            },
            quantity: 1
        }]);
        orderServiceSpy.createOrder.and.returnValue(of({} as any));
        await component.proceedWithCOD();
        expect(component.orderConfirmed).toBeTrue();
        expect(component.placedOrderId).toBe('');
        expect(component.orderedItems.length).toBe(2);

        // Reuse idempotency key when signature matches, and regenerate when signature changes
        orderServiceSpy.createOrder.and.returnValue(of({ id: 'o1', orderNumber: 'ORD-1' } as any));
        await component.confirmCOD();
        component.appliedCouponCode = 'NEWCODE';
        await component.confirmCOD();

        orderServiceSpy.createOrder.and.returnValue(throwError(() => new Error('cod err')));
        await component.confirmCOD();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to place order. Please try again.' }));

        // bKash validation
        component.selectPaymentMethod('bKash');
        component.bkashTrxId = '';
        component.bkashPhone = '';
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Transaction ID and Phone Number are required' }));

        cartServiceMock.canCheckout.and.returnValue(false);
        cartServiceMock.quoteError.set('bKash quote err');
        component.bkashTrxId = 'BAD';
        component.bkashPhone = '01712345678';
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'bKash quote err' }));
        cartServiceMock.quoteError.set(null);
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Pricing Not Ready' }));

        cartServiceMock.canCheckout.and.returnValue(true);
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Invalid TrxID' }));

        component.placedOrderId = '';
        component.bkashTrxId = 'BL99K7M80J';
        orderServiceSpy.createOrder.and.returnValue(throwError(() => new Error('fail')));
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to create order. Please try again.' }));

        orderServiceSpy.createOrder.and.returnValue(of({} as any));
        orderServiceSpy.submitTrx.and.returnValue(throwError(() => ({ error: {} })));
        component.bkashPhone = '01712345678';
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to submit payment. Please try again.' }));

        component.placedOrderId = 'o2';
        orderServiceSpy.submitTrx.and.returnValue(throwError(() => ({ error: { detail: { err: 'bad' } } })));
        component.bkashPhone = '+8801712345678';
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: '{"err":"bad"}' }));

        orderServiceSpy.submitTrx.and.returnValue(throwError(() => ({ error: { detail: 'Bad Trx' } })));
        await component.submitBkashPayment();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Bad Trx' }));

        orderServiceSpy.submitTrx.and.returnValue(of({}));
        await component.submitBkashPayment();
        expect(component.orderConfirmed).toBeTrue();
    });

    it('should copy bKash number and navigate back/continueShopping', async () => {
        const writeText = jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
        Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
        component.copyBkashNumber('01700000000');
        await Promise.resolve();
        expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Copied' }));

        writeText.and.returnValue(Promise.reject(new Error('denied')));
        component.copyBkashNumber('01700000000');
        await Promise.resolve();

        Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
        component.copyBkashNumber('01700000000');

        component.goBack();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);

        component.orderConfirmed = true;
        component.continueShopping();
        expect(component.orderConfirmed).toBeFalse();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);
    });

    it('should handle server platform branches without window/localStorage', () => {
        const ssrComp = new CartComponent(
            cartServiceMock,
            orderServiceSpy,
            { getImageUrl: (u: any) => u || '' } as any,
            messageServiceSpy,
            journeyServiceSpy,
            routerSpy,
            'server'
        );
        ssrComp.ngOnInit();
        ssrComp.clearCheckoutDraft(false);
        ssrComp.checkoutForm = {
            fullName: 'Alice',
            email: '',
            phoneNumber: '01712345678',
            district: 'Tangail',
            subDistrict: '',
            postalCode: '',
            fullAddress: 'Street 1',
            additionalInfo: ''
        };
        ssrComp.proceedToPayment();
        orderServiceSpy.createOrder.and.returnValue(of({ id: 'o-ssr' } as any));
        ssrComp.confirmCOD();
        ssrComp.bkashTrxId = 'BL99K7M80J';
        ssrComp.bkashPhone = '01712345678';
        orderServiceSpy.submitTrx.and.returnValue(of({}));
        ssrComp.submitBkashPayment();
        ssrComp.ngOnDestroy();
        expect(ssrComp.showPaymentSection).toBeTrue();
    });
});

