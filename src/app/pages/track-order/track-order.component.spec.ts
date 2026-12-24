import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, Subject, throwError } from 'rxjs';
import { TrackOrderComponent } from './track-order.component';
import { OrderService } from '../../core/services/order/order.service';
import { ProductService } from '../../core/services/product/product.service';
import { Order } from '../../models/order.model';

describe('TrackOrderComponent', () => {
  let component: TrackOrderComponent;
  let fixture: ComponentFixture<TrackOrderComponent>;
  let orderServiceSpy: jasmine.SpyObj<OrderService>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;

  const baseOrder = (overrides: Partial<Order> = {}): Order => ({
    id: 'ord-1',
    orderNumber: 'ORD-001',
    phoneNumber: '01712345678',
    orderDate: new Date('2026-01-01'),
    status: 'Pending',
    items: [],
    combos: [],
    ...overrides
  } as unknown as Order);

  beforeEach(async () => {
    orderServiceSpy = jasmine.createSpyObj('OrderService', [
      'trackOrdersByPhone',
      'trackOrderByNumber',
      'submitTrx',
      'cancelOrder'
    ]);
    productServiceSpy = jasmine.createSpyObj('ProductService', ['getImageUrl', 'getProductById']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    productServiceSpy.getImageUrl.and.callFake((url: any) => url || 'data:image/svg+xml;base64,abc');
    productServiceSpy.getProductById.and.returnValue(of({ id: 'p1', name: 'Clay Pot', imageUrl: 'pot.jpg', price: 100 } as any));

    await TestBed.configureTestingModule({
      imports: [TrackOrderComponent],
      providers: [
        provideNoopAnimations(),
        { provide: OrderService, useValue: orderServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: Router, useValue: routerSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TrackOrderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should map order status severities', () => {
    expect(component.getSeverity('Confirmed')).toBe('success');
    expect(component.getSeverity('Shipping')).toBe('info');
    expect(component.getSeverity('Delivered')).toBe('success');
    expect(component.getSeverity('Pending')).toBe('warning');
    expect(component.getSeverity('Cancelled')).toBe('danger');
    expect(component.getSeverity(undefined)).toBe('info');
  });

  it('should return order combos, combo lines, and standalone lines', () => {
    expect(component.getOrderCombos()).toEqual([]);
    expect(component.getOrderComboLines('c1')).toEqual([]);
    expect(component.getStandaloneLines()).toEqual([]);

    component.order.set(baseOrder({
      combos: [{ id: 'c1', name: 'Combo 1' } as any],
      items: [
        { order_combo_id: 'c1', quantity: 1 } as any,
        { quantity: 2 } as any
      ]
    }));

    expect(component.getOrderCombos().length).toBe(1);
    expect(component.getOrderComboLines('c1').length).toBe(1);
    expect(component.getOrderComboLines(undefined)).toEqual([]);
    expect(component.getStandaloneLines().length).toBe(1);

    component.order.set(baseOrder({ items: undefined as any }));
    expect(component.getOrderComboLines('c1')).toEqual([]);
    expect(component.getStandaloneLines()).toEqual([]);
  });

  it('should map payment status info for all statuses', () => {
    expect(component.getPaymentStatusInfo(null).rawStatus).toBe('unpaid');
    expect(component.getPaymentStatusInfo(baseOrder()).rawStatus).toBe('unpaid');
    expect(component.getPaymentStatusInfo(baseOrder({ payment_status: 'paid' })).rawStatus).toBe('paid');
    expect(component.getPaymentStatusInfo(baseOrder({ payment_status: 'partially_paid' })).rawStatus).toBe('partially_paid');
    expect(component.getPaymentStatusInfo(baseOrder({ payment_status: 'awaiting_verification' })).rawStatus).toBe('awaiting_verification');
    expect(component.getPaymentStatusInfo(baseOrder({ payment_status: 'refund_due' })).rawStatus).toBe('refund_due');
    expect(component.getPaymentStatusInfo(baseOrder({ payment_status: 'refunded' })).rawStatus).toBe('refunded');
    expect(component.getPaymentStatusInfo(baseOrder({ payment_status: 'void' })).rawStatus).toBe('void');
    expect(component.getPaymentStatusInfo(baseOrder({ paymentStatus: 'unpaid' } as any)).rawStatus).toBe('unpaid');
  });

  it('should navigate between older and newer orders', () => {
    const o1 = baseOrder({ id: '1', orderNumber: 'ORD-1' });
    const o2 = baseOrder({ id: '2', orderNumber: 'ORD-2' });
    component.ordersList.set([o1, o2]);
    orderServiceSpy.trackOrderByNumber.and.returnValue(of(o2));

    expect(component.hasOlderOrder()).toBeTrue();
    expect(component.hasNewerOrder()).toBeFalse();

    component.showNewerOrder();
    expect(component.currentOrderIndex()).toBe(0);

    component.showOlderOrder();
    expect(component.currentOrderIndex()).toBe(1);

    component.showOlderOrder();
    expect(component.currentOrderIndex()).toBe(1);

    orderServiceSpy.trackOrderByNumber.and.returnValue(of(o1));
    component.showNewerOrder();
    expect(component.currentOrderIndex()).toBe(0);

    component.detailsLoading.set(true);
    component.showOlderOrder();
    expect(component.currentOrderIndex()).toBe(0);
  });

  it('should return early on empty orderId and show error on invalid phone', () => {
    component.orderId = '';
    component.trackOrder();
    expect(orderServiceSpy.trackOrdersByPhone).not.toHaveBeenCalled();

    component.orderId = 'invalid-phone';
    component.trackOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', summary: 'Invalid Phone' }));
    expect(component.loading()).toBeFalse();
  });

  it('should track orders by phone, normalize +88/missing-0, sort and slice to 3', () => {
    const orders = [
      baseOrder({ id: '1', orderDate: new Date('2026-01-01') }),
      baseOrder({ id: '2', orderDate: new Date('2026-01-04') }),
      baseOrder({ id: '3', orderDate: new Date('2026-01-02') }),
      baseOrder({ id: '4', orderDate: new Date('2026-01-03') })
    ];
    orderServiceSpy.trackOrdersByPhone.and.returnValue(of(orders));
    orderServiceSpy.trackOrderByNumber.and.returnValue(of(orders[1]));

    component.orderId = '+881712345678';
    component.trackOrder();

    expect(component.searchedPhone).toBe('01712345678');
    expect(orderServiceSpy.trackOrdersByPhone).toHaveBeenCalledWith('01712345678');
    expect(component.ordersList().map(o => o.id)).toEqual(['2', '4', '3']);
    expect(component.loading()).toBeFalse();
  });

  it('should show info toast when no orders found and error toast on failure', () => {
    orderServiceSpy.trackOrdersByPhone.and.returnValue(of([]));
    component.orderId = '01712345678';
    component.trackOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'info', summary: 'Not Found' }));

    orderServiceSpy.trackOrdersByPhone.and.returnValue(throwError(() => ({ error: { detail: 'Server error' } })));
    component.trackOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', detail: 'Server error' }));

    orderServiceSpy.trackOrdersByPhone.and.returnValue(throwError(() => ({})));
    component.trackOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', detail: 'Failed to track order by phone number' }));
  });

  it('should ignore stale trackOrdersByPhone responses', () => {
    const subj = new Subject<Order[]>();
    orderServiceSpy.trackOrdersByPhone.and.returnValue(subj);
    component.orderId = '01712345678';
    component.trackOrder();

    orderServiceSpy.trackOrdersByPhone.and.returnValue(of([]));
    component.trackOrder();

    subj.next([baseOrder()]);
    expect(component.ordersList()).toEqual([]);

    const errSubj = new Subject<Order[]>();
    orderServiceSpy.trackOrdersByPhone.and.returnValue(errSubj);
    component.trackOrder();
    orderServiceSpy.trackOrdersByPhone.and.returnValue(of([]));
    component.trackOrder();
    errSubj.error(new Error('late'));
    expect(component.loading()).toBeFalse();
  });

  it('should resolve product names on selectOrder success and error fallback', () => {
    const fullOrder = baseOrder({
      items: [
        { product: { id: 'p0', name: 'Ready', imageUrl: 'ready.jpg' }, quantity: 1 } as any,
        { product: { id: 'p1', name: '', imageUrl: '' }, quantity: 1 } as any,
        { product: {}, product_id: 'p2', quantity: 1 } as any,
        { product: {}, product_id: 'p3', quantity: 1 } as any,
        { product: {}, quantity: 1 } as any
      ]
    });
    orderServiceSpy.trackOrderByNumber.and.returnValue(of(fullOrder));
    productServiceSpy.getProductById.and.callFake((id: string) => {
      if (id === 'p1') return of({ id: 'p1', name: 'Resolved', imageUrl: 'res.jpg', price: 50 } as any);
      if (id === 'p2') return of(null as any);
      return throwError(() => new Error('not found'));
    });

    component.selectOrder(baseOrder({ orderNumber: '#ORD-001' }));
    expect(orderServiceSpy.trackOrderByNumber).toHaveBeenCalledWith('ORD-001', '');
    expect(component.order()?.items[0].product.name).toBe('Ready');
    expect(component.order()?.items[1].product.name).toBe('Resolved');
    expect(component.order()?.items[2].product.name).toBe('Product #p2');
    expect(component.order()?.items[3].product.name).toBe('Product #p3');
    expect(component.detailsLoading()).toBeFalse();

    // Error fallback in trackOrderByNumber
    const fallbackOrder = baseOrder({ id: 'ord-fallback', orderNumber: undefined as any, items: [] });
    orderServiceSpy.trackOrderByNumber.and.returnValue(throwError(() => new Error('fail')));
    component.selectOrder(fallbackOrder);
    expect(component.order()?.id).toBe('ord-fallback');

    // Empty orderNumber and id, plus product with name already set & null imageUrl from getProductById
    orderServiceSpy.trackOrderByNumber.and.returnValue(of(baseOrder({
      items: [{ product: { id: 'p4', name: 'Existing', imageUrl: '' }, quantity: 1 } as any]
    })));
    productServiceSpy.getProductById.and.returnValue(of({ id: 'p4', name: 'New', imageUrl: '', price: 0 } as any));
    component.selectOrder(baseOrder({ id: '', orderNumber: '' }));
    expect(orderServiceSpy.trackOrderByNumber).toHaveBeenCalledWith('', '');
  });

  it('should ignore stale selectOrder responses', () => {
    const s1 = new Subject<Order>();
    const s2 = new Subject<Order>();
    orderServiceSpy.trackOrderByNumber.and.returnValues(s1, s2);

    component.selectOrder(baseOrder({ id: '1' }));
    component.selectOrder(baseOrder({ id: '2' }));

    s1.next(baseOrder({ id: '1' }));
    expect(component.order()).toBeNull();

    s2.next(baseOrder({ id: '2' }));
    expect(component.order()?.id).toBe('2');

    // Stale error response in trackOrderByNumber
    const e1 = new Subject<Order>();
    const e2 = new Subject<Order>();
    orderServiceSpy.trackOrderByNumber.and.returnValues(e1, e2);
    component.selectOrder(baseOrder({ id: '3' }));
    component.selectOrder(baseOrder({ id: '4' }));
    e1.error(new Error('late err'));
    e2.next(baseOrder({ id: '4' }));
    expect(component.order()?.id).toBe('4');

    // Stale response inside resolveProductNames (both next and error paths)
    const pSubj1 = new Subject<any>();
    const pSubj2 = new Subject<any>();
    productServiceSpy.getProductById.and.returnValues(pSubj1, pSubj2);
    orderServiceSpy.trackOrderByNumber.and.returnValues(
      of(baseOrder({ id: '5', items: [{ product: { id: 'p1', name: '', imageUrl: '' }, quantity: 1 } as any] })),
      throwError(() => new Error('fail 6')),
      of(baseOrder({ id: '7', items: [] }))
    );
    component.selectOrder(baseOrder({ id: '5' }));
    component.selectOrder(baseOrder({ id: '6', items: [{ product: { id: 'p1', name: '', imageUrl: '' }, quantity: 1 } as any] }));
    component.selectOrder(baseOrder({ id: '7' }));
    pSubj1.next({ id: 'p1', name: 'X', imageUrl: 'x.jpg', price: 10 });
    pSubj1.complete();
    pSubj2.next({ id: 'p1', name: 'Y', imageUrl: 'y.jpg', price: 20 });
    pSubj2.complete();
    expect(component.order()?.id).toBe('7');

    // Stale searchGeneration inside resolveProductNames (both next and error paths, token matches)
    const pSubj3 = new Subject<any>();
    const pSubj4 = new Subject<any>();
    productServiceSpy.getProductById.and.returnValues(pSubj3, pSubj4);
    orderServiceSpy.trackOrdersByPhone.and.returnValue(of([]));
    orderServiceSpy.trackOrderByNumber.and.returnValues(
      of(baseOrder({ id: '8', items: [{ product: { id: 'p1', name: '', imageUrl: '' }, quantity: 1 } as any] })),
      throwError(() => new Error('fail 9'))
    );

    component.selectOrder(baseOrder({ id: '8' }));
    component.orderId = '01712345678';
    component.trackOrder();
    pSubj3.next({ id: 'p1', name: 'Z', imageUrl: 'z.jpg', price: 30 });
    pSubj3.complete();
    expect(component.order()).toBeNull();

    component.selectOrder(baseOrder({ id: '9', items: [{ product: { id: 'p1', name: '', imageUrl: '' }, quantity: 1 } as any] }));
    component.trackOrder();
    pSubj4.next({ id: 'p1', name: 'W', imageUrl: 'w.jpg', price: 40 });
    pSubj4.complete();
    expect(component.order()).toBeNull();
  });

  it('should handle resubmitBkashTrx validation, success, and error', () => {
    component.resubmitBkashTrx();
    expect(orderServiceSpy.submitTrx).not.toHaveBeenCalled();

    component.order.set(baseOrder());
    component.resubmitTrxId.set('BAD');
    component.resubmitBkashTrx();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Invalid TrxID' }));

    component.resubmitTrxId.set('bl99k7m80j');
    orderServiceSpy.submitTrx.and.returnValue(of({}));
    orderServiceSpy.trackOrderByNumber.and.returnValue(of(baseOrder()));
    component.resubmitBkashTrx();
    expect(orderServiceSpy.submitTrx).toHaveBeenCalledWith('ord-1', {
      transaction_id: 'BL99K7M80J',
      sender_phone: '01712345678'
    }, '');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Submitted' }));

    component.resubmitTrxId.set('BL99K7M80J');
    orderServiceSpy.submitTrx.and.returnValue(throwError(() => ({ error: { detail: 'Dup TrxID' } })));
    component.resubmitBkashTrx();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Submission Failed', detail: 'Dup TrxID' }));

    component.resubmitTrxId.set('BL99K7M80J');
    orderServiceSpy.submitTrx.and.returnValue(throwError(() => ({})));
    component.resubmitBkashTrx();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to submit Transaction ID' }));
  });

  it('should open cancel modal and validate/submit cancel request', () => {
    component.cancelOrder();
    expect(component.displayCancelModal).toBeTrue();

    component.submitCancelRequest();
    expect(orderServiceSpy.cancelOrder).not.toHaveBeenCalled();

    component.order.set(baseOrder({ id: 'ord-1', orderNumber: 'ORD-001', phoneNumber: '01712345678' }));
    component.cancelPhone = '01800000000';
    component.cancelOrderNo = 'ORD-001';
    component.submitCancelRequest();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Registered phone number does not match this order.' }));

    component.cancelPhone = '+881712345678';
    component.cancelOrderNo = 'WRONG';
    component.submitCancelRequest();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Order number does not match this order.' }));

    const cancelled = baseOrder({ status: 'Cancelled' });
    orderServiceSpy.cancelOrder.and.returnValue(of(cancelled));
    component.cancelOrderNo = 'ORD-001';
    component.submitCancelRequest();
    expect(orderServiceSpy.cancelOrder).toHaveBeenCalledWith('ord-1', '01712345678');
    expect(component.displayCancelModal).toBeFalse();
    expect(component.order()?.status).toBe('Cancelled');

    orderServiceSpy.cancelOrder.and.returnValue(throwError(() => ({ error: { detail: 'Cannot cancel' } })));
    component.submitCancelRequest();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Cancellation Failed', detail: 'Cannot cancel' }));

    orderServiceSpy.cancelOrder.and.returnValue(throwError(() => ({})));
    component.submitCancelRequest();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to cancel the order. Please contact support.' }));

    // Fallback when phoneNumber and orderNumber on order are undefined
    component.order.set(baseOrder({ id: 'ord-2', orderNumber: undefined as any, phoneNumber: undefined as any }));
    component.cancelPhone = '';
    component.cancelOrderNo = 'ORD-2';
    component.submitCancelRequest();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Order number does not match this order.' }));
  });

  it('should navigate home on goBack', () => {
    component.goBack();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);
  });
});
