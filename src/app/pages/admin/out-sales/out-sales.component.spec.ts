import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { OutSalesComponent } from './out-sales.component';
import { OutSalesService, ProductService } from '../../../core/services';
import { Product } from '../../../models/product.model';

describe('OutSalesComponent', () => {
  let component: OutSalesComponent;
  let fixture: ComponentFixture<OutSalesComponent>;
  let outSalesServiceSpy: jasmine.SpyObj<OutSalesService>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;

  const p1: Product = { id: 'p1', name: 'Clay Pot', code: 'CP1', price: 200, effective_price: 150, cost: 80 } as any;
  const p2: Product = { id: 'p2', name: 'Lamp', price: 100, discount_type: 'PERCENT', discount_value: 20, cost: 40 } as any;
  const p3: Product = { id: 'p3', name: 'Vase', price: 300, discount_type: 'FIXED', discount_value: 50 } as any;
  const p4: Product = { id: 'p4', name: 'Bowl', price: 120 } as any;

  beforeEach(async () => {
    outSalesServiceSpy = jasmine.createSpyObj('OutSalesService', ['createSale']);
    productServiceSpy = jasmine.createSpyObj('ProductService', ['getAllProducts', 'getImageUrl']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    productServiceSpy.getAllProducts.and.returnValue(of([p1, p2, p3, p4]));
    productServiceSpy.getImageUrl.and.callFake((u: any) => u || '');
    outSalesServiceSpy.createSale.and.returnValue(of({ id: 's1', orderNumber: 'OUT-1' } as any));

    await TestBed.configureTestingModule({
      imports: [OutSalesComponent],
      providers: [
        provideNoopAnimations(),
        { provide: OutSalesService, useValue: outSalesServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(OutSalesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    component.ngOnDestroy();
  });

  it('should load products on init, handle scroll listener, and handle product load error', () => {
    expect(component.products().length).toBe(4);
    expect(component.currentDate instanceof Date).toBeTrue();

    // Trigger scroll listener with document target & calendars
    const hideOverlay = jasmine.createSpy('hideOverlay');
    component.calendars = [{ overlayVisible: true, hideOverlay }, { overlayVisible: false, hideOverlay }] as any;
    const contentDiv = document.createElement('div');
    contentDiv.classList.add('content-body');
    (component as any).scrollListener({ target: contentDiv } as any);
    (component as any).scrollListener({ target: document.documentElement } as any);
    document.dispatchEvent(new Event('scroll'));
    expect(hideOverlay).toHaveBeenCalledTimes(3);

    productServiceSpy.getAllProducts.and.returnValue(throwError(() => new Error('err')));
    component.ngOnInit();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load products.' }));
  });

  it('should handle fulfillment selection and source auto-detection', () => {
    component.source = '';
    component.onSourceChange();

    component.source = 'Book Fair Stall';
    component.onSourceChange();
    expect(component.fulfillment).toBe('handover');
    expect(component.paymentMethod).toBe('cash');
    expect(component.paymentMethods.length).toBe(2);

    // Already has fulfillment -> no change
    component.source = 'Facebook';
    component.onSourceChange();
    expect(component.fulfillment).toBe('handover');

    component.fulfillment = null;
    component.source = 'Facebook Page';
    component.onSourceChange();
    expect(component.fulfillment as any).toBe('delivery');
    expect(component.paymentMethod).toBe('cod');
    expect(component.paymentMethods[0].value).toBe('cod');

    component.fulfillment = null;
    component.source = 'Other Event';
    component.onSourceChange();
    expect(component.fulfillment).toBeNull();
  });

  it('should find products by id/name, handle district changes, and manage item rows', () => {
    expect(component.findProduct('p1')?.id).toBe('p1');
    expect(component.findProduct(null, 'lamp')?.id).toBe('p2');
    expect(component.findProduct('missing')).toBeUndefined();

    component.products.set([]);
    expect(component.findProduct('p1')).toBeUndefined();
    component.products.set([p1, p2, p3, p4]);

    component.onDistrictChange({ value: 'Dhaka' });
    expect(component.subDistricts.length).toBeGreaterThan(0);
    component.onDistrictChange('Unknown');
    expect(component.subDistricts).toEqual([]);

    component.addItem();
    expect(component.items.length).toBe(2);
    component.removeItem(1);
    expect(component.items.length).toBe(1);
    component.removeItem(0);
    expect(component.items.length).toBe(1);
  });

  it('should compute discounts, effective prices, gift toggle, and totals', () => {
    expect(component.getProductCatalogDiscount(null)).toBe(0);
    expect(component.getProductCatalogDiscount(p1)).toBe(50);
    expect(component.getProductCatalogDiscount(p2)).toBe(20);
    expect(component.getProductCatalogDiscount(p3)).toBe(50);
    expect(component.getProductCatalogDiscount(p4)).toBe(0);
    expect(component.getProductCatalogDiscount({ id: 'p0', name: 'Free', discount_value: 5 } as any)).toBe(0);
    expect(component.getProductEffectivePrice({ id: 'p0', name: 'Free' } as any)).toBe(0);
    expect(component.getProductEffectivePrice(p1)).toBe(150);
    expect(component.getProductEffectivePrice(p4)).toBe(120);
    expect(component.getProductEffectivePrice(null)).toBe(0);

    const row = component.items[0];
    expect(component.getItemRegularPrice(row)).toBe(0);
    expect(component.getItemDiscount(row)).toBe(0);
    expect(component.getItemEffectivePrice(row)).toBe(0);
    row.quantity = 0;
    expect(component.regularTotal).toBe(0);
    expect(component.subtotal).toBe(0);
    expect(component.totalDiscount).toBe(0);
    expect(component.giftItemCount).toBe(0);
    row.quantity = 1;

    // Select p4 (no discount, no cost) and gift=true before select
    row.is_gift = true;
    component.onProductSelect(row, 'p4');
    expect(row.unit_price).toBe(0);
    expect(row.unit_cost).toBeNull();
    row.is_gift = false;
    component.onProductSelect(row, 'p4');
    expect(row.unit_price).toBe(120);

    // getItemRegularPrice via product_id when regular_price is null (found & not found)
    row.regular_price = null;
    row.product_id = 'p1';
    expect(component.getItemRegularPrice(row)).toBe(200);
    row.product_id = 'missing';
    row.unit_price = null;
    row.discount = 0;
    expect(component.getItemRegularPrice(row)).toBe(0);
    component.onGiftToggle(row);
    expect(row.unit_price).toBeNull();
    row.product_id = null;

    component.onProductSelect(row, 'p1');
    expect(row.unit_price as any).toBe(150);
    expect(row.discount).toBe(50);
    expect(component.getItemDiscount(row)).toBe(50);
    expect(component.getItemEffectivePrice(row)).toBe(150);
    expect(component.regularTotal).toBe(200);
    expect(component.subtotal).toBe(150);
    expect(component.totalDiscount).toBe(50);
    expect(component.grandTotal).toBe(150);

    row.is_gift = true;
    component.onGiftToggle(row);
    expect(row.unit_price as any).toBe(0);
    expect(component.giftItemCount).toBe(1);
    expect(component.getItemEffectivePrice(row)).toBe(0);

    row.is_gift = false;
    component.onGiftToggle(row);
    expect(row.unit_price as any).toBe(200);

    component.onProductSelect(row, 'non-existent');
    expect(row.unit_price).toBeNull();
  });

  it('should validate form and saveSale (handover, delivery, gift, and error formatting)', () => {
    expect(component.isFormValid()).toBeFalse();
    component.saveSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Missing fulfillment' }));

    component.selectFulfillment('handover');
    component.items = [];
    expect(component.isFormValid()).toBeFalse();
    component.saveSale();
    component.items = [{ product_id: null, quantity: 1, unit_price: null, discount: 0, unit_cost: null, is_gift: false }];
    component.saveSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Incomplete' }));

    component.items[0].product_id = 'p1';
    component.items[0].quantity = 0;
    expect(component.isFormValid()).toBeFalse();
    component.items[0].quantity = 1;

    // Save with unknown product_id, null unit_cost, partial customer info, and minimal createdSale response
    component.items[0].product_id = 'unknown-id';
    component.items[0].unit_price = 100;
    component.items[0].unit_cost = null;
    component.customer = { name: 'Bob', phone: '', district: '', subdistrict: '', address_line: '' };
    outSalesServiceSpy.createSale.and.returnValue(of({ order_number: 'ORD-9' } as any));
    component.saveSale();
    outSalesServiceSpy.createSale.and.returnValue(of({ orderNumber: 'ORD-10' } as any));
    component.saveSale();
    outSalesServiceSpy.createSale.and.returnValue(of({} as any));
    component.saveSale();
    component.customer = { name: '', phone: '', district: '', subdistrict: '', address_line: '' };
    outSalesServiceSpy.createSale.and.returnValue(of({ id: 's1', orderNumber: 'OUT-1' } as any));

    component.onProductSelect(component.items[0], 'p1');
    expect(component.isFormValid()).toBeTrue();

    // Handover save with gift item and no customer info
    component.items[0].is_gift = true;
    component.items[0].unit_price = 0;
    component.soldAt = null as any;
    component.saveSale();
    expect(outSalesServiceSpy.createSale).toHaveBeenCalled();

    component.items[0].is_gift = false;
    component.onProductSelect(component.items[0], 'p1');
    component.soldAt = new Date();
    component.selectFulfillment('delivery');
    expect(component.isFormValid()).toBeFalse();
    component.saveSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Missing delivery info' }));

    component.customer = { name: 'Alice', phone: '01712345678', district: 'Dhaka', subdistrict: 'Savar', address_line: 'Road 1' };
    component.note = 'Deliver fast';
    component.source = 'Facebook';
    expect(component.isFormValid()).toBeTrue();
    component.saveSale();
    expect(outSalesServiceSpy.createSale).toHaveBeenCalled();
    expect(component.askPrintModalVisible()).toBeTrue();

    // Error detail variations
    outSalesServiceSpy.createSale.and.returnValue(throwError(() => null));
    component.saveSale();

    outSalesServiceSpy.createSale.and.returnValue(throwError(() => ({ error: { detail: ['Err1', { loc: ['body', 'items'], msg: 'Invalid' }, { loc: 'x', msg: 'NoLoc' }, { message: 'ObjMsg' }, { foo: 1 }] } })));
    component.saveSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: jasmine.stringMatching(/items: Invalid/) }));

    outSalesServiceSpy.createSale.and.returnValue(throwError(() => ({ error: 'String err' })));
    component.saveSale();

    outSalesServiceSpy.createSale.and.returnValue(throwError(() => ({ error: {}, message: 'Top message' })));
    component.saveSale();

    outSalesServiceSpy.createSale.and.returnValue(throwError(() => ({})));
    component.saveSale();
  });

  it('should handle thermal invoice prompt and print/download actions', async () => {
    component.confirmPrintPrompt();
    expect(component.thermalPreviewModalVisible()).toBeTrue();

    component.declinePrintPrompt();
    expect(component.askPrintModalVisible()).toBeFalse();

    const downloadReceipt = jasmine.createSpy('downloadReceipt').and.returnValue(Promise.resolve());
    const printReceipt = jasmine.createSpy('printReceipt');
    const printViaBluetooth = jasmine.createSpy('printViaBluetooth').and.returnValue(Promise.resolve({ success: true }));
    component.thermalInvoice = { downloadReceipt, printReceipt, printViaBluetooth } as any;

    await component.onDownloadThermalInvoice();
    expect(downloadReceipt).toHaveBeenCalled();

    component.isDownloadingThermal.set(true);
    await component.onDownloadThermalInvoice();
    component.isDownloadingThermal.set(false);

    component.onPrintThermalInvoice();
    expect(printReceipt).toHaveBeenCalled();

    await component.onPrintUsbThermalInvoice();
    expect(printViaBluetooth).toHaveBeenCalled();

    printViaBluetooth.and.returnValue(Promise.resolve({ success: false, message: 'Printer error' }));
    spyOn(window, 'alert');
    await component.onPrintBluetoothThermalInvoice();
    expect(window.alert).toHaveBeenCalledWith('Printer error');

    printViaBluetooth.and.returnValue(Promise.resolve({ success: false, message: 'User cancelled' }));
    await component.onPrintBluetoothThermalInvoice();

    component.isPrintingThermal.set(true);
    await component.onPrintBluetoothThermalInvoice();
    component.isPrintingThermal.set(false);

    component.onCloseThermalPreview();
    expect(component.thermalPreviewModalVisible()).toBeFalse();
  });

  it('should cover remaining edge branches in out-sales', () => {
    const zeroPriceRow: any = { product_id: null, quantity: 1, unit_price: null, is_gift: false };
    component.products.set([{ id: 'p-zero', name: 'Zero', price: 0, stock_quantity: 5 } as any]);
    component.onProductSelect(zeroPriceRow, 'p-zero');
    expect(zeroPriceRow.regular_price).toBe(0);

    component.items = [{ product_id: 'p-zero', quantity: 0, unit_price: 0, discount: 0, unit_cost: null, is_gift: true }];
    expect(component.giftItemCount).toBe(0);

    component.fulfillment = 'handover';
    component.items = [{ product_id: 'p-zero', quantity: 0, unit_price: 100, discount: 0, unit_cost: null, is_gift: false }];
    component.saveSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Incomplete' }));

    let unitPriceReads = 0;
    const dynamicItem: any = { product_id: 'p-zero', quantity: 1, is_gift: false };
    Object.defineProperty(dynamicItem, 'unit_price', {
      configurable: true,
      get: () => (++unitPriceReads <= 2 ? 100 : undefined)
    });
    component.items = [
      dynamicItem,
      { product_id: 'p-zero', quantity: 1, unit_price: 0, is_gift: true, unit_cost: 50 },
      { product_id: 'p-zero', quantity: 1, unit_price: 0, is_gift: true, unit_cost: null }
    ];
    component.customer = { name: '', phone: '01700000000', district: '', subdistrict: '', address_line: '' };
    outSalesServiceSpy.createSale.and.returnValue(throwError(() => ({ error: { detail: 'String detail error' } })));
    component.saveSale();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'String detail error' }));
  });
});

describe('OutSalesComponent (Server Platform)', () => {
  it('should skip browser listeners and saveSale on server platform', async () => {
    const outSalesSpy = jasmine.createSpyObj('OutSalesService', ['createSale']);
    await TestBed.configureTestingModule({
      imports: [OutSalesComponent],
      providers: [
        provideNoopAnimations(),
        { provide: OutSalesService, useValue: outSalesSpy },
        { provide: ProductService, useValue: { getAllProducts: () => of([]) } },
        { provide: MessageService, useValue: { add: jasmine.createSpy('add') } },
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(OutSalesComponent);
    fixture.detectChanges();
    fixture.componentInstance.saveSale();
    expect(outSalesSpy.createSale).not.toHaveBeenCalled();
  });
});
