import { TestBed } from '@angular/core/testing';
import { HttpResponse, HttpHeaders } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { OrderService } from './order.service';
import { ApiService } from '../api/api.service';
import { ORDERS_API } from './order.api';

describe('ORDERS_API & OrderService', () => {
  let service: OrderService;
  let apiServiceSpy: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    apiServiceSpy = jasmine.createSpyObj('ApiService', ['getResponse', 'getBlob', 'get', 'post', 'patch', 'delete']);

    TestBed.configureTestingModule({
      providers: [
        OrderService,
        { provide: ApiService, useValue: apiServiceSpy }
      ]
    });

    service = TestBed.inject(OrderService);
  });

  it('exposes ORDERS_API endpoints', () => {
    expect(ORDERS_API.BASE).toBe('orders');
    expect(ORDERS_API.ADMIN_BASE).toBe('admin/orders');
    expect(ORDERS_API.GET_BY_ID(1)).toBe('orders/1');
    expect(ORDERS_API.UPDATE(1)).toBe('orders/1');
    expect(ORDERS_API.CANCEL(1)).toBe('orders/1/cancel');
    expect(ORDERS_API.CONFIRM(1)).toBe('orders/1/confirm');
    expect(ORDERS_API.COMPLETE(1)).toBe('orders/1/complete');
    expect(ORDERS_API.EXPORT_CSV).toBe('orders/export.csv');
    expect(ORDERS_API.TRACK_BY_PHONE('017')).toBe('orders/track?phone=017');
    expect(ORDERS_API.TRACK_BY_ORDER_NUMBER('K-1')).toBe('orders/track?order_number=K-1');
    expect(ORDERS_API.TRACK_BY_NUMBER('K-1')).toBe('orders/order-number/K-1');
    expect(ORDERS_API.ADMIN_UPDATE(2)).toBe('admin/orders/2');
    expect(ORDERS_API.ADMIN_CONFIRM(2)).toBe('admin/orders/2/confirm');
    expect(ORDERS_API.ADMIN_CANCEL(2)).toBe('admin/orders/2/cancel');
    expect(ORDERS_API.ADMIN_COMPLETE(2)).toBe('admin/orders/2/complete');
    expect(ORDERS_API.ADMIN_EDIT(2)).toBe('admin/orders/2');
    expect(ORDERS_API.ADMIN_EDIT(2, true)).toBe('admin/orders/2?dry_run=true');
  });

  describe('getOrdersWithCount & query building', () => {
    it('serializes all query params and handles empty options', () => {
      expect(service.buildOrderQueryParams()).toBe('');
      const qs = service.buildOrderQueryParams({
        skip: 0,
        limit: 25,
        status: ' pending ',
        channel: 'online',
        paymentMethod: 'bkash',
        dateFrom: '2025-01-01',
        dateTo: '2025-01-31',
        q: 'john'
      });
      expect(qs).toContain('skip=0');
      expect(qs).toContain('limit=25');
      expect(qs).toContain('status=pending');
      expect(qs).toContain('channel=online');
      expect(qs).toContain('payment_method=bkash');
      expect(qs).toContain('date_from=2025-01-01');
      expect(qs).toContain('date_to=2025-01-31');
      expect(qs).toContain('q=john');
    });

    it('parses array body and X-Total-Count header or defaults to items.length', () => {
      apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({
        body: [{ id: 'ord-1', status: 'pending', total: '150', created_at: '2026-11-07T00:00:00', items: [] }],
        headers: new HttpHeaders({ 'X-Total-Count': '42' })
      })));
      service.getOrdersWithCount({ status: 'pending', skip: 0, limit: 10 }).subscribe(res => {
        expect(res.items.length).toBe(1);
        expect(res.total).toBe(42);
      });

      apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({
        body: [{ id: 'ord-2', status: 'confirmed', items: [] }],
        headers: new HttpHeaders()
      })));
      service.getOrdersWithCount().subscribe(res => {
        expect(res.total).toBe(1);
      });
    });

    it('throws error when response body is not an array or X-Total-Count is invalid', () => {
      spyOn(console, 'error');
      apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({ body: {} as any })));
      service.getOrdersWithCount().subscribe({ error: err => expect(err.message).toContain('Malformed orders response') });

      apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({
        body: [],
        headers: new HttpHeaders({ 'X-Total-Count': '-5' })
      })));
      service.getOrdersWithCount().subscribe({ error: err => expect(err.message).toContain('Invalid X-Total-Count header') });

      apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({
        body: [],
        headers: new HttpHeaders({ 'X-Total-Count': 'not-a-number' })
      })));
      service.getOrdersWithCount().subscribe({ error: err => expect(err.message).toContain('Invalid X-Total-Count header') });
    });
  });

  it('supports clearCache, getOrders overloads, reloadOrders, and exportOrdersCsv', () => {
    service.clearCache();
    apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({ body: [] })));

    service.getOrders().subscribe();
    service.getOrders({ status: 'pending' }).subscribe();
    service.getOrders(10, 50).subscribe();
    service.reloadOrders().subscribe();
    expect(apiServiceSpy.getResponse).toHaveBeenCalledTimes(4);

    const blob = new Blob(['id,total']);
    apiServiceSpy.getBlob.and.returnValue(of(new HttpResponse({ body: blob })));
    service.exportOrdersCsv({ status: 'completed', skip: 5, limit: 10 }).subscribe(b => expect(b).toBe(blob));

    apiServiceSpy.getBlob.and.returnValue(of(new HttpResponse({ body: null as any })));
    service.exportOrdersCsv().subscribe({ error: err => expect(err.message).toBe('Empty CSV response') });
  });

  it('creates order with and without idempotencyKey and handles errors', () => {
    const events: any[] = [];
    service.newOrderNotification$.subscribe(e => events.push(e));

    apiServiceSpy.post.and.returnValue(of({ id: 101, status: 'pending', items: [] }));
    service.createOrder({
      fullName: 'Joy',
      phoneNumber: '017',
      district: 'Dhaka',
      fullAddress: 'Road 1',
      postalCode: '',
      items: [{ product: { id: 1, name: 'Pot', price: 100 } as any, quantity: 1 }],
      combos: [{ combo_id: 'c1', name: 'Combo', quantity: 1, picks: ['p1'] }],
      paymentMethod: 'bKash',
      couponCode: 'SAVE10',
      email: 'a@b.com',
      totalAmount: 100,
      status: 'Pending',
      orderDate: new Date()
    }, 'idem-1').subscribe(o => expect(o.id).toBe('101'));
    expect(apiServiceSpy.post.calls.mostRecent().args[2]).toEqual({ headers: { 'Idempotency-Key': 'idem-1' } });
    expect(events).toEqual([{ id: '101', type: 'new' }]);

    // Empty referrer and response without id
    const refSpy = spyOnProperty(document, 'referrer', 'get').and.returnValue('');
    try {
      apiServiceSpy.post.and.returnValue(of({ status: 'pending', items: [] }));
      service.createOrder({
        fullName: 'Joy',
        phoneNumber: '017',
        district: 'Dhaka',
        fullAddress: 'Road 1',
        email: '',
        postalCode: '',
        items: undefined as any,
        combos: [{ combo_id: 'c2', name: 'Combo2', quantity: 1 }],
        paymentMethod: 'COD',
        totalAmount: 100,
        status: 'Pending',
        orderDate: new Date()
      }).subscribe();
      expect(apiServiceSpy.post.calls.mostRecent().args[2]).toBeUndefined();
      expect(apiServiceSpy.post.calls.mostRecent().args[1].referrer).toBeNull();
    } finally {
      refSpy.and.returnValue('http://localhost:9876/context.html');
    }

    spyOn(console, 'error');
    apiServiceSpy.post.and.returnValue(throwError(() => new Error('create err')));
    service.createOrder({ fullName: 'A', phoneNumber: '1', district: 'D', fullAddress: 'A', email: '', postalCode: '', items: [], paymentMethod: null, totalAmount: 0, status: 'Pending', orderDate: new Date() }).subscribe({ error: () => {} });
    expect(console.error).toHaveBeenCalled();
  });

  it('fetches by id, phone, tracking numbers, and searchAdminOrders', () => {
    apiServiceSpy.get.and.returnValue(of({ id: '5', status: 'paid', items: [] }));
    service.getOrderById('5').subscribe(o => expect(o?.status).toBe('Confirmed'));

    spyOn(console, 'error');
    apiServiceSpy.get.and.returnValue(throwError(() => new Error('404')));
    service.getOrderById('404').subscribe(o => expect(o).toBeUndefined());

    apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({
      body: [{ id: '1', address: { phone: '01711111111' } }, { id: '2', address: { phone: '018' } }]
    })));
    service.getOrderByPhone('01711111111').subscribe(o => expect(o?.id).toBe('1'));
    service.getOrderByPhone('71111').subscribe(o => expect(o?.id).toBe('1'));
    service.getOrderByPhone('019').subscribe(o => expect(o?.id).toBe('1'));

    apiServiceSpy.get.and.returnValue(of([{ id: '1' }]));
    service.trackOrdersByPhone('+880 1712-345678').subscribe(list => expect(list.length).toBe(1));
    expect(apiServiceSpy.get).toHaveBeenCalledWith('orders/track?phone=01712345678');

    service.trackOrdersByPhone('1712345678').subscribe();
    expect(apiServiceSpy.get).toHaveBeenCalledWith('orders/track?phone=01712345678');

    apiServiceSpy.get.and.returnValue(of([{ id: '1' }]));
    service.trackOrdersByOrderNumber(' KK-1 ').subscribe(list => expect(list.length).toBe(1));

    apiServiceSpy.get.and.returnValue(of(null as any));
    service.trackOrdersByPhone('01700000000').subscribe(list => expect(list).toEqual([]));
    service.trackOrdersByOrderNumber(' KK-1 ').subscribe(list => expect(list).toEqual([]));

    // searchAdminOrders
    service.searchAdminOrders('   ').subscribe(list => expect(list).toEqual([]));

    const uuid = '123e4567-e89b-12d3-a456-426614174000';
    apiServiceSpy.get.and.returnValue(of({ id: uuid, items: [] }));
    service.searchAdminOrders(uuid).subscribe(list => expect(list.length).toBe(1));

    apiServiceSpy.get.and.returnValue(throwError(() => new Error('not found')));
    service.searchAdminOrders(uuid).subscribe(list => expect(list).toEqual([]));

    spyOn(service, 'getOrderById').and.returnValue(throwError(() => new Error('direct err')));
    service.searchAdminOrders(uuid).subscribe(list => expect(list).toEqual([]));
    (service.getOrderById as jasmine.Spy).and.callThrough();

    apiServiceSpy.getResponse.and.returnValue(of(new HttpResponse({ body: [{ id: '9' }] })));
    service.searchAdminOrders('KK-9').subscribe(list => expect(list.length).toBe(1));

    apiServiceSpy.getResponse.and.returnValue(throwError(() => new Error('search err')));
    service.searchAdminOrders('KK-9').subscribe(list => expect(list).toEqual([]));

    apiServiceSpy.get.and.returnValue(of({ id: '77' }));
    service.trackOrderByNumber('#KK-77', '017').subscribe();
    expect(apiServiceSpy.get).toHaveBeenCalledWith('orders/order-number/KK-77?phone=017');
    service.trackOrderByNumber('KK-77').subscribe();
    expect(apiServiceSpy.get).toHaveBeenCalledWith('orders/order-number/KK-77');
    service.trackOrderByNumber('').subscribe();
    expect(apiServiceSpy.get).toHaveBeenCalledWith('orders/order-number/');
  });

  it('handles cancel, admin actions, editOrder, payments, and updateOrderStatus', () => {
    apiServiceSpy.patch.and.returnValue(of({ id: '1', status: 'cancelled' }));
    service.cancelOrder('1', '017', { reason: 'changed' }).subscribe();
    expect(apiServiceSpy.patch).toHaveBeenCalledWith('orders/1/cancel?phone=017', { reason: 'changed' });

    service.cancelOrder('1').subscribe();
    expect(apiServiceSpy.patch).toHaveBeenCalledWith('orders/1/cancel', null);

    service.adminConfirmOrder('1').subscribe();
    service.adminCancelOrder('1', 'duplicate').subscribe();
    service.adminCancelOrder('1').subscribe();
    service.adminCompleteOrder('1', 'cash').subscribe();
    service.adminCompleteOrder('1').subscribe();

    service.editOrder('1', {} as any).subscribe();
    service.editOrder('1', {} as any, true).subscribe();
    service.editOrder('1', {} as any, false).subscribe();

    apiServiceSpy.post.and.returnValue(of({ ok: true }));
    service.createPayment('1', { payment_method: 'bkash', amount: 100 }).subscribe();
    service.confirmPayment('1', 'p1', { transaction_id: 'TX' }).subscribe();
    service.submitTrx('1', { trx_id: 'TX' }, '017').subscribe();
    expect(apiServiceSpy.post).toHaveBeenCalledWith('orders/1/payment/submit?phone=017', { trx_id: 'TX' });

    service.updateOrderStatus('1', 'Confirmed').subscribe();
    service.updateOrderStatus('1', 'Cancelled', 'r').subscribe();
    service.updateOrderStatus('1', 'Completed', undefined, 'cod').subscribe();
    service.updateOrderStatus('1', 'Unknown' as any).subscribe();
  });

  it('maps complex backend order shapes and calculates fallback totals', () => {
    const order1 = service.mapBackendOrder({
      id: 10,
      created_at: '2026-11-07T00:00:00Z',
      payment: { payment_method: 'bKash', transaction_id: 'TX-1', id: 55 },
      payments: { status: 'verified', transaction_id: 'TX-1' },
      address: 'Flat 2B',
      status: 'cod_confirmed',
      amount_paid: '100',
      amount_refunded: '10',
      amount_due: '50',
      subtotal: '150',
      delivery_charge: '60',
      discount_amount: '20',
      is_voided: true,
      items: [
        {
          product_id: 5,
          price_at_purchase: '100',
          discount_per_unit: '10',
          quantity: 2,
          order_combo_id: 9,
          combo_discount_per_unit: '5',
          unit_cost: '40',
          product: { name: 'Pot', price: '100', image_url: 'img.jpg' }
        },
        {
          regular_price: '80',
          discount: '5',
          unit_price: '75',
          effective_price: '75',
          quantity: 1
        },
        {
          price: '50',
          quantity: 1,
          product: { effective_price: '45', price: '50' }
        },
        {
          price_at_purchase: '40',
          discount_per_unit: '0',
          product: { price: '40' }
        }
      ],
      combos: [
        { id: 1, combo_id: 2, name: 'C', list_total: '200', combo_price: '150', discount_applied: '50', picks: ['a'] },
        {}
      ]
    });
    expect(order1.paymentMethod).toBe('bKash');
    expect(order1.transactionId).toBe('TX-1');
    expect(order1.fullAddress).toBe('Flat 2B');
    expect(order1.totalAmount).toBe(305); // 90*2 + 75*1 + 50*1 + 40*0
    expect(order1.combo_savings).toBe(50);
    expect(order1.items[3].product.effective_price).toBeUndefined();

    const order2 = service.mapBackendOrder({
      payments: { payment_method: 'COD', status: 'pending' },
      transaction_id: 'ROOT-TX',
      total_amount: '99',
      deliveryCharge: '30',
      discountAmount: '5',
      status: 'unknown_status'
    });
    expect(order2.paymentMethod).toBe('COD');
    expect(order2.paymentStatus).toBe('unpaid');
    expect(order2.status).toBe('Pending');
    expect(order2.totalAmount).toBe(99);

    const order3 = service.mapBackendOrder({
      paymentMethod: 'Cash',
      totalAmount: '77',
      items: undefined
    });
    expect(order3.paymentMethod).toBe('Cash');
    expect(order3.totalAmount).toBe(77);

    const order4 = service.mapBackendOrder({
      payment_method: 'bKash',
      items: [
        { price: '50', product: { name: 'NoPrice' } },
        { price_at_purchase: '40' },
        {}
      ]
    });
    expect(order4.paymentMethod).toBe('bKash');
    expect(order4.items[0].product.price).toBe(50);
    expect(order4.items[1].product.price).toBe(40);
    expect(order4.items[2].product.price).toBe(0);
    expect((service as any).calculateTotal(null)).toBe(0);
    expect((service as any).calculateTotal([{}])).toBe(0);
    expect((service as any).mapBackendStatus(undefined as any)).toBe('Pending');
  });
});
