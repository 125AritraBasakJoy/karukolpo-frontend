import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { By } from '@angular/platform-browser';
import { ConfirmationService, MessageService } from 'primeng/api';
import { Table } from 'primeng/table';
import { Subject, of, throwError } from 'rxjs';
import { OrdersComponent } from './orders.component';
import { OrderService, ProductService, PaymentService, NotificationService, ComboService } from '../../../core/services';
import { Order } from '../../../models/order.model';

describe('OrdersComponent pagination', () => {
  let component: OrdersComponent;
  let getOrders: jasmine.Spy;
  let getOrdersWithCount: jasmine.Spy;

  beforeEach(() => {
    spyOn(OrdersComponent.prototype, 'ngOnInit');
    getOrders = jasmine.createSpy('getOrders');
    getOrdersWithCount = jasmine.createSpy('getOrdersWithCount');
    TestBed.configureTestingModule({
      imports: [OrdersComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: {} },
        { provide: Router, useValue: {} },
        { provide: OrderService, useValue: { getOrders, getOrdersWithCount, clearCache: () => {} } },
        { provide: ProductService, useValue: {} },
        { provide: PaymentService, useValue: {} },
        { provide: NotificationService, useValue: {} },
        { provide: ComboService, useValue: { getCombos: () => of([]) } },
        MessageService
      ]
    });
    component = TestBed.createComponent(OrdersComponent).componentInstance;
  });

  function orders(count: number, start = 0): Order[] {
    return Array.from({ length: count }, (_, index) => ({
      id: String(start + index), orderDate: new Date(), items: []
    } as unknown as Order));
  }

  for (const terminalCount of [37, 0]) {
    it(`handles a ${terminalCount}-row terminal second page at 100 rows per page`, () => {
      getOrdersWithCount.and.callFake((options: any) => {
        const skip = options.skip || 0;
        const total = 100 + terminalCount;
        return of({ items: skip === 0 ? orders(100) : orders(terminalCount, 100), total });
      });
      component.loadOrders({ first: 0, rows: 100 });
      expect(component.totalRecords()).toBe(100 + terminalCount);
      component.loadOrders({ first: 100, rows: 100 });
      expect(component.totalRecords()).toBe(100 + terminalCount);
      expect(component.orders().length).toBe(terminalCount);
      expect(component.loading()).toBeFalse();
    });
  }

  it('clears the terminal boundary on refresh so new orders can be fetched', () => {
    getOrdersWithCount.and.returnValues(
      of({ items: [], total: 0 }),
      of({ items: orders(100), total: 112 }),
      of({ items: orders(12, 100), total: 112 })
    );
    component.loadOrders({ first: 0, rows: 100 });
    expect(component.totalRecords()).toBe(0);
    component.refreshOrders();
    component.loadOrders({ first: 100, rows: 100 });
    expect(component.orders().length).toBe(12);
    expect(component.totalRecords()).toBe(112);
  });

  it('keeps the same lazy table mounted while a request is pending', () => {
    const response = new Subject<any>();
    getOrdersWithCount.and.returnValue(response);
    const fixture = TestBed.createComponent(OrdersComponent);
    fixture.detectChanges();
    const table = fixture.debugElement.query(By.directive(Table)).componentInstance as Table;
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(Table)).componentInstance).toBe(table);
    expect(table.loading).toBeTrue();
    response.next({ items: [], total: 0 });
    response.complete();
    fixture.detectChanges();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(Table)).componentInstance).toBe(table);
    expect(table.loading).toBeFalse();
    expect(getOrdersWithCount).toHaveBeenCalledTimes(1);
  });

  it('keeps the orders table wrapper visible and does not render separate mobile cards', () => {
    getOrdersWithCount.and.returnValue(of({ items: [], total: 0 }));
    const fixture = TestBed.createComponent(OrdersComponent);
    fixture.detectChanges();
    const tableEl = fixture.debugElement.query(By.directive(Table));
    expect(tableEl).toBeTruthy();
    const tableWrapper = tableEl.nativeElement.closest('.overflow-x-auto');
    expect(tableWrapper).toBeTruthy();
    expect(tableWrapper.classList.contains('hidden')).toBeFalse();
    const mobileCards = fixture.debugElement.query(By.css('.mobile-orders-cards'));
    expect(mobileCards).toBeNull();
  });

  it('counts all statuses independently while keeping pagination filtered without per-page counts', () => {
    getOrdersWithCount.and.callFake((options: any) => of({ items: [], total: options.status ? 5 : 42 }));
    component.setStatusFilter('confirmed');
    expect(component.allOrdersTotal()).toBe(42);
    expect(component.totalRecords()).toBe(5);
    component.loadOrders({ first: 10, rows: 10 });
    expect(getOrdersWithCount).toHaveBeenCalledTimes(3);
    component.refreshOrders();
    expect(getOrdersWithCount).toHaveBeenCalledTimes(5);
  });

  it('ignores stale counts and refreshes all-status counts for search and clear', () => {
    const oldCount = new Subject<any>();
    getOrdersWithCount.and.returnValue(of({ items: [], total: 5 }));
    getOrdersWithCount.and.callFake((options: any) => {
      if (!options.status && !options.q) return oldCount;
      return of({ items: [], total: options.status ? 2 : 9 });
    });
    component.setStatusFilter('pending');
    component.searchQuery.set('  phone  ');
    component.loadOrders();
    expect(getOrdersWithCount).toHaveBeenCalledWith({ q: 'phone', skip: 0, limit: 1 });
    expect(component.allOrdersTotal()).toBe(9);
    oldCount.next({ items: [], total: 100 });
    expect(component.allOrdersTotal()).toBe(9);
    component.clearSearch();
    expect(component.allOrdersTotal()).toBeNull();
    oldCount.next({ items: [], total: 42 });
    expect(component.allOrdersTotal()).toBe(42);
    component.setStatusFilter('all');
    oldCount.next({ items: [], total: 50 });
    expect(component.allOrdersTotal()).toBe(50);
  });

  it('filters orders by status and resets pagination offset', () => {
    getOrdersWithCount.and.returnValue(of({ items: orders(5), total: 5 }));
    component.first = 50;
    component.setStatusFilter('confirmed');
    expect(component.selectedStatusFilter()).toBe('confirmed');
    expect(component.first).toBe(0);
    expect(getOrdersWithCount).toHaveBeenCalledWith(jasmine.objectContaining({
      skip: 0,
      status: 'confirmed'
    }));
  });

  it('sets loadFailed, empties orders, and resets totalRecords on error', () => {
    component.orders.set(orders(2));
    component.totalRecords.set(2);
    getOrdersWithCount.and.returnValue(throwError(() => new Error('Network error')));

    component.loadOrders();

    expect(component.loadFailed()).toBeTrue();
    expect(component.orders()).toEqual([]);
    expect(component.totalRecords()).toBe(0);
  });
});

describe('OrdersComponent full coverage', () => {
  let component: OrdersComponent;
  let fixture: ComponentFixture<OrdersComponent>;
  let orderServiceSpy: any;
  let productServiceSpy: any;
  let paymentServiceSpy: any;
  let comboServiceSpy: any;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let confirmationService: ConfirmationService;
  let queryParams$: Subject<Record<string, string>>;
  let newOrderNotification$: Subject<void>;

  const sampleOrder: Order = {
    id: 'o1',
    orderNumber: 'ORD-1',
    status: 'Pending',
    paymentMethod: 'COD',
    payment_status: 'unpaid',
    amount_due: 500,
    totalAmount: 500,
    discountAmount: 50,
    combo_savings: 20,
    deliveryCharge: 70,
    orderDate: new Date('2026-01-01'),
    fullName: 'Alice',
    phoneNumber: '01712345678',
    district: 'Dhaka',
    subDistrict: 'Savar',
    fullAddress: 'Road 1',
    address: {
      full_name: 'Alice',
      phone: '01712345678',
      district: 'Dhaka',
      subdistrict: 'Savar',
      address_line: 'Road 1'
    },
    items: [
      { product: { id: 'p1', name: 'Clay Pot', code: 'CP1', price: 250 }, quantity: 2, unit_price: 200, price_at_purchase: 250 } as any,
      { product_id: 'p2', quantity: 1, is_gift: true } as any
    ],
    combos: [{ id: 'oc1', combo_id: 'c1', name: 'Bundle', kind: 'fixed', quantity: 1, list_total: '300', combo_price: '250', discount_applied: '50' } as any]
  } as any;

  beforeEach(async () => {
    queryParams$ = new Subject<Record<string, string>>();
    newOrderNotification$ = new Subject<void>();
    orderServiceSpy = {
      newOrderNotification$: newOrderNotification$.asObservable(),
      getOrdersWithCount: jasmine.createSpy('getOrdersWithCount').and.returnValue(of({ items: [sampleOrder], total: 1 })),
      getOrders: jasmine.createSpy('getOrders').and.returnValue(of([sampleOrder])),
      getOrderById: jasmine.createSpy('getOrderById').and.returnValue(of(sampleOrder)),
      adminConfirmOrder: jasmine.createSpy('adminConfirmOrder').and.returnValue(of(sampleOrder)),
      updateOrderStatus: jasmine.createSpy('updateOrderStatus').and.returnValue(of(sampleOrder)),
      adminCancelOrder: jasmine.createSpy('adminCancelOrder').and.returnValue(of(sampleOrder)),
      adminCompleteOrder: jasmine.createSpy('adminCompleteOrder').and.returnValue(of(sampleOrder)),
      editOrder: jasmine.createSpy('editOrder').and.returnValue(of({ order: sampleOrder })),
      exportOrdersCsv: jasmine.createSpy('exportOrdersCsv').and.returnValue(of(new Blob(['id,total']))),
      mapBackendOrder: jasmine.createSpy('mapBackendOrder').and.callFake((o: any) => o),
      clearCache: jasmine.createSpy('clearCache')
    };
    productServiceSpy = {
      getProductById: jasmine.createSpy('getProductById').and.returnValue(of({ id: 'p2', name: 'Lamp', price: 100, effective_price: 90 })),
      getProducts: jasmine.createSpy('getProducts').and.returnValue(of([{ id: 'p1', name: 'Clay Pot', price: 250 }])),
      getProductsWithCount: jasmine.createSpy('getProductsWithCount').and.returnValue(of({ items: [{ id: 'p3', name: 'Vase', price: 300 }], total: 1 })),
      getImageUrl: jasmine.createSpy('getImageUrl').and.callFake((u: any) => u || '')
    };
    paymentServiceSpy = {
      verifyPayment: jasmine.createSpy('verifyPayment').and.returnValue(of({})),
      rejectPayment: jasmine.createSpy('rejectPayment').and.returnValue(of({})),
      recordManualPayment: jasmine.createSpy('recordManualPayment').and.returnValue(of(sampleOrder)),
      voidPaymentEntry: jasmine.createSpy('voidPaymentEntry').and.returnValue(of(sampleOrder))
    };
    comboServiceSpy = {
      getCombos: jasmine.createSpy('getCombos').and.returnValue(of([{ id: 'c1', name: 'Bundle', kind: 'fixed', combo_price: 250, list_total: 300, savings: 50 }]))
    };
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    await TestBed.configureTestingModule({
      imports: [OrdersComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { queryParams: queryParams$.asObservable() } },
        { provide: Router, useValue: routerSpy },
        { provide: OrderService, useValue: orderServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: PaymentService, useValue: paymentServiceSpy },
        { provide: ComboService, useValue: comboServiceSpy },
        { provide: NotificationService, useValue: {} },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OrdersComponent);
    component = fixture.componentInstance;
    confirmationService = fixture.debugElement.injector.get(ConfirmationService);
    fixture.detectChanges();
  });

  it('should handle queryParams highlight and newOrderNotification on init', fakeAsync(() => {
    queryParams$.next({ highlight: 'o1' });
    expect(component.highlightedOrderId()).toBe('o1');
    expect(component.displayOrderDialog()).toBeTrue();
    tick(1000);
    expect(routerSpy.navigate).toHaveBeenCalled();

    orderServiceSpy.getOrdersWithCount.calls.reset();
    newOrderNotification$.next();
    expect(orderServiceSpy.getOrdersWithCount).toHaveBeenCalled();
  }));

  it('should handle search input debounce, setStatusFilter guard, and legacy getOrders path', fakeAsync(() => {
    component.setStatusFilter('all'); // same status guard

    component.onSearchInput({ target: { value: '017' } });
    tick(350);
    expect(component.searchQuery()).toBe('017');
    expect(component.isSearching()).toBeTrue();

    component.onSearchInput('018');
    tick(350);
    expect(component.searchQuery()).toBe('018');

    // Legacy getOrders path (full chunk, partial chunk, error)
    orderServiceSpy.getOrdersWithCount = undefined;
    orderServiceSpy.getOrders.and.returnValue(of(Array.from({ length: 10 }, (_, i) => ({ id: `${i}` }))));
    component.loadOrders({ first: 0, rows: 10 });
    expect(component.totalRecords()).toBe(11);

    orderServiceSpy.getOrders.and.returnValue(of([sampleOrder]));
    component.loadOrders({ first: 0, rows: 10 });
    expect(component.totalRecords()).toBe(1);

    orderServiceSpy.getOrders.and.returnValue(throwError(() => new Error('legacy err')));
    component.loadOrders({ first: 0, rows: 10 });
    expect(component.loadFailed()).toBeTrue();

    // Restore getOrdersWithCount and cover allOrdersTotal count error (line 296)
    orderServiceSpy.getOrdersWithCount = jasmine.createSpy('getOrdersWithCount').and.callFake((opts: any) => {
      if (!opts?.status) return throwError(() => new Error('count err'));
      return of({ items: [sampleOrder], total: 1 });
    });
    component.setStatusFilter('Pending');
    expect((component as any).allCountKey).toBeUndefined();
    orderServiceSpy.getOrdersWithCount.and.returnValue(of({ items: [sampleOrder], total: 1 }));
    component.setStatusFilter('all');
  }));

  it('should viewOrder, openOrderById, and ensureProductDetails (cache, error, empty)', () => {
    component.viewOrder(sampleOrder);
    expect(component.displayOrderDialog()).toBeTrue();
    expect(component.selectedOrder()?.id).toBe('o1');

    // viewOrder without id
    component.viewOrder({ items: [] } as any);
    expect(component.loadingDetails()).toBeFalse();

    // viewOrder getOrderById error fallback
    orderServiceSpy.getOrderById.and.returnValue(throwError(() => new Error('err')));
    component.viewOrder(sampleOrder);
    expect(component.loadingDetails()).toBeFalse();

    // openOrderById duplicate guard
    component.lastOpenedOrderId = 'o99';
    component.displayOrderDialog.set(true);
    component.openOrderById('o99');

    // openOrderById found via getOrderById
    component.displayOrderDialog.set(false);
    orderServiceSpy.getOrderById.and.returnValue(of(sampleOrder));
    component.openOrderById('o99');
    expect(orderServiceSpy.getOrderById).toHaveBeenCalledWith('o99');

    // openOrderById not found via getOrderById -> fallback search found & not found
    orderServiceSpy.getOrderById.and.returnValue(of(undefined));
    orderServiceSpy.getOrdersWithCount.and.returnValue(of({ items: [sampleOrder], total: 1 }));
    component.openOrderById('o100');

    orderServiceSpy.getOrdersWithCount.and.returnValue(of({ items: [], total: 0 }));
    component.openOrderById('o101');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Order not found' }));

    // openOrderById error
    orderServiceSpy.getOrderById.and.returnValue(throwError(() => new Error('err')));
    component.openOrderById('o102');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load order details' }));

    // ensureProductDetails with empty items & getProductById error
    component.ensureProductDetails({ items: [] } as any).subscribe();
    productServiceSpy.getProductById.and.returnValue(throwError(() => new Error('err')));
    component.ensureProductDetails({ items: [{ product_id: 'p_missing' }] } as any).subscribe();
  });

  it('should format payment, status, item, and customer helpers', () => {
    expect(component.getPaymentStatusInfo(null).rawStatus).toBe('unpaid');
    expect(component.getPaymentStatusInfo(sampleOrder).rawStatus).toBe('unpaid');
    expect(component.getPaymentSeverity(undefined)).toBe('warn');
    expect(component.getPaymentSeverity('paid')).toBe('success');
    expect(component.getPaymentSeverity('partially_paid')).toBe('warn');
    expect(component.getPaymentSeverity('awaiting_verification')).toBe('info');
    expect(component.getPaymentSeverity('refund_due')).toBe('danger');
    expect(component.getPaymentSeverity('refunded')).toBe('secondary');
    expect(component.isPaymentConfirmed('paid')).toBeTrue();
    expect(component.isPaymentConfirmed(undefined)).toBeFalse();

    for (const st of ['Confirmed', 'Completed', 'Shipping', 'Delivered', 'Pending', 'Cancelled', 'Other']) {
      expect(component.getSeverity(st)).toBeTruthy();
    }
    expect(component.getFulfillmentLabel('handover')).toBe('Handover');
    expect(component.getFulfillmentLabel('delivery')).toBe('Delivery');
    expect(component.getFulfillmentLabel(null)).toBe('Needs review');

    component.selectedOrder.set(null);
    expect(component.filteredOrderItems()).toEqual([]);
    component.selectedOrder.set(sampleOrder);
    expect(component.filteredOrderItems().length).toBe(2);
    component.itemSearchQuery.set('clay');
    expect(component.filteredOrderItems().length).toBe(1);
    component.itemSearchQuery.set('cp1');
    expect(component.filteredOrderItems().length).toBe(1);

    expect(component.getTotalItemUnits(null)).toBe(0);
    expect(component.getTotalItemUnits(sampleOrder)).toBe(3);
    expect(component.getOrderItemsTooltip(sampleOrder)).toContain('Clay Pot');
    expect(component.getOrderItemsTooltip({ items: [] } as any)).toBe('No items in order');

    const item = sampleOrder.items[0];
    expect(component.getItemFinalUnitPrice(item)).toBe(200);
    expect(component.getItemRegularUnitPrice(item)).toBe(250);
    expect(component.isItemDiscounted(item)).toBeTrue();
    expect(component.getItemDiscountLabel(item)).toBe('20% OFF');
    expect(component.getItemFinalTotal(item)).toBe(400);
    expect(component.getItemSavings(item)).toBe(100);

    const gift = sampleOrder.items[1];
    expect(component.getItemFinalUnitPrice(gift)).toBe(0);
    expect(component.isItemDiscounted(gift)).toBeFalse();
    expect(component.getItemDiscountLabel(gift)).toBe('');
    expect(component.getItemFinalTotal(gift)).toBe(0);
    expect(component.getItemSavings(gift)).toBe(0);

    expect(component.getCustomerInitial(sampleOrder)).toBe('A');
    expect(component.getCustomerInitial(null)).toBe('?');
    expect(component.getCustomerName(sampleOrder)).toBe('Alice');
    expect(component.getCustomerName(null)).toBe('Customer');
    expect(component.getCustomerPhone(sampleOrder)).toBe('01712345678');
    expect(component.getCustomerPhone(null)).toBe('');
    expect(component.getCustomerFullAddress(sampleOrder)).toContain('Road 1');
    expect(component.getCustomerFullAddress({ fullAddress: 'Legacy Addr' } as any)).toBe('Legacy Addr');
    expect(component.getCustomerFullAddress(null)).toBe('');
    expect(component.getOrderCombos(sampleOrder).length).toBe(1);
    expect(component.getOrderComboLines(sampleOrder, 'oc1')).toEqual([]);
    expect(component.getOrderComboLines(null, 'oc1')).toEqual([]);
    expect(component.getStandaloneLines(sampleOrder).length).toBe(2);
    expect(component.getStandaloneLines(null)).toEqual([]);
  });

  it('should copyToClipboard (supported, rejected, and unsupported)', fakeAsync(() => {
    const writeText = jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    component.copyToClipboard('ORD-1', 'Order #');
    tick();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Copied' }));

    writeText.and.returnValue(Promise.reject(new Error('denied')));
    component.copyToClipboard('ORD-1', 'Order #');
    tick();

    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    component.copyToClipboard('ORD-1', 'Order #');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Clipboard not supported.' }));
  }));

  it('should updateStatus, cancel, complete, verify, reject, recordManualPayment, and voidEntry (success & error)', () => {
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    component.selectedOrder.set(sampleOrder);

    component.confirmDirectOrder(sampleOrder);
    expect(orderServiceSpy.adminConfirmOrder).toHaveBeenCalledWith('o1');

    orderServiceSpy.adminConfirmOrder.and.returnValue(throwError(() => ({ error: { detail: 'Confirm err' } })));
    component.confirmDirectOrder(sampleOrder);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Confirm err' }));

    component.cancelDirectOrder(sampleOrder);
    expect(component.displayCancelDialog()).toBeTrue();
    component.confirmCancelOrder();
    expect(orderServiceSpy.adminCancelOrder).toHaveBeenCalled();

    orderServiceSpy.adminCancelOrder.and.returnValue(throwError(() => ({ error: { detail: 'Cancel err' } })));
    component.confirmCancelOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Cancel err' }));

    component.completeDirectOrder(sampleOrder);
    expect(component.displayCompleteDialog()).toBeTrue();
    component.confirmCompleteOrder();
    expect(orderServiceSpy.adminCompleteOrder).toHaveBeenCalled();

    orderServiceSpy.adminCompleteOrder.and.returnValue(throwError(() => ({ error: { detail: 'Complete err' } })));
    component.confirmCompleteOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Complete err' }));

    component.openVerifyDialog(sampleOrder);
    component.confirmVerifyPayment();
    expect(paymentServiceSpy.verifyPayment).toHaveBeenCalled();

    paymentServiceSpy.verifyPayment.and.returnValue(throwError(() => ({ error: { detail: 'Verify err' } })));
    component.confirmVerifyPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Verify err' }));

    component.openRejectDialog();
    component.confirmRejectPayment();
    expect(paymentServiceSpy.rejectPayment).toHaveBeenCalled();

    paymentServiceSpy.rejectPayment.and.returnValue(throwError(() => ({ error: { detail: 'Reject err' } })));
    component.confirmRejectPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Reject err' }));

    component.openManualPaymentDialog('refund');
    component.selectedOrder.set({ ...sampleOrder, amount_due: -100 });
    component.openManualPaymentDialog('refund');
    expect(component.manualPaymentAmount()).toBe('100');

    component.selectedOrder.set({ ...sampleOrder, amount_due: 150 });
    component.openManualPaymentDialog('payment');
    expect(component.manualPaymentAmount()).toBe('150');
    component.selectedOrder.set(sampleOrder);
    component.openManualPaymentDialog('payment');
    component.manualPaymentAmount.set('0');
    component.confirmManualPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Invalid Amount' }));

    component.manualPaymentAmount.set('200');
    component.confirmManualPayment();
    expect(paymentServiceSpy.recordManualPayment).toHaveBeenCalled();

    paymentServiceSpy.recordManualPayment.and.returnValue(throwError(() => ({ error: { detail: 'Manual err' } })));
    component.confirmManualPayment();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Manual err' }));

    const tx = { id: 'tx1', source: 'manual' } as any;
    expect(component.canVoidTransaction(tx)).toBeTrue();
    expect(component.canVoidTransaction({ id: 'tx2', voided_at: '2026-01-01' } as any)).toBeFalse();
    component.openVoidDialog(tx);
    component.confirmVoidEntry();
    expect(paymentServiceSpy.voidPaymentEntry).toHaveBeenCalled();

    paymentServiceSpy.voidPaymentEntry.and.returnValue(throwError(() => ({ error: { detail: 'Void err' } })));
    component.confirmVoidEntry();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Void err' }));
  });

  it('should open edit order modal, edit items/combos/address, preview, and save', fakeAsync(() => {
    expect(component.canEditOrder(null)).toBeFalse();
    expect(component.canEditOrder({ channel: 'offline', status: 'Pending' } as any)).toBeFalse();
    component.openEditOrderModalDirect({ channel: 'offline', status: 'Pending' } as any);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Cannot Edit' }));

    component.selectedOrder.set(null);
    component.openEditOrderModal();
    component.selectedOrder.set(sampleOrder);
    component.openEditOrderModal();
    expect(component.displayEditOrderDialog()).toBeTrue();

    // Edit without id & with getOrderById + ensureProductDetails error (lines 953-957)
    component.prepareAndOpenEditModal({ status: 'Pending', items: [] } as any);
    orderServiceSpy.getOrderById.and.returnValue(throwError(() => new Error('err')));
    const ensureSpy = spyOn(component, 'ensureProductDetails').and.returnValue(throwError(() => new Error('ensure err')));
    component.openEditOrderModalDirect(sampleOrder);
    ensureSpy.and.callThrough();

    // initializeEditModal with 'Product' fallback names & string combo numbers
    (component as any).initializeEditModal({
      id: 'o2',
      items: [
        { product_id: '1234567890', name: 'Product', quantity: 0 },
        { name: '', quantity: 1 }
      ],
      combos: [{ id: 'oc2', name: 'C', list_total: '100', combo_price: '80', discount_applied: '20' }]
    } as any);

    // loadCatalogProductsIfNeeded enriching basket & error path (lines 1085-1120)
    component.allCatalogProducts.set([]);
    component.catalogProductsLoading.set(false);
    component.editBasketItems.set([{ product_id: 'p1', name: 'Product (p1)', price: 10, quantity: 1, imageUrl: '', code: '' }]);
    productServiceSpy.getProducts.and.returnValue(of([{ id: 'p1', name: 'Clay Pot', code: 'CP1', imageUrl: 'img.jpg' }] as any));
    component.loadCatalogProductsIfNeeded();
    expect(component.editBasketItems()[0].name).toBe('Clay Pot');

    component.allCatalogProducts.set([]);
    component.catalogProductsLoading.set(false);
    productServiceSpy.getProducts.and.returnValue(throwError(() => new Error('cat err')));
    component.loadCatalogProductsIfNeeded();
    expect(component.catalogProductsLoading()).toBeFalse();

    // fetchEditPreview error (lines 1346-1349)
    orderServiceSpy.editOrder.and.returnValue(throwError(() => new Error('preview err')));
    component.fetchEditPreview();
    expect(component.editPreviewLoading()).toBeFalse();
    orderServiceSpy.editOrder.and.returnValue(of({ order: sampleOrder, preview: {} } as any));

    component.onEditDistrictChange('Tangail');
    component.onEditDistrictChange('Unknown');
    component.onEditSubDistrictChange('Mirzapur');
    component.openAddProductPicker();
    component.onAddProductDropdownChange('p1');
    component.onAddProductDropdownChange(null);
    component.closeAddProductPicker();

    component.onAddProductFilter({ originalEvent: {} as Event, filter: 'va' });
    component.onAddProductFilter({ originalEvent: {} as Event, filter: 'a' });

    component.onEditProductSearch('');
    component.onEditProductSearch('va');
    tick(300);
    expect(component.editProductSearchResults().length).toBe(1);

    productServiceSpy.getProductsWithCount.and.returnValue(throwError(() => new Error('err')));
    component.onEditProductSearch('va');
    tick(300);

    component.updateEditItemQuantity(0, 1);
    component.updateEditItemQuantity(0, -99);
    component.removeEditItem(0);

    const mixCombo: any = { id: 'c2', name: 'Mix', kind: 'mix_and_match', slot_count: 2 };
    component.addComboToEdit(mixCombo);
    expect(component.editMixPickerVisible()).toBeTrue();
    component.onEditPicksConfirmed({ combo: mixCombo, picks: ['p1', 'p2'] });
    component.updateEditComboQuantity(0, 1);
    component.updateEditComboQuantity(0, 25); // limit warn
    component.updateEditComboQuantity(0, -99); // removes
    component.removeEditCombo(0);

    // Empty basket guard
    component.editBasketItems.set([]);
    component.editOrderCombos.set([]);
    component.confirmSaveEditOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Basket cannot be empty.' }));

    // Save success & error
    component.addEditProduct({ id: 'p1', name: 'Clay Pot', price: 250 });
    component.confirmSaveEditOrder();
    expect(orderServiceSpy.editOrder).toHaveBeenCalled();

    orderServiceSpy.editOrder.and.returnValue(throwError(() => ({ error: { detail: 'Edit save err' } })));
    component.confirmSaveEditOrder();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Edit save err' }));

    const ev = { stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
    component.openOrderActionMenu(ev, sampleOrder);
    const spyAct = jasmine.createSpy('act');
    component.executeOrderAction(spyAct);
    expect(spyAct).toHaveBeenCalledWith(sampleOrder);
  }));

  it('should export CSV and download admin invoice (success & error)', async () => {
    const mockAnchor = { href: '', download: '', click: jasmine.createSpy('click') } as any;
    spyOn(document, 'createElement').and.returnValue(mockAnchor);
    spyOn(document.body, 'appendChild').and.stub();
    spyOn(document.body, 'removeChild').and.stub();
    spyOn(window.URL, 'createObjectURL').and.returnValue('blob:url');
    spyOn(window.URL, 'revokeObjectURL').and.stub();

    component.downloadOrders();
    expect(orderServiceSpy.exportOrdersCsv).toHaveBeenCalled();
    expect(mockAnchor.click).toHaveBeenCalled();

    orderServiceSpy.exportOrdersCsv.and.returnValue(throwError(() => new Error('csv err')));
    component.downloadOrders();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Export Failed' }));

    const downloadReceipt = jasmine.createSpy('downloadReceipt').and.returnValue(Promise.resolve());
    (component as any).adminInvoice = { downloadReceipt };
    component.downloadAdminInvoice(null as any);

    // Empty catalog + getProducts error + getOrderById error + minimal order fields
    component.allCatalogProducts.set([]);
    productServiceSpy.getProducts.and.returnValue(throwError(() => new Error('cat err')));
    orderServiceSpy.getOrderById.and.returnValue(throwError(() => new Error('ord err')));
    component.downloadAdminInvoice({ id: 'o_min' } as any);
    await Promise.resolve();
    await Promise.resolve();

    // Empty catalog + getProducts success + no order.id
    component.allCatalogProducts.set([]);
    productServiceSpy.getProducts.and.returnValue(of([{ id: 'p1', name: 'Pot' }] as any));
    component.downloadAdminInvoice({ items: [] } as any);
    await Promise.resolve();
    await Promise.resolve();

    // ensureProductDetails error in downloadAdminInvoice (lines 1482-1490)
    spyOn(component, 'ensureProductDetails').and.returnValue(throwError(() => new Error('ensure fail')));
    component.downloadAdminInvoice(sampleOrder);
    await Promise.resolve();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to prepare invoice details.' }));
    (component.ensureProductDetails as jasmine.Spy).and.callThrough();

    orderServiceSpy.getOrderById.and.returnValue(of(sampleOrder));
    component.downloadAdminInvoice(sampleOrder);
    await Promise.resolve();
    await Promise.resolve();
    expect(downloadReceipt).toHaveBeenCalled();

    downloadReceipt.and.returnValue(Promise.reject(new Error('pdf err')));
    component.downloadAdminInvoice(sampleOrder);
    await Promise.resolve();
    await Promise.resolve();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to generate PDF.' }));
  });

  it('should cover all remaining edge, fallback, and guard branches', fakeAsync(() => {
    // loadOrders with undefined first & 0 rows
    component.loadOrders({ first: undefined, rows: 0 } as any);

    // Stale request guards in loadOrders (lines 306, 313)
    const staleNext = new Subject<any>();
    orderServiceSpy.getOrders.and.returnValue(staleNext.asObservable());
    component.loadOrders();
    (component as any).ordersRequest++;
    staleNext.next({ items: [], total: 0 });

    const staleErr = new Subject<any>();
    orderServiceSpy.getOrders.and.returnValue(staleErr.asObservable());
    component.loadOrders();
    (component as any).ordersRequest++;
    staleErr.error(new Error('stale'));

    // onSearchInput without target.value
    component.onSearchInput({ target: {} } as any);
    tick(350);

    // applyCachedProducts & item/customer helpers with sparse fields
    (component as any).applyCachedProducts({ items: undefined, paymentStatus: 'Pending' } as any);
    (component as any).applyCachedProducts({ items: [{ product: {}, name: 'ItemName' }], payment_status: 'Paid', amount_due: 0 } as any);
    component.allCatalogProducts.set([{ id: 'p-empty', name: '' } as any]);
    (component as any).applyCachedProducts({ items: [{ product: { id: 'p-empty', name: 'Fallback' } }] } as any);

    expect(component.getTotalItemUnits({ items: [{ quantity: 0 }] } as any)).toBe(1);
    expect(component.getOrderItemsTooltip({ items: [{ product: {}, quantity: 0 }] } as any)).toContain('Item');
    expect(component.getItemFinalUnitPrice({} as any)).toBe(0);
    expect(component.getItemFinalUnitPrice({ price_at_purchase: 70 } as any)).toBe(70);
    expect(component.getItemFinalUnitPrice({ product: { effective_price: 50 } } as any)).toBe(50);
    expect(component.getItemFinalUnitPrice({ product: { price: 80 } } as any)).toBe(80);
    expect(component.getItemRegularUnitPrice({} as any)).toBe(0);
    expect(component.getItemRegularUnitPrice({ price_at_purchase: 70 } as any)).toBe(70);
    expect(component.getItemRegularUnitPrice({ product: { price: 80 } } as any)).toBe(80);
    expect(component.getItemDiscountLabel({ unit_price: 100, regular_price: 50 } as any)).toBe('');
    expect(component.getItemFinalTotal({ unit_price: 50, quantity: 0 } as any)).toBe(50);
    expect(component.getItemSavings({ unit_price: 50, regular_price: 100, quantity: 0 } as any)).toBe(50);

    expect(component.getCustomerInitial(null)).toBe('?');
    expect(component.getCustomerName({ fullName: '', address: {} } as any)).toBe('Customer');
    expect(component.getCustomerPhone({ phoneNumber: '', address: {} } as any)).toBe('');
    expect(component.getCustomerFullAddress({ fullAddress: '' } as any)).toBe('');

    // Order actions null guards & fallback error messages
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept?.());
    orderServiceSpy.adminConfirmOrder.and.returnValue(throwError(() => ({})));
    component.updateStatus({ id: 'o-no-num', orderNumber: '' } as any, 'Confirmed');

    component.orderToCancel.set(null);
    component.confirmCancelOrder();
    component.openCancelDialog(sampleOrder);
    orderServiceSpy.adminCancelOrder.and.returnValue(throwError(() => ({})));
    component.confirmCancelOrder();

    component.openCompleteDialog({ ...sampleOrder, paymentMethod: 'bkash', amount_due: 0 });
    component.openCompleteDialog({ ...sampleOrder, paymentMethod: undefined as any, amount_due: 100 });
    component.orderToComplete.set(null);
    component.confirmCompleteOrder();
    component.openCompleteDialog(sampleOrder);
    orderServiceSpy.adminCompleteOrder.and.returnValue(throwError(() => ({})));
    component.confirmCompleteOrder();

    component.openVerifyDialog({ ...sampleOrder, amount_due: 0 });
    component.selectedOrder.set(null);
    component.confirmVerifyPayment();
    component.selectedOrder.set(sampleOrder);
    component.verifyAmount.set('');
    paymentServiceSpy.verifyPayment.and.returnValue(throwError(() => ({})));
    component.confirmVerifyPayment();

    component.selectedOrder.set(null);
    component.confirmRejectPayment();
    component.selectedOrder.set(sampleOrder);
    paymentServiceSpy.rejectPayment.and.returnValue(throwError(() => ({})));
    component.confirmRejectPayment();

    component.selectedOrder.set({ ...sampleOrder, amount_due: 0 });
    component.openManualPaymentDialog();
    component.openManualPaymentDialog('refund');
    component.selectedOrder.set(null);
    component.confirmManualPayment();
    component.selectedOrder.set(sampleOrder);
    component.manualPaymentKind.set('refund');
    component.manualPaymentAmount.set('100');
    paymentServiceSpy.recordManualPayment.and.returnValue(of({} as any));
    component.confirmManualPayment();
    paymentServiceSpy.recordManualPayment.and.returnValue(throwError(() => ({})));
    component.confirmManualPayment();

    component.selectedOrder.set(null);
    component.voidEntryId.set('tx1');
    component.confirmVoidEntry();
    component.selectedOrder.set(sampleOrder);
    paymentServiceSpy.voidPaymentEntry.and.returnValue(throwError(() => ({})));
    component.confirmVoidEntry();

    expect(component.canVoidTransaction({ source: undefined } as any)).toBeFalse();
    expect(component.canVoidTransaction({ source: 'delivery_collection' } as any)).toBeTrue();
    expect(component.canVoidTransaction({ source: 'backfill' } as any)).toBeTrue();
    expect(component.canEditOrder({ status: 'Confirmed' } as any)).toBeTrue();

    orderServiceSpy.getOrderById.and.returnValue(of(null as any));
    component.openEditOrderModalDirect(sampleOrder);

    (component as any).initializeEditModal({
      id: 'o-sparse',
      items: undefined,
      combos: [{ id: 'oc1', name: 'C', list_total: 0, combo_price: 0, discount_applied: 0 }]
    } as any);

    // Edit modal helper edge branches
    component.allCatalogProducts.set([{ id: 'p1', name: 'Clay Pot', price: 100 } as any]);
    component.loadCatalogProductsIfNeeded();
    component.allCatalogProducts.set([]);
    productServiceSpy.getProducts.and.returnValue(of(null as any));
    component.editBasketItems.set([
      { product_id: 'p-other', name: 'Existing', price: 10, quantity: 1, imageUrl: '', code: '' },
      { product_id: 'p1', name: 'Product', price: 10, quantity: 1, imageUrl: 'x', code: 'y' }
    ]);
    component.loadCatalogProductsIfNeeded();
    component.allCatalogProducts.set([]);
    productServiceSpy.getProducts.and.returnValue(of([{ id: 'p1', name: 'Clay Pot', price: 100 } as any]));
    component.loadCatalogProductsIfNeeded();

    component.onAddProductDropdownChange('nonexistent');
    component.onAddProductDropdownChange('p1');
    component.onAddProductFilter(null as any);
    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: [] } as any));
    component.onAddProductFilter({ originalEvent: {} as Event, filter: 'va' });
    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: [{ id: 'p1', name: 'Clay Pot' }] } as any));
    component.onAddProductFilter({ originalEvent: {} as Event, filter: 'va' });

    comboServiceSpy.getCombos.and.returnValue(of(null as any));
    component.loadAvailableCombos();
    component.addComboToEdit({ id: 'c1', name: 'Fixed', kind: 'fixed', combo_price: '100', list_total: '120', savings: '20' } as any);
    component.addComboToEdit({ id: 'c2', name: 'Zero', kind: 'fixed', combo_price: 0, list_total: 0, savings: 0 } as any);
    component.updateEditComboQuantity(99, 1);

    expect(component.getOrderCombos(null)).toEqual([]);
    expect(component.getOrderComboLines(null, 'c1')).toEqual([]);
    expect(component.getStandaloneLines(null)).toEqual([]);

    component.editAddress.set({});
    component.editReason.set('');
    component.editOrderCombos.set([{ combo_id: 'c1', name: 'C', kind: 'fixed', quantity: 1, list_total: 0, combo_price: 0, discount_applied: 0, picks: [] }]);
    (component as any).buildEditPayload();

    component.selectedOrder.set(null);
    component.fetchEditPreview();
    component.confirmSaveEditOrder();

    component.selectedOrder.set(sampleOrder);
    component.editBasketItems.set([]);
    component.editOrderCombos.set([]);
    component.fetchEditPreview();

    component.addEditProduct({ id: 'p1', name: 'Pot', price: 100 });
    component.addEditProduct({ id: 'p1', name: 'Pot', price: 100 });
    orderServiceSpy.editOrder.and.returnValue(throwError(() => ({})));
    component.confirmSaveEditOrder();

    // downloadAdminInvoice with null responses
    component.allCatalogProducts.set([]);
    productServiceSpy.getProducts.and.returnValue(of(null as any));
    orderServiceSpy.getOrderById.and.returnValue(of(null as any));
    component.downloadAdminInvoice(sampleOrder);
    tick();

    // Cover stale request guards in loadOrders (lines 306, 313)
    const staleNext$ = new Subject<any>();
    const staleErr$ = new Subject<any>();
    orderServiceSpy.getOrdersWithCount.and.returnValue(staleNext$.asObservable());
    component.loadOrders();
    orderServiceSpy.getOrdersWithCount.and.returnValue(staleErr$.asObservable());
    component.loadOrders();
    orderServiceSpy.getOrdersWithCount.and.returnValue(of({ items: [], total: 0 }));
    component.loadOrders();
    staleNext$.next({ items: [], total: 0 });
    staleErr$.error(new Error('stale'));

    // Also cover query !== this.searchQuery().trim() when request === this.ordersRequest
    const queryChanged$ = new Subject<any>();
    orderServiceSpy.getOrdersWithCount.and.returnValue(queryChanged$.asObservable());
    component.searchQuery.set('initial');
    component.loadOrders();
    component.searchQuery.set('changed');
    queryChanged$.next({ items: [], total: 0 });

    // Cover applyCachedProducts cached.name='' fallback (line 508) and getPaymentStatusInfo (lines 522-523)
    component.allCatalogProducts.set([{ id: 'p1', name: '', code: '', imageUrl: '' } as any]);
    (component as any).applyCachedProducts({
      id: 'o-enr',
      items: [
        { product: { id: 'p1', name: '', code: 'c', imageUrl: 'i' }, name: 'ItemFallback' },
        { product: { id: 'p1', name: 'ProdName' } }
      ]
    });
    (component as any).applyCachedProducts({ id: 'o-enr-empty', items: undefined });
    component.getPaymentStatusInfo({ payment_status: '', paymentStatus: 'paid', amount_due: 0, paymentMethod: 'cod' } as any);

    // Cover getCustomerInitial when getCustomerName returns empty string (line 641)
    spyOn(component, 'getCustomerName').and.returnValue('');
    expect(component.getCustomerInitial(sampleOrder)).toBe('?');

    // Cover remaining branches: 758, 862, 1042, 1046, 1050, 1056, 1066, 1289, 1294, 1302 & removeEditCombo callback
    component.openVerifyDialog({ id: 'o-v', totalAmount: 0 } as any);
    component.selectedOrder.set(sampleOrder);
    component.manualPaymentAmount.set('100');
    paymentServiceSpy.recordManualPayment.and.returnValue(throwError(() => ({ error: { detail: 'Custom err' } })));
    component.confirmManualPayment();

    component.onEditDistrictChange(null);
    component.editAddress.set({ subdistrict: undefined });
    component.onEditDistrictChange('Dhaka');
    component.editAddress.set({ subdistrict: 'Savar' });
    component.onEditDistrictChange('Dhaka');
    component.onEditSubDistrictChange(null);

    component.editOrderCombos.set([{ combo_id: 'c1', name: 'C', kind: 'fixed', quantity: 1, list_total: 0, combo_price: 0, discount_applied: 0, picks: [] }]);
    component.removeEditCombo(0);

    expect(component.getOrderComboLines({ id: 'o1', items: undefined } as any, 'c1')).toEqual([]);
    expect(component.getOrderComboLines({ id: 'o1', items: [{ order_combo_id: 'c1' }] } as any, 'c1').length).toBe(1);
    expect(component.getStandaloneLines({ id: 'o1', items: undefined } as any)).toEqual([]);

    component.editAddress.set({ email: 'a@b.com' });
    (component as any).buildEditPayload();

    (component as any).productDetailCache.set('p-noname', { id: 'p-noname', name: '', code: 'C1', imageUrl: '' });
    const enriched = (component as any).applyCachedProducts({
      id: 'o-noname',
      items: [{ product: { id: 'p-noname', name: '' }, name: 'ItemFallback', quantity: 1 }]
    });
    expect(enriched.items[0].product.name).toBe('ItemFallback');

    component.selectedOrder.set({ id: 'o-err' } as any);
    paymentServiceSpy.recordManualPayment.and.returnValue(throwError(() => ({})));
    component.manualPaymentAmount.set('100');
    component.confirmManualPayment();
  }));
});
