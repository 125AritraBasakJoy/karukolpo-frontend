import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { HomeCheckoutModalsComponent } from './home-checkout-modals.component';
import { OrderService } from '../../core/services/order/order.service';
import { CartService } from '../../core/services/cart/cart.service';
import { PaymentService } from '../../core/services/payment/payment.service';
import { ProductService } from '../../core/services/product/product.service';
import { GtagService } from '../../core/services/gtag/gtag.service';
import { JourneyService } from '../../core/services/tracking/journey.service';

@Component({
  standalone: true,
  imports: [HomeCheckoutModalsComponent],
  template: `<app-home-checkout-modals [checkoutRequested]="req()" />`
})
class TestHostComponent {
  req = signal(false);
}

describe('HomeCheckoutModalsComponent', () => {
  let component: HomeCheckoutModalsComponent;
  let fixture: ComponentFixture<HomeCheckoutModalsComponent>;
  let orderServiceSpy: jasmine.SpyObj<OrderService>;
  let cartServiceMock: any;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let gtagServiceSpy: jasmine.SpyObj<GtagService>;
  let journeyServiceSpy: jasmine.SpyObj<JourneyService>;

  beforeEach(async () => {
    orderServiceSpy = jasmine.createSpyObj('OrderService', [
      'createOrder',
      'submitTrx',
      'trackOrderByNumber',
      'trackOrdersByPhone'
    ]);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    gtagServiceSpy = jasmine.createSpyObj('GtagService', ['trackPurchase']);
    journeyServiceSpy = jasmine.createSpyObj('JourneyService', ['track']);

    cartServiceMock = {
      quote: signal<any>(null),
      quoteLoading: signal(false),
      quoteError: signal<string | null>(null),
      subTotal: signal(500),
      cart: signal([{ product: { id: 'p1', name: 'Pot', price: 500 }, quantity: 1 }]),
      combos: signal([{ combo: { id: 'c1' }, quantity: 1, picks: ['p2'] }]),
      isEmpty: jasmine.createSpy('isEmpty').and.returnValue(false),
      canCheckout: jasmine.createSpy('canCheckout').and.returnValue(true),
      fetchQuote: jasmine.createSpy('fetchQuote'),
      setQuoteWanted: jasmine.createSpy('setQuoteWanted'),
      updateQuantity: jasmine.createSpy('updateQuantity'),
      markCheckoutLeft: jasmine.createSpy('markCheckoutLeft'),
      clearAbandonClock: jasmine.createSpy('clearAbandonClock'),
      clearCart: jasmine.createSpy('clearCart')
    };

    await TestBed.configureTestingModule({
      imports: [HomeCheckoutModalsComponent, TestHostComponent],
      providers: [
        provideNoopAnimations(),
        { provide: OrderService, useValue: orderServiceSpy },
        { provide: CartService, useValue: cartServiceMock },
        { provide: PaymentService, useValue: {} },
        { provide: ProductService, useValue: {} },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: GtagService, useValue: gtagServiceSpy },
        { provide: JourneyService, useValue: journeyServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HomeCheckoutModalsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should open checkout via input effect from host', () => {
    const hostFixture = TestBed.createComponent(TestHostComponent);
    hostFixture.detectChanges();
    hostFixture.componentInstance.req.set(true);
    hostFixture.detectChanges();
    expect(cartServiceMock.setQuoteWanted).toHaveBeenCalledWith(HomeCheckoutModalsComponent.QUOTE_OWNER, true);
  });

  it('should compute quote getters with and without quote', () => {
    expect(component.quote).toBeNull();
    expect(component.quoteLoading).toBeFalse();
    expect(component.quoteError).toBeNull();
    expect(component.quoteProblems).toEqual([]);
    expect(component.subtotalAmount).toBe(500);
    expect(component.productDiscountAmount).toBe(0);
    expect(component.comboSavingsAmount).toBe(0);
    expect(component.couponDiscountAmount).toBe(0);
    expect(component.deliveryAmount).toBe(0);
    expect(component.totalAmount).toBe(500);

    cartServiceMock.quote.set({
      subtotal: 600,
      product_discount: 50,
      combo_discount: 30,
      coupon: { discount: 20 },
      delivery_charge: 70,
      total: 570,
      problems: ['Low stock']
    });

    expect(component.quoteProblems).toEqual(['Low stock']);
    expect(component.subtotalAmount).toBe(600);
    expect(component.productDiscountAmount).toBe(50);
    expect(component.comboSavingsAmount).toBe(30);
    expect(component.couponDiscountAmount).toBe(20);
    expect(component.deliveryAmount).toBe(70);
    expect(component.totalAmount).toBe(570);
  });

  it('should apply and remove coupon', () => {
    component.couponInput = '   ';
    component.applyCoupon();
    expect(cartServiceMock.fetchQuote).not.toHaveBeenCalled();

    component.couponInput = 'SAVE10';
    component.applyCoupon();
    expect(component.appliedCouponCode).toBe('SAVE10');
    expect(cartServiceMock.fetchQuote).toHaveBeenCalledWith('', '', 'SAVE10');

    component.removeCoupon();
    expect(component.appliedCouponCode).toBe('');
    expect(component.couponInput).toBe('');
    expect(cartServiceMock.fetchQuote).toHaveBeenCalledWith('', '', null);
  });

  it('should open checkout, handle empty cart, and handle hide/destroy/beforeunload', () => {
    cartServiceMock.isEmpty.and.returnValue(true);
    component.openCheckout();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn' }));

    cartServiceMock.isEmpty.and.returnValue(false);
    component.openCheckout();
    expect(component.displayCheckoutModal).toBeTrue();

    component.onCheckoutModalHide();
    expect(component.displayCheckoutModal).toBeFalse();

    component.displayOrderSuccessModal = true;
    component.onBeforeUnload();
    expect(cartServiceMock.markCheckoutLeft).toHaveBeenCalled();

    component.ngOnDestroy();
    expect(cartServiceMock.setQuoteWanted).toHaveBeenCalledWith(HomeCheckoutModalsComponent.QUOTE_OWNER, false);
  });

  it('should handle district, phone, and quantity changes', () => {
    component.onDistrictChange({ value: 'Tangail' });
    expect(component.currentDeliveryCharge).toBe(70);
    expect(component.deliveryLocation).toBe('Inside Dhaka');

    component.onDistrictChange({ value: 'Dhaka' });
    expect(component.currentDeliveryCharge).toBe(130);
    expect(component.deliveryLocation).toBe('Outside Dhaka');

    component.onDistrictChange({ value: 'UnknownDistrict' });
    expect(component.subDistricts).toEqual([]);

    component.onPhoneNumberChange('01712345678');
    expect(component.checkoutForm.phoneNumber).toBe('01712345678');

    component.updateQuantity({} as any, 1);
    expect(cartServiceMock.updateQuantity).toHaveBeenCalled();
  });

  it('should validate checkout form and placeOrder branches', () => {
    expect(component.isCheckoutFormValid).toBeFalse();
    expect(component.isFormAndPaymentValid).toBeFalse();

    // Pricing not ready
    cartServiceMock.canCheckout.and.returnValue(false);
    component.placeOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Pricing Not Ready' }));

    // Quote problems
    cartServiceMock.canCheckout.and.returnValue(true);
    cartServiceMock.quote.set({ problems: ['Out of stock'] });
    component.placeOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Action Required' }));

    // Invalid form with formControls
    cartServiceMock.quote.set(null);
    const markAsTouched = jasmine.createSpy('markAsTouched');
    component.formControls = [{ control: { markAsTouched } }] as any;
    component.placeOrder();
    expect(markAsTouched).toHaveBeenCalled();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Validation Error' }));

    // Valid form
    component.checkoutForm = {
      fullName: 'Test User',
      email: 'test@example.com',
      phoneNumber: '01712345678',
      district: 'Tangail',
      subDistrict: '',
      postalCode: '1900',
      fullAddress: 'House 1',
      additionalInfo: ''
    };
    component.subDistricts = [];
    component.placeOrder();
    expect(component.displayOrderSuccessModal).toBeTrue();
    expect(journeyServiceSpy.track).toHaveBeenCalledWith('begin_checkout');
  });

  it('should track orders by ORD- number and phone', () => {
    component.trackPhone = '';
    component.trackOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Validation Error' }));

    orderServiceSpy.trackOrderByNumber.and.returnValue(of({ id: '1' } as any));
    component.trackPhone = 'ord-123';
    component.trackOrder();
    expect(component.trackedOrders().length).toBe(1);

    orderServiceSpy.trackOrderByNumber.and.returnValue(of(null as any));
    component.trackOrder();
    expect(component.trackedOrders()).toEqual([]);

    orderServiceSpy.trackOrderByNumber.and.returnValue(throwError(() => new Error('not found')));
    component.trackOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Order number not found.' }));

    orderServiceSpy.trackOrdersByPhone.and.returnValue(of([
      { id: '1', orderDate: new Date('2026-01-01') } as any,
      { id: '2', orderDate: new Date('2026-01-02') } as any
    ]));
    component.trackPhone = '01712345678';
    component.trackOrder();
    expect(component.trackedOrders().map(o => o.id)).toEqual(['2', '1']);

    orderServiceSpy.trackOrdersByPhone.and.returnValue(throwError(() => new Error('fail')));
    component.trackOrder();
    expect(component.trackedOrders()).toEqual([]);
  });

  it('should format showError for objects, circular objects, and status codes', () => {
    component.showError({ code: 400 }, 400);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Error (400)', detail: '{"code":400}' }));

    const circular: any = {};
    circular.self = circular;
    component.showError(circular);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: '[object Object]' }));
  });

  it('should handle COD selection, cancellation, and confirmation', async () => {
    component.selectPaymentMethod('COD');
    expect(component.displayCodConfirmModal).toBeTrue();
    component.cancelCOD();
    expect(component.displayCodConfirmModal).toBeFalse();
    expect(component.isPaymentSelected).toBeFalse();

    cartServiceMock.canCheckout.and.returnValue(false);
    await component.confirmCOD();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));

    cartServiceMock.canCheckout.and.returnValue(true);
    orderServiceSpy.createOrder.and.returnValue(of({ id: 'o1', orderNumber: 'ORD-1' } as any));
    await component.proceedWithCOD();
    expect(component.displayFinalSuccessModal).toBeTrue();
    expect(gtagServiceSpy.trackPurchase).toHaveBeenCalled();
    expect(cartServiceMock.clearCart).toHaveBeenCalled();

    // Order with missing id/orderNumber and combo without picks
    cartServiceMock.combos.set([{ combo: { id: 'c2', combo_price: 100 }, quantity: 1 } as any]);
    orderServiceSpy.createOrder.and.returnValue(of({} as any));
    await component.confirmCOD();
    expect(component.placedOrderId).toBe('');
    expect(component.placedOrderNumber).toBe('');

    orderServiceSpy.createOrder.and.returnValue(throwError(() => new Error('fail')));
    await component.confirmCOD();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to place order. Please try again.' }));
  });

  it('should handle bKash payment validation, order creation, and submission', async () => {
    component.selectPaymentMethod('bKash');
    expect(component.selectedPaymentMethod).toBe('bKash');

    component.bkashTrxId = '';
    component.bkashPhone = '';
    await component.submitBkashPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Transaction ID and Phone Number are required' }));

    component.bkashTrxId = 'BAD';
    component.bkashPhone = '01712345678';
    await component.submitBkashPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'bKash Transaction ID must be exactly 10 alphanumeric characters (e.g. BL99K7M80J)' }));

    cartServiceMock.canCheckout.and.returnValue(false);
    component.bkashTrxId = 'BL99K7M80J';
    await component.submitBkashPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));

    // Order creation fail
    cartServiceMock.canCheckout.and.returnValue(true);
    orderServiceSpy.createOrder.and.returnValue(throwError(() => new Error('create fail')));
    await component.submitBkashPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to create order before payment. Please try again.' }));

    // Order creation success + submitTrx fail with object detail
    orderServiceSpy.createOrder.and.returnValue(of({ id: 'o2' } as any));
    orderServiceSpy.submitTrx.and.returnValue(throwError(() => ({ status: 400, error: { detail: { msg: 'bad' } } })));
    component.bkashPhone = '+8801712345678';
    await component.submitBkashPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Error (400)', detail: '{"msg":"bad"}' }));

    // Retry with string detail
    orderServiceSpy.submitTrx.and.returnValue(throwError(() => ({ status: 422, error: { detail: 'Dup Trx' } })));
    await component.submitBkashPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Dup Trx' }));

    // Retry with no detail -> success
    orderServiceSpy.submitTrx.and.returnValue(of({}));
    await component.submitBkashPayment();
    expect(component.displayFinalSuccessModal).toBeTrue();
    expect(cartServiceMock.clearCart).toHaveBeenCalled();

    // Order with missing id/orderNumber in bKash flow
    component.bkashTrxId = 'BL99K7M80J';
    component.bkashPhone = '01712345678';
    component.placedOrderId = '';
    component.placedOrderNumber = '';
    orderServiceSpy.createOrder.and.returnValue(of({} as any));
    orderServiceSpy.submitTrx.and.returnValue(of({}));
    await component.submitBkashPayment();
    expect(component.placedOrderId).toBe('');

    // Existing placedOrderId with empty placedOrderNumber (covers trackPurchase fallback)
    component.bkashTrxId = 'BL99K7M80J';
    component.bkashPhone = '01712345678';
    component.placedOrderId = 'o-fallback';
    component.placedOrderNumber = '';
    await component.submitBkashPayment();
    expect(gtagServiceSpy.trackPurchase).toHaveBeenCalledWith('o-fallback', jasmine.any(Number), jasmine.any(Array));
  });

  it('should copy bKash number to clipboard and handle rejection', async () => {
    const writeText = jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });

    component.copyBkashNumber('01700000000');
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledWith('01700000000');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Copied' }));

    writeText.and.returnValue(Promise.reject('denied'));
    component.copyBkashNumber('01700000000');
    await Promise.resolve();
  });

  it('should validate form with subDistricts and payment selection', () => {
    component.checkoutForm = {
      fullName: 'Alice',
      email: 'alice@example.com',
      phoneNumber: '01712345678',
      district: 'Dhaka',
      subDistrict: 'Mirpur',
      postalCode: '1216',
      fullAddress: 'House 1',
      additionalInfo: ''
    };
    component.subDistricts = ['Mirpur', 'Uttara'];
    component.selectedPaymentMethod = null;
    expect(component.isCheckoutFormValid).toBeTrue();
    expect(component.isFormAndPaymentValid).toBeFalse();

    component.selectedPaymentMethod = 'COD';
    component.isPaymentSelected = true;
    expect(component.isFormAndPaymentValid).toBeTrue();
  });
});
