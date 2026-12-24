import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { OutSalesListComponent } from './out-sales-list.component';
import { OrderService, OutSalesService, ProductService } from '../../../core/services';
import { Order } from '../../../models/order.model';
import { Product } from '../../../models/product.model';

describe('OutSalesListComponent', () => {
  let component: OutSalesListComponent;
  let fixture: ComponentFixture<OutSalesListComponent>;
  let outSalesServiceSpy: jasmine.SpyObj<OutSalesService>;
  let orderServiceSpy: jasmine.SpyObj<OrderService>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let confirmationService: ConfirmationService;

  const prod1: Product = { id: 'p1', name: 'Clay Pot', code: 'CP1', price: 200, effective_price: 150, cost: 80 } as any;
  const prod2: Product = { id: 'p2', name: 'Lamp', price: 100, discount_type: 'PERCENT', discount_value: 20 } as any;
  const prod3: Product = { id: 'p3', name: 'Vase', price: 300, discount_type: 'FIXED', discount_value: 50 } as any;

  const saleAwaiting: Order = {
    id: 's1',
    orderNumber: 'OUT-1',
    status: 'cod_processing',
    fulfillment: 'delivery',
    paymentMethod: 'cod',
    totalAmount: 200,
    orderDate: new Date('2026-01-01'),
    fullName: 'Alice',
    phoneNumber: '01712345678',
    district: 'Dhaka',
    fullAddress: 'Road 1',
    items: [{ product: { id: 'p1', name: 'Clay Pot', price: 200 }, quantity: 1, unit_price: 150 } as any]
  } as any;

  const saleHandover: Order = {
    id: 's2',
    orderNumber: 'OUT-2',
    status: 'completed',
    fulfillment: 'handover',
    paymentMethod: 'cash',
    totalAmount: 0,
    items: [{ product_id: 'p2', quantity: 1, is_gift: true } as any]
  } as any;

  const saleReview: Order = {
    id: 's3',
    orderNumber: 'OUT-3',
    status: 'completed',
    fulfillment: null,
    needs_review: true,
    items: []
  } as any;

  const saleCancelled: Order = {
    id: 's4',
    orderNumber: 'OUT-4',
    status: 'cancelled',
    isVoided: true,
    items: []
  } as any;

  beforeEach(async () => {
    outSalesServiceSpy = jasmine.createSpyObj('OutSalesService', [
      'getAllSales',
      'setFulfillment',
      'updateSale',
      'voidSale'
    ]);
    orderServiceSpy = jasmine.createSpyObj('OrderService', ['adminCancelOrder', 'adminCompleteOrder']);
    productServiceSpy = jasmine.createSpyObj('ProductService', ['getAllProducts', 'getImageUrl']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    outSalesServiceSpy.getAllSales.and.returnValue(of([saleAwaiting, saleHandover, saleReview, saleCancelled]));
    outSalesServiceSpy.setFulfillment.and.returnValue(of({} as any));
    outSalesServiceSpy.updateSale.and.returnValue(of({} as any));
    outSalesServiceSpy.voidSale.and.returnValue(of({} as any));
    orderServiceSpy.adminCancelOrder.and.returnValue(of({} as any));
    orderServiceSpy.adminCompleteOrder.and.returnValue(of({} as any));
    productServiceSpy.getAllProducts.and.returnValue(of([prod1, prod2, prod3]));
    productServiceSpy.getImageUrl.and.callFake((u: any) => u || '');

    await TestBed.configureTestingModule({
      imports: [OutSalesListComponent],
      providers: [
        provideNoopAnimations(),
        { provide: OutSalesService, useValue: outSalesServiceSpy },
        { provide: OrderService, useValue: orderServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OutSalesListComponent);
    component = fixture.componentInstance;
    confirmationService = fixture.debugElement.injector.get(ConfirmationService);
    fixture.detectChanges();
  });

  it('should load sales, review count, and apply all filters & search', () => {
    expect(component.sales().length).toBe(4);
    expect(component.reviewCount()).toBe(4);

    for (const f of ['awaiting', 'review', 'delivered', 'handover', 'cancelled', 'unknown' as any, 'all'] as const) {
      component.setFilter(f);
    }

    expect((component as any).isBrowser()).toBeTrue();
    expect(component.findProduct(null, 'Clay Pot')?.id).toBe('p1');
    expect(component.findProduct(null, 'Missing')).toBeUndefined();

    component.searchQuery.set('OUT-1');
    component.onSearchChange();
    expect(component.filteredSales().map(s => s.id)).toEqual(['s1']);

    component.clearSearch();
    expect(component.filteredSales().length).toBe(4);

    // Error paths for loadSales, loadReviewQueueCount, loadProducts
    outSalesServiceSpy.getAllSales.and.returnValues(
      of([saleAwaiting]),
      throwError(() => new Error('review err'))
    );
    component.products.set([]);
    productServiceSpy.getAllProducts.and.returnValue(throwError(() => new Error('prod err')));
    component.loadSales();

    outSalesServiceSpy.getAllSales.and.returnValue(throwError(() => new Error('err')));
    component.loadSales();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load offline sales list.' }));
  });

  it('should compute status, payment method, and helper flags', () => {
    expect(component.getStatusInfo(saleCancelled).label).toBe('Voided');
    expect(component.getStatusInfo({ status: 'cancelled' } as any).label).toBe('Cancelled / Returned');
    expect(component.getStatusInfo(saleAwaiting).label).toBe('Awaiting delivery · COD');
    expect(component.getStatusInfo({ status: 'paid' } as any).label).toBe('Awaiting delivery · Prepaid');
    expect(component.getStatusInfo({ status: 'completed', fulfillment: 'delivery' } as any).label).toBe('Delivered');
    expect(component.getStatusInfo(saleHandover).label).toBe('Handed over');
    expect(component.getStatusInfo(saleReview).label).toBe('Needs review');
    expect(component.getStatusInfo({ status: 'pending' } as any).label).toBe('Pending');
    expect(component.getStatusInfo({ status: 'custom' } as any).label).toBe('custom');

    expect(component.getPaymentMethodLabel(null)).toBe('Cash (Stall)');
    expect(component.getPaymentMethodLabel('cash')).toBe('Cash (Stall)');
    expect(component.getPaymentMethodLabel('cod')).toBe('COD');
    expect(component.getPaymentMethodLabel('bkash')).toBe('bKash');
    expect(component.getPaymentMethodLabel('card')).toBe('card');

    expect(component.getPaymentStatusInfo(saleHandover).label).toBe('No charge');
    expect((component.getPaymentStatusInfo(saleAwaiting) as any).rawStatus).toBe('unpaid');
    expect(component.hasGift(saleHandover)).toBeTrue();
    expect(component.isDeliveryInProgress(saleAwaiting)).toBeTrue();
    expect(component.isAwaitingDelivery(null)).toBeFalse();
    expect(component.isCompletedSale(null)).toBeFalse();
    expect(component.isCompletedSale(saleHandover)).toBeTrue();
    expect(component.isCancelledSale(null)).toBeFalse();
    expect(component.isCancelledSale(saleCancelled)).toBeTrue();
    expect(component.needsReview(null)).toBeFalse();
    expect(component.needsReview(saleReview)).toBeTrue();
  });

  it('should handle markDelivered (single, bulk, invalid date, and errors)', () => {
    component.confirmMarkDelivered(null as any);
    component.targetDeliverySales.set([]);
    component.submitMarkDelivered();

    component.confirmMarkDelivered(saleAwaiting);
    expect(component.markDeliveredModalVisible()).toBeTrue();
    component.markDeliveredAt = 'invalid-date' as any;
    component.submitMarkDelivered();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Invalid Date' }));

    component.markDeliveredAt = new Date();
    component.submitMarkDelivered();
    expect(outSalesServiceSpy.setFulfillment).toHaveBeenCalled();

    // Single without deliveredAt (awaiting -> adminCompleteOrder, non-awaiting -> setFulfillment)
    component.markDeliveredAt = null;
    component.targetDeliverySales.set([saleAwaiting]);
    component.submitMarkDelivered();
    expect(orderServiceSpy.adminCompleteOrder).toHaveBeenCalledWith('s1');

    component.targetDeliverySales.set([saleReview]);
    component.submitMarkDelivered();

    orderServiceSpy.adminCompleteOrder.and.returnValue(throwError(() => ({ error: { detail: 'Complete err' } })));
    component.targetDeliverySales.set([saleAwaiting]);
    component.submitMarkDelivered();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Delivery Failed' }));

    // Bulk mark delivered
    component.selectedSales = [saleHandover];
    component.confirmBulkMarkDelivered();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'No Eligible Sales' }));

    orderServiceSpy.adminCompleteOrder.and.returnValue(of({} as any));
    component.selectedSales = [saleAwaiting, { ...saleAwaiting, id: 's1b' }];
    component.confirmBulkMarkDelivered();
    expect(component.targetDeliverySales().length).toBe(2);
    component.submitMarkDelivered();

    // Partial failure in bulk with deliveredAt
    component.markDeliveredAt = new Date();
    outSalesServiceSpy.setFulfillment.and.returnValues(of({} as any), throwError(() => new Error('fail')));
    component.targetDeliverySales.set([saleAwaiting, { ...saleAwaiting, id: 's1b' }]);
    component.submitMarkDelivered();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Some Deliveries Failed' }));
  });

  it('should handle cancel modal and submitCancelSale', () => {
    component.cancellingSale.set(null);
    component.submitCancelSale();

    component.openCancelModal(saleAwaiting);
    expect(component.cancelDialogVisible()).toBeTrue();
    component.submitCancelSale();
    expect(orderServiceSpy.adminCancelOrder).toHaveBeenCalled();

    component.cancellingSale.set(saleAwaiting);
    orderServiceSpy.adminCancelOrder.and.returnValue(throwError(() => ({ error: { detail: 'Cancel err' } })));
    component.submitCancelSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Cancel err' }));
  });

  it('should handle quickClassifyHandover and classify modal flows', () => {
    component.quickClassifyHandover(null as any);
    component.quickClassifyHandover({ id: 's3b', paymentMethod: 'bkash' } as any);
    component.quickClassifyHandover(saleReview);
    expect(outSalesServiceSpy.setFulfillment).toHaveBeenCalledWith('s3', { fulfillment: 'handover', payment_method: 'cash' });

    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ error: { detail: 'Quick fail' } })));
    component.quickClassifyHandover(saleReview);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Quick fail' }));

    outSalesServiceSpy.setFulfillment.and.returnValue(of({} as any));

    // Cover closeAllCalendarOverlays with visible overlays (including throwing hideOverlay)
    component.classifyCalendar = { overlayVisible: true, hideOverlay: () => { throw new Error('err'); } } as any;
    component.calendars = [{ overlayVisible: true, hideOverlay: jasmine.createSpy('hideOverlay') }] as any;
    component.openClassifyModal({ ...saleAwaiting, paymentMethod: 'bkash', district: 'Dhaka' } as any);
    component.openClassifyModal({ ...saleAwaiting, paymentMethod: 'bkash', district: 'Unknown' } as any);
    component.classifyCalendar = undefined;
    component.calendars = undefined as any;

    component.openClassifyModal(saleReview, 'handover');
    component.onSelectClassifyChoice('delivered');
    component.onSelectClassifyChoice('handover');
    component.classifyHandoverPaymentMethod = null;
    component.submitClassification();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Missing Payment Method' }));

    component.classifyHandoverPaymentMethod = 'cash';
    component.submitClassification();
    expect(outSalesServiceSpy.setFulfillment).toHaveBeenCalled();

    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ error: { detail: 'Handover err' } })));
    // Cover closeAllCalendarOverlays with visible overlays (including throwing hideOverlay)
    component.classifyCalendar = { overlayVisible: true, hideOverlay: () => { throw new Error('err'); } } as any;
    component.calendars = [{ overlayVisible: true, hideOverlay: jasmine.createSpy('hideOverlay') }] as any;
    component.openClassifyModal({ ...saleAwaiting, paymentMethod: 'bkash', district: 'Dhaka' } as any);
    component.openClassifyModal({ ...saleAwaiting, paymentMethod: 'bkash', district: 'Unknown' } as any);
    component.classifyCalendar = undefined;
    component.calendars = undefined as any;

    component.openClassifyModal(saleReview, 'handover');
    component.submitClassification();

    // Delivered
    component.openClassifyModal(saleReview, 'delivered');
    component.classifyDeliveredPaymentMethod = null;
    component.submitClassification();
    component.classifyDeliveredPaymentMethod = 'cod';
    component.classifyDeliveredAt = 'bad-date' as any;
    component.submitClassification();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Invalid Date' }));

    outSalesServiceSpy.setFulfillment.and.returnValue(of({} as any));
    component.classifyDeliveredAt = new Date();
    component.submitClassification();
    expect(outSalesServiceSpy.setFulfillment).toHaveBeenCalled();

    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ error: { detail: 'Deliv err' } })));
    component.openClassifyModal(saleReview, 'delivered');
    component.submitClassification();

    // Awaiting
    outSalesServiceSpy.setFulfillment.and.returnValue(of({} as any));
    component.openClassifyModal(saleReview, 'awaiting');
    component.onClassifyDistrictChange({ value: 'Dhaka' });
    component.onClassifyDistrictChange('Unknown');
    component.classifyPaymentMethod = '';
    component.submitClassification();
    component.classifyPaymentMethod = 'cod';
    component.classifyCustomer = { name: '', phone: '', district: null, subdistrict: null, address_line: '' };
    component.submitClassification();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Missing Delivery Details' }));

    component.classifyCustomer = { name: 'Bob', phone: '01712345678', district: 'Dhaka', subdistrict: 'Savar', address_line: 'Road 2' };
    component.submitClassification();
    expect(outSalesServiceSpy.updateSale).toHaveBeenCalled();

    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ error: { detail: 'Reclass err' } })));
    component.openClassifyModal(saleReview, 'awaiting');
    component.classifyCustomer = { name: 'Bob', phone: '01712345678', district: 'Dhaka', subdistrict: 'Savar', address_line: 'Road 2' };
    component.submitClassification();

    outSalesServiceSpy.updateSale.and.returnValue(throwError(() => ({ error: { detail: 'Cust err' } })));
    component.submitClassification();

    component.onClassifyDialogHide();
    expect(component.classifyingSale()).toBeNull();
  });

  it('should handle edit modal, item calculations, and saveEditedSale', () => {
    component.editingSale.set(null);
    component.saveEditedSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Invalid sale selected for editing.' }));

    // Open with empty products & empty items (lines 891, 1038)
    component.products.set([]);
    component.openEditModal(saleReview);
    component.products.set([prod1, prod2, prod3, { id: 'p4', name: 'Bowl', price: 100 } as any]);

    // Open handover with cod -> cash
    component.openEditModal({ ...saleHandover, paymentMethod: 'cod' } as any);
    expect(component.editPaymentMethod).toBe('cash');

    // Open delivery with cash -> cod
    component.openEditModal({ ...saleAwaiting, paymentMethod: 'cash' } as any);
    expect(component.editPaymentMethod).toBe('cod');
    expect(component.editDialogVisible()).toBeTrue();
    expect(component.editPaymentMethods.length).toBe(2);

    // Re-select initial_product_id on row 0 (lines 970-976) & test p4 (no discount, line 963)
    component.onProductSelect(component.editItems[0], 'p1');
    expect(component.getItemRegularPrice({ product_id: null, quantity: 1, unit_price: 50, discount: 10, unit_cost: null, is_gift: false })).toBe(60);
    expect(component.getItemDiscount({ product_id: null, quantity: 1, unit_price: 100, discount: 0, regular_price: 80, unit_cost: null, is_gift: false })).toBe(0);

    // Invalid form check
    component.editCustomer.name = '';
    component.saveEditedSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Incomplete Form' }));
    component.editCustomer.name = 'Alice';

    // Invalid soldAt check
    component.editSoldAt = 'bad-date' as any;
    component.saveEditedSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Invalid Date' }));
    component.editSoldAt = new Date();

    component.addItem();
    component.onProductSelect(component.editItems[1], 'p4');
    component.onProductSelect(component.editItems[1], 'p2');
    expect(component.editItems[1].unit_price).toBe(80);
    component.onProductSelect(component.editItems[1], 'p3');
    expect(component.editItems[1].unit_price).toBe(250);
    component.editItems[1].is_gift = true;
    component.onGiftToggle(component.editItems[1]);
    expect(component.editItems[1].unit_price).toBe(0);
    component.editItems[1].is_gift = false;
    component.onGiftToggle(component.editItems[1]);
    expect(component.editItems[1].unit_price).toBe(300);
    component.onProductSelect(component.editItems[1], 'missing');

    // Modify items to exercise all diff branches in saveEditedSale (lines 1168, 1177, 1179-1180)
    component.editItems[0].is_gift = true; // existing !initial_is_gift -> is_gift=true
    component.editItems[0].unit_cost = 90;
    component.editItems[1].product_id = 'p2'; // new product with is_gift=true
    component.editItems[1].is_gift = true;
    component.editItems[1].unit_cost = 40;
    component.addItem();
    component.editItems[2] = { product_id: 'p3', initial_product_id: 'p3', initial_is_gift: true, is_gift: false, quantity: 1, unit_price: 250, discount: 0, unit_cost: null };

    component.onDistrictChange({ value: 'Dhaka' });
    component.onDistrictChange('Unknown');
    expect(component.regularTotal).toBeGreaterThan(0);
    expect(component.subtotal).toBeGreaterThan(0);
    expect(component.totalDiscount).toBeGreaterThanOrEqual(0);
    expect(component.editGiftItemCount).toBeGreaterThan(0);
    expect(component.grandTotal).toBeGreaterThan(0);

    component.saveEditedSale();
    expect(outSalesServiceSpy.updateSale).toHaveBeenCalled();

    component.removeItem(2);
    component.removeItem(1);
    component.removeItem(0);

    outSalesServiceSpy.updateSale.and.returnValue(throwError(() => ({ error: { detail: ['Update err'] } })));
    component.onProductSelect(component.editItems[0], 'p1');
    component.saveEditedSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Update Failed' }));
  });

  it('should voidSale, handle action menu, and thermal invoice actions', async () => {
    component.confirmVoidSale(null as any);
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    component.confirmVoidSale(saleAwaiting);
    expect(outSalesServiceSpy.voidSale).toHaveBeenCalledWith('s1');

    outSalesServiceSpy.voidSale.and.returnValue(throwError(() => ({ error: { detail: 'Void err' } })));
    component.confirmVoidSale(saleAwaiting);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Void Failed' }));

    const ev = { stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
    component.openSaleActionMenu(ev, saleAwaiting);
    expect(component.activeActionSale()?.id).toBe('s1');
    const spyAction = jasmine.createSpy('action');
    component.executeSaleAction(spyAction);
    expect(spyAction).toHaveBeenCalledWith(saleAwaiting);

    component.openThermalInvoice({
      ...saleAwaiting,
      items: [
        ...saleAwaiting.items,
        { product_id: 'unknown', name: 'Custom Item', quantity: 1, unit_price: 50 },
        { product_id: 'unknown2', name: 'PROD-1234abcd', quantity: 1, unit_price: 50 }
      ]
    } as any);
    expect(component.thermalPreviewModalVisible()).toBeTrue();

    const printViaBluetooth = jasmine.createSpy('printViaBluetooth').and.returnValue(Promise.resolve({ success: false, message: 'BT err' }));
    const downloadReceipt = jasmine.createSpy('downloadReceipt').and.returnValue(Promise.resolve());
    component.thermalInvoice = { printViaBluetooth, downloadReceipt } as any;
    spyOn(window, 'alert');

    await component.onPrintUsbThermalInvoice();
    expect(window.alert).toHaveBeenCalledWith('BT err');

    await component.onDownloadThermalInvoice();
    expect(downloadReceipt).toHaveBeenCalled();

    component.isPrintingThermal.set(true);
    await component.onPrintBluetoothThermalInvoice();
    component.isPrintingThermal.set(false);

    component.isDownloadingThermal.set(true);
    await component.onDownloadThermalInvoice();
    component.isDownloadingThermal.set(false);

    component.closeThermalPreview();
    expect(component.thermalPreviewModalVisible()).toBeFalse();
  });

  it('should cover all remaining edge, sparse-field, and error fallback branches', () => {
    // 1. Null responses in loadSales & loadProducts, plus items with no product id
    outSalesServiceSpy.getAllSales.and.returnValue(of(null as any));
    productServiceSpy.getAllProducts.and.returnValue(of(null as any));
    component.loadSales();
    (component as any).loadProducts();
    expect(component.sales()).toEqual([]);

    outSalesServiceSpy.getAllSales.and.returnValue(of([
      { id: 's-no-pid', items: [{ product: {}, quantity: 1 }] } as any
    ]));
    component.loadSales();

    // 2. Status helpers with empty rawStatus & status
    const emptyStatusSale: any = { id: '', orderNumber: '', rawStatus: '', status: '', items: [] };
    expect(component.getStatusInfo(emptyStatusSale).label).toBe('Confirmed');
    expect(component.isAwaitingDelivery(emptyStatusSale)).toBeFalse();
    expect(component.isCompletedSale(emptyStatusSale)).toBeFalse();
    expect(component.isCancelledSale(emptyStatusSale)).toBeFalse();
    expect(component.needsReview(emptyStatusSale)).toBeFalse();
    expect(component.isDeliveryInProgress(emptyStatusSale)).toBeFalse();

    // applyFilter with empty orderNumber/id/status
    component.sales.set([emptyStatusSale]);
    component.searchQuery.set('nomatch');
    component.onSearchChange();
    expect(component.filteredSales()).toEqual([]);
    component.searchQuery.set('');

    // 3. submitMarkDelivered single (with selectedSales filter fn@502, !sale.id, no orderNumber, errors)
    component.targetDeliverySales.set([emptyStatusSale]);
    component.submitMarkDelivered(); // !sale.id early return

    component.selectedSales = [saleAwaiting, { ...saleAwaiting, id: 's-other' }];
    component.targetDeliverySales.set([{ ...saleAwaiting, orderNumber: '' }]);
    outSalesServiceSpy.setFulfillment.and.returnValue(of({} as any));
    component.submitMarkDelivered();
    expect(component.selectedSales.length).toBe(1);

    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ message: 'msg err' })));
    component.targetDeliverySales.set([saleAwaiting]);
    component.submitMarkDelivered();
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({})));
    component.submitMarkDelivered();

    // Bulk markDelivered without deliveredDate & non-awaiting sale & error fallbacks
    component.targetDeliverySales.set([
      { ...saleAwaiting, orderNumber: '' },
      { ...saleHandover, id: 's2-bulk', rawStatus: 'handed_over', status: 'Completed' }
    ]);
    component.markDeliveredAt = null;
    orderServiceSpy.adminCompleteOrder.and.returnValue(throwError(() => ({ message: 'bulk msg' })));
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({})));
    component.submitMarkDelivered();

    // 4. cancelSale error fallbacks
    component.openCancelModal(saleAwaiting);
    orderServiceSpy.adminCancelOrder.and.returnValue(throwError(() => ({ message: 'cancel msg' })));
    component.submitCancelSale();
    orderServiceSpy.adminCancelOrder.and.returnValue(throwError(() => ({})));
    component.submitCancelSale();

    // 5. safeParseDate invalid Date & invalid string
    expect((component as any).safeParseDate(new Date('invalid'))).toBeNull();
    expect((component as any).safeParseDate('not-a-date')).toBeNull();

    // 6. Classify & quickClassifyHandover error fallbacks & null guards
    component.openClassifyModal({ ...saleAwaiting, fulfillment: 'instant' } as any);
    expect(component.classifyChoice).toBe('handover');
    component.openClassifyModal({ ...saleAwaiting, fulfillment: 'delivery' } as any);
    expect(component.classifyChoice).toBe('delivered');

    component.classifyingSale.set(saleAwaiting);
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ message: 'cls msg' })));
    component.submitClassification();
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({})));
    component.submitClassification();

    component.quickClassifyHandover(null as any);
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ message: 'qh msg' })));
    component.quickClassifyHandover(saleAwaiting);
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({})));
    component.quickClassifyHandover(saleAwaiting);

    // 7. onDistrictChange unknown district
    component.onDistrictChange('UnknownDistrict');
    expect(component.subDistricts).toEqual([]);

    // 8. Product pricing, gift toggle, sparse edit modal & saveEditedSale lines 1179-1182
    expect(component.getProductCatalogDiscount(null)).toBe(0);
    expect(component.getProductCatalogDiscount({ id: 'pz', name: 'Z', price: 0 } as any)).toBe(0);
    component.products.set([{ id: 'pz', name: 'Z', price: 0 } as any]);
    const rowZ: any = { product_id: 'pz', quantity: 1, unit_price: 50, regular_price: 0, discount: 0, unit_cost: null, is_gift: false };
    component.onProductSelect(rowZ, 'pz');
    component.onGiftToggle({ product_id: 'pz', quantity: 1, unit_price: 0, regular_price: 0, discount: 0, unit_cost: null, is_gift: false });

    component.editItems = [];
    expect(component.isFormValid()).toBeFalse();
    component.editItems = [{ product_id: 'pz', quantity: 0, unit_price: 10, discount: 0, unit_cost: null, is_gift: false }];
    expect(component.isFormValid()).toBeFalse();
    expect(component.getItemRegularPrice({ product_id: null, quantity: 1, unit_price: 0, discount: 0, unit_cost: null, is_gift: false })).toBe(0);
    expect(component.regularTotal).toBe(0);
    expect(component.subtotal).toBe(0);
    expect(component.totalDiscount).toBe(0);
    expect(component.editGiftItemCount).toBe(0);

    // Open edit modal with sparse items covering 1005-1025 & 1145-1149
    const sparseEditSale: any = {
      id: 's-edit-sp',
      rawStatus: 'awaiting_delivery',
      status: 'Pending',
      items: [
        { product: { id: 'pz', price: 50 }, price_at_purchase: 60, is_gift: true, quantity: 0 },
        { product_id: 'p-non', product: { price: 0 }, unit_price: undefined, unit_cost: 20, is_gift: false, quantity: 1 },
        { product_id: 'p-un', is_gift: false, quantity: 1 }
      ]
    };
    component.openEditModal(sparseEditSale);
    // Test awaiting delivery validation failure in saveEditedSale (L1112)
    component.editCustomer = { name: '', phone: '', district: '', subdistrict: '', address_line: '' };
    component.editItems = [{ product_id: 'pz', quantity: 1, unit_price: 10, discount: 0, unit_cost: null, is_gift: false }];
    component.saveEditedSale();

    // Test lines 1179-1182 (gift->non-gift and unit_price changed) & customer sparse fields
    component.openEditModal({
      ...saleHandover,
      items: [
        { product_id: 'p1', is_gift: true, unit_price: 0, unit_cost: 10, quantity: 1 },
        { product_id: 'p2', is_gift: false, unit_price: 100, unit_cost: 10, quantity: 1 }
      ]
    } as any);
    component.editItems[0].is_gift = false;
    component.editItems[0].unit_price = 80;
    component.editItems[1].unit_price = 120;
    component.editCustomer = { name: '', phone: '01700000000', district: '', subdistrict: '', address_line: '' };
    component.editNote = '   ';
    component.editSource = '   ';
    outSalesServiceSpy.updateSale.and.returnValue(of({} as any));
    component.saveEditedSale();
    expect(outSalesServiceSpy.updateSale).toHaveBeenCalled();

    outSalesServiceSpy.updateSale.and.returnValue(throwError(() => ({ message: 'upd msg' })));
    component.saveEditedSale();
    outSalesServiceSpy.updateSale.and.returnValue(throwError(() => ({})));
    component.saveEditedSale();
    outSalesServiceSpy.updateSale.and.returnValue(throwError(() => ({ error: { detail: { code: 'ERR' } } })));
    component.saveEditedSale();

    // 9. confirmVoidSale with no orderNumber & error fallbacks
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    outSalesServiceSpy.voidSale.and.returnValue(throwError(() => ({})));
    component.confirmVoidSale({ ...saleAwaiting, orderNumber: '' });
    outSalesServiceSpy.voidSale.and.returnValue(throwError(() => ({ error: { detail: { code: 'VOID' } } })));
    component.confirmVoidSale(saleAwaiting);

    // 10. openThermalInvoice with undefined items & zero-price item
    component.openThermalInvoice({ ...saleAwaiting, items: undefined } as any);
    component.openThermalInvoice({
      ...saleAwaiting,
      items: [{ product: { price: 0 }, unit_price: undefined, regular_price: undefined, quantity: 1 }]
    } as any);

    // 11. Cover remaining branch lines: 239, 350, 507, 600, 725, 756, 868, 875, 916, 957, 972, 974, 976, 982, 1005, 1010, 1014, 1060, 1072, 1080, 1112, 1145, 1199, 1204, 1205
    (component as any).ensureProductsForSales([{ id: 's-noitems', items: undefined }]);
    component.sales.set([{ id: 's-nostatus', rawStatus: '', status: '' } as any]);
    component.setFilter('awaiting');

    component.targetDeliverySales.set([saleAwaiting]);
    component.markDeliveredAt = null;
    orderServiceSpy.adminCompleteOrder.and.returnValue(throwError(() => ({})));
    component.submitMarkDelivered();
    orderServiceSpy.adminCompleteOrder.and.returnValue(throwError(() => ({ message: 'del msg' })));
    component.submitMarkDelivered();

    expect((component as any).safeParseDate('not-a-date')).toBeNull();
    expect((component as any).safeParseDate('2025-01-01')).toBeInstanceOf(Date);

    component.classifyingSale.set(null);
    component.submitClassification();
    component.classifyingSale.set(saleAwaiting);
    component.classifyChoice = 'handover';
    component.classifyHandoverPaymentMethod = 'cash';
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({})));
    component.submitClassification();
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ message: 'cls msg' })));
    component.submitClassification();

    component.classifyChoice = 'awaiting';
    component.classifyCustomer = { name: 'N', phone: '017', district: 'Dhaka', subdistrict: '', address_line: 'Addr' };
    outSalesServiceSpy.updateSale.and.returnValue(throwError(() => ({})));
    component.submitClassification();
    outSalesServiceSpy.updateSale.and.returnValue(throwError(() => ({ message: 'upd cls msg' })));
    component.submitClassification();

    outSalesServiceSpy.updateSale.and.returnValue(of({} as any));
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({})));
    component.submitClassification();
    outSalesServiceSpy.setFulfillment.and.returnValue(throwError(() => ({ message: 'recls msg' })));
    component.submitClassification();

    component.openEditModal({ ...saleHandover, district: 'NonExistentDistrict' } as any);
    expect(component.getProductCatalogDiscount({ id: 'pd', name: 'D', price: 100, discount_value: 10, discount_type: undefined } as any)).toBe(10);

    component.products.set([{ id: 'pz', name: 'Z', price: 0 } as any]);
    component.onProductSelect({ product_id: 'pz', initial_product_id: 'pz', initial_unit_price: undefined, regular_price: 0, quantity: 1, unit_price: null, discount: 0, unit_cost: null, is_gift: true }, 'pz');
    component.onProductSelect({ product_id: 'pz', quantity: 1, unit_price: null, regular_price: 0, discount: 0, unit_cost: null, is_gift: true }, 'pz');

    component.openEditModal({
      ...saleHandover,
      items: [
        { product: undefined, product_id: undefined, regular_price: 0, price_at_purchase: 0, unit_price: 0, quantity: 1 },
        { product: { id: 'pz', price: undefined }, regular_price: 0, price_at_purchase: 0, unit_price: 0, quantity: 1 },
        { product_id: 'p1', regular_price: 250, unit_price: 200, quantity: 1 }
      ]
    } as any);

    expect(component.getItemDiscount({ product_id: 'pz', quantity: 1, unit_price: null, regular_price: 10, discount: 0, unit_cost: null, is_gift: false })).toBe(10);
    component.editItems = [
      { product_id: 'pz', quantity: 0, unit_price: null, regular_price: 0, discount: 0, unit_cost: null, is_gift: true },
      { product_id: 'pz', quantity: 0, unit_price: null, regular_price: 0, discount: 0, unit_cost: null, is_gift: false }
    ];
    expect(component.subtotal).toBe(0);
    expect(component.editGiftItemCount).toBe(0);

    // saveEditedSale validation branches (1112)
    component.editingSale.set({ ...saleAwaiting, rawStatus: 'cod_processing', items: [{ product: undefined, product_id: undefined }] } as any);
    component.editItems = [{ product_id: 'pz', quantity: 1, unit_price: 10, discount: 0, unit_cost: null, is_gift: false }];
    component.editCustomer = { name: undefined as any, phone: '017', district: '', subdistrict: '', address_line: 'Addr' };
    component.saveEditedSale();
    component.editCustomer = { name: '', phone: '017', district: '', subdistrict: '', address_line: 'Addr' };
    component.saveEditedSale();
    component.editCustomer = { name: 'A', phone: undefined as any, district: '', subdistrict: '', address_line: 'Addr' };
    component.saveEditedSale();
    component.editCustomer = { name: 'A', phone: '', district: '', subdistrict: '', address_line: '' };
    component.saveEditedSale();
    component.editCustomer = { name: 'A', phone: '017', district: '', subdistrict: '', address_line: undefined as any };
    component.saveEditedSale();
    component.editCustomer = { name: 'A', phone: '017', district: '', subdistrict: '', address_line: '' };
    component.saveEditedSale();
    component.editCustomer = { name: 'A', phone: '017', district: '', subdistrict: '', address_line: 'Addr' };
    component.editItems = [];
    component.saveEditedSale();
    component.editCustomer = { name: 'A', phone: '017', district: '', subdistrict: '', address_line: '   ' };
    component.saveEditedSale();
    component.editingSale.set({ ...saleHandover, rawStatus: 'handed_over' } as any);
    component.editItems = [];
    component.saveEditedSale();

    // saveEditedSale payload branches (1145, 1199, 1204, 1205)
    component.editingSale.set({ ...saleHandover, items: [{ product: { id: 'p1' } }, { product: { id: '' }, product_id: 'p2' }, { product: null, product_id: 'p3' }, { product: undefined, product_id: undefined }] } as any);
    component.editItems = [{ product_id: 'pz', quantity: 1, unit_price: 10, discount: 0, unit_cost: null, is_gift: false }];
    component.editCustomer = { name: 'A', phone: '', district: '', subdistrict: '', address_line: '' };
    component.editNote = 'Some note';
    component.editSource = 'Facebook';
    outSalesServiceSpy.updateSale.and.returnValue(of({} as any));
    component.saveEditedSale();
  });
});
