import { ComponentFixture, TestBed } from '@angular/core/testing';
import jsPDF from 'jspdf';
import { InvoiceComponent } from './invoice.component';

describe('InvoiceComponent', () => {
  let component: InvoiceComponent;
  let fixture: ComponentFixture<InvoiceComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [InvoiceComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(InvoiceComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('date, invoiceNumber, and formatting getters', () => {
    it('should use createdAt when valid and fallback to today when missing or invalid', () => {
      component.createdAt = '2026-05-10T10:30:00Z';
      expect(component.orderDate.getFullYear()).toBe(2026);

      component.createdAt = 'not-a-valid-date';
      expect(component.orderDate).toBe(component.today);

      component.createdAt = undefined;
      expect(component.orderDate).toBe(component.today);
    });

    it('should build invoiceNumber from placedOrderNumber, placedOrderId, or 0', () => {
      component.createdAt = '2026-05-10T10:30:00Z';
      component.placedOrderNumber = 'ORD-987654';
      expect(component.invoiceNumber).toBe('INV-2026-87654');

      component.placedOrderNumber = '';
      component.placedOrderId = 'abcdef12345';
      expect(component.invoiceNumber).toBe('INV-2026-12345');

      component.placedOrderId = '';
      expect(component.invoiceNumber).toBe('INV-2026-0');
    });

    it('should format date and time in Asia/Dhaka timezone', () => {
      component.createdAt = '2026-05-10T10:30:00Z';
      expect(component.formattedDate).toContain('2026');
      expect(component.formattedTime).toBeTruthy();
    });
  });

  describe('paymentMethodDisplay and paymentStatusInfo', () => {
    it('should format paymentMethodDisplay for bkash, cod, custom, and empty', () => {
      component.orderPaymentMethod = 'bKash';
      expect(component.paymentMethodDisplay).toBe('bKash');

      component.orderPaymentMethod = 'COD';
      expect(component.paymentMethodDisplay).toBe('Cash on Delivery');

      component.orderPaymentMethod = 'Cash on Delivery';
      expect(component.paymentMethodDisplay).toBe('Cash on Delivery');

      component.orderPaymentMethod = 'Nagad';
      expect(component.paymentMethodDisplay).toBe('Nagad');

      component.orderPaymentMethod = '';
      expect(component.paymentMethodDisplay).toBe('Cash on Delivery');
    });

    it('should map all explicit paymentStatus values and fallback based on method', () => {
      const cases: Array<[string, string, string]> = [
        ['paid', 'Paid', 'paid'],
        ['partially_paid', 'Partially Paid', 'partially_paid'],
        ['awaiting_verification', 'Awaiting Verification', 'awaiting_verification'],
        ['refund_due', 'Refund Pending', 'refund_due'],
        ['refunded', 'Refunded', 'refunded'],
        ['void', 'Cancelled', 'void'],
        ['unpaid', 'Unpaid', 'unpaid'],
        ['something_else', 'Unpaid', 'unpaid']
      ];

      for (const [status, expectedLabel, expectedRaw] of cases) {
        component.paymentStatus = status;
        expect(component.paymentStatusInfo.label).toBe(expectedLabel);
        expect(component.paymentStatusInfo.rawStatus).toBe(expectedRaw);
        expect(component.paymentStatusDisplay).toBe(expectedLabel);
      }

      component.paymentStatus = undefined;
      component.orderPaymentMethod = 'bKash';
      expect(component.paymentStatusInfo.rawStatus).toBe('paid');

      component.orderPaymentMethod = 'cod';
      expect(component.paymentStatusInfo.rawStatus).toBe('unpaid');
    });
  });

  describe('combos, totals, and continueShopping', () => {
    it('should resolve combo badge from combos list, item.combo_name, or fallback', () => {
      expect(component.getComboBadge(null)).toBeNull();
      expect(component.getComboBadge({ name: 'A' })).toBeNull();

      component.combos = [{ id: 'c1', name: 'Eid Pack' }];
      expect(component.getComboBadge({ order_combo_id: 'c1' })).toBe('Part of Eid Pack');
      expect(component.getComboBadge({ order_combo_id: 'c2', combo_name: 'Gift Pack' })).toBe('Part of Gift Pack');
      expect(component.getComboBadge({ order_combo_id: 'c3' })).toBe('Combo Item');
      component.combos = null as any;
      expect(component.getComboBadge({ order_combo_id: 'c3' })).toBe('Combo Item');
    });

    it('should calculate subtotal, discount, and grandTotal', () => {
      component.orderedItems = [];
      expect(component.subtotal).toBe(0);

      component.orderedItems = [
        { price_at_purchase: 500, quantity: 2 },
        { price: 300, quantity: 1 },
        { product: { effective_price: 200, price: 250 }, quantity: 1 },
        { product: { price: 100 }, quantity: 1 },
        { quantity: 0 }
      ];
      expect(component.subtotal).toBe(1600);

      component.orderDeliveryCharge = 100;
      component.orderDiscount = 150;
      expect(component.discount).toBe(150);

      component.orderDiscount = 0;
      component.orderTotal = 1500;
      expect(component.discount).toBe(200);
      expect(component.grandTotal).toBe(1500);

      component.orderTotal = 1800;
      expect(component.discount).toBe(0);

      component.orderTotal = 0;
      expect(component.grandTotal).toBe(0);
    });

    it('should emit continueShoppingClick on continueShopping()', () => {
      const spy = spyOn(component.continueShoppingClick, 'emit');
      component.continueShopping();
      expect(spy).toHaveBeenCalledTimes(1);
    });
  });

  describe('private helpers (loadImageAsBase64, renderTextAsImage, hasBengali)', () => {
    it('should detect Bengali characters', () => {
      expect((component as any).hasBengali('')).toBeFalse();
      expect((component as any).hasBengali('English Text')).toBeFalse();
      expect((component as any).hasBengali('কারুকল্প')).toBeTrue();
    });

    it('should render text as image with and without maxWidthMm', () => {
      const single = (component as any).renderTextAsImage('Hello', { fontSize: 9, color: '#000' });
      expect(single.data.startsWith('data:image/png')).toBeTrue();

      const empty = (component as any).renderTextAsImage('', { fontSize: 9, color: '#000', maxWidthMm: 20 });
      expect(empty.data.startsWith('data:image/png')).toBeTrue();

      const wrapped = (component as any).renderTextAsImage(
        'This is a very long Bengali and English address line that wraps',
        { fontSize: 9, color: '#000', bold: true, maxWidthMm: 15 }
      );
      expect(wrapped.hMm).toBeGreaterThan(single.hMm);
    });

    it('should resolve and reject loadImageAsBase64 based on Image events', async () => {
      const origImage = window.Image;
      spyOn(CanvasRenderingContext2D.prototype, 'drawImage');
      let lastImg: any;
      (window as any).Image = function () {
        const img: any = {
          crossOrigin: '',
          naturalWidth: 10,
          naturalHeight: 10,
          onload: null as (() => void) | null,
          onerror: null as (() => void) | null,
          set src(_val: string) {
            lastImg = img;
          }
        };
        return img;
      };

      try {
        const p1 = (component as any).loadImageAsBase64('assets/logo.png');
        lastImg.onload();
        const res = await p1;
        expect(res.data.startsWith('data:image/png')).toBeTrue();

        const p2 = (component as any).loadImageAsBase64('assets/bad.png');
        lastImg.onerror();
        await expectAsync(p2).toBeRejectedWithError('Failed to load logo image');
      } finally {
        (window as any).Image = origImage;
      }
    });
  });

  describe('downloadReceipt PDF generation', () => {
    it('should generate and download PDF via blob URL with customData (English + Bengali + wrapping)', async () => {
      const clickSpy = spyOn(HTMLAnchorElement.prototype, 'click');
      const createUrlSpy = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:mock-url');
      const revokeUrlSpy = spyOn(window.URL, 'revokeObjectURL');
      spyOn(window, 'setTimeout').and.callFake(((fn: any) => {
        fn();
        return 0;
      }) as any);

      await component.downloadReceipt({
        id: 'ord-12345',
        orderNumber: 'ORD-2026-0001',
        method: 'bKash',
        payment_status: 'awaiting_verification',
        amount_due: -50,
        deliveryCharge: 120,
        total: 123456789012345,
        discount: 100,
        combo_savings: 50,
        created_at: '2026-05-10T10:00:00Z',
        combos: [{ id: 'c1', name: 'Festive Combo' }],
        snapshot: {
          fullName: 'আরিফ আহমেদ',
          phoneNumber: '01700000000',
          email: 'arif@example.com',
          fullAddress: 'পাঠরাইল, টাঙ্গাইল',
          subDistrict: 'Delduar',
          district: 'Tangail',
          postalCode: '1912'
        },
        items: [
          { name: 'জামদানি শাড়ি', quantity: 1, price_at_purchase: 2500, order_combo_id: 'c1' },
          { product: { code: 'JMD-02' }, quantity: 2, price: 500, order_combo_id: 'c2', combo_name: 'Gift' },
          { product: { id: '12345678-abcd' }, quantity: 1, product_price: 100 },
          { quantity: 1 }
        ]
      });

      expect(createUrlSpy).toHaveBeenCalled();
      expect(clickSpy).toHaveBeenCalled();
      expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-url');
    });

    it('should handle empty customData defaults, multi-line status, and fallback to pdf.save on blob error', async () => {
      spyOn(HTMLAnchorElement.prototype, 'click');
      spyOn(window.URL, 'createObjectURL').and.returnValue('blob:mock-1');
      spyOn(jsPDF.API as any, 'addImage').and.throwError('Bad image');
      const origSplit = (jsPDF.API as any).splitTextToSize;
      spyOn(jsPDF.API as any, 'splitTextToSize').and.callFake(function (this: any, text: any, size: any) {
        if (text === 'Paid') return ['Paid', 'Online'];
        return origSplit.call(this, text, size);
      });
      spyOn(console, 'warn');

      await component.downloadReceipt({});

      // Test camelCase customData fields + null combos/orderedItems edge cases
      component.orderedItems = null as any;
      component.combos = null as any;
      await component.downloadReceipt({
        items: [{ name: 'Item Zero', order_combo_id: 'c1', quantity: 0 }],
        comboSavings: 25,
        paymentStatus: 'paid',
        createdAt: '2026-05-10T10:00:00Z',
        combos: null
      });

      component.orderedItems = [
        { product: { name: 'Cotton Saree', effective_price: 1200 }, quantity: 1 }
      ];
      component.orderFormSnapshot = {
        fullName: 'SuperLongUnbrokenCustomerNameWithoutSpaces1234567890',
        fullAddress: 'House 12, Road 3'
      };
      component.orderPaymentMethod = 'bKash';
      component.paymentStatus = 'paid';
      component.orderTotal = 1200;
      component.placedOrderNumber = 'ORD-PAID-1';

      await component.downloadReceipt();

      // Test orderedItems = null when no customData is passed
      component.orderedItems = null as any;
      await component.downloadReceipt();

      // Test combos = null with order_combo_id when no customData is passed
      component.orderedItems = [{ name: 'Combo Item', order_combo_id: 'c1', quantity: 1 }];
      component.combos = null as any;
      await component.downloadReceipt();

      // Test renderTextAsImage with empty text and no maxWidthMm
      const emptyImg = (component as any).renderTextAsImage('', { fontSize: 10, color: '#000' });
      expect(emptyImg).toBeTruthy();

      // Test savePdf fallback to pdf.save when blob output throws
      const mockPdf = {
        output: jasmine.createSpy('output').and.throwError('Blob unsupported'),
        save: jasmine.createSpy('save')
      };
      (component as any).savePdf(mockPdf, 'Invoice-INV-TEST.pdf');

      expect(console.warn).toHaveBeenCalled();
      expect(mockPdf.save).toHaveBeenCalledWith('Invoice-INV-TEST.pdf');
    });

    it('should handle refund_due status and undefined amountDue', async () => {
      spyOn(HTMLAnchorElement.prototype, 'click');
      spyOn(window.URL, 'createObjectURL').and.returnValue('blob:mock-2');

      component.paymentStatus = 'refund_due';
      component.amountDue = undefined as any;
      component.orderTotal = 500;
      component.orderedItems = [{ name: 'Item', price: 500, quantity: 1 }];
      component.orderFormSnapshot = {};

      await component.downloadReceipt();

      expect(component.paymentStatusInfo.rawStatus).toBe('refund_due');
    });
  });
});
