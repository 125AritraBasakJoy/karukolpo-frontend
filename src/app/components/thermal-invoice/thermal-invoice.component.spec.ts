import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID, SimpleChange } from '@angular/core';
import { ThermalInvoiceComponent } from './thermal-invoice.component';
import { BluetoothPrinterService } from '../../core/services/bluetooth-printer/bluetooth-printer.service';

describe('ThermalInvoiceComponent', () => {
  let mockBluetoothPrinter: { print: jasmine.Spy };

  beforeEach(() => {
    mockBluetoothPrinter = {
      print: jasmine.createSpy('print').and.resolveTo({ success: true })
    };
  });

  describe('Browser platform', () => {
    let component: ThermalInvoiceComponent;
    let fixture: ComponentFixture<ThermalInvoiceComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ThermalInvoiceComponent],
        providers: [
          { provide: BluetoothPrinterService, useValue: mockBluetoothPrinter },
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      fixture = TestBed.createComponent(ThermalInvoiceComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should create and call renderBarcode on ngAfterViewInit & ngOnChanges', fakeAsync(() => {
      expect(component).toBeTruthy();
      const spy = spyOn<any>(component, 'renderBarcode').and.callThrough();
      component.ngAfterViewInit();
      expect(spy).toHaveBeenCalled();

      component.ngOnChanges({ order: new SimpleChange(null, {}, false) });
      tick(50);
      expect(spy).toHaveBeenCalledTimes(2);
    }));

    describe('display getters', () => {
      it('should resolve orderNumberDisplay across all fallbacks and formattedDateTime', () => {
        component.order = { orderNumber: 'ON-1', created_at: '2026-05-10T10:00:00Z' };
        expect(component.orderNumberDisplay).toBe('ON-1');
        expect(component.formattedDateTime).toContain('2026');

        component.order = { order_number: 'ON-2' };
        expect(component.orderNumberDisplay).toBe('ON-2');

        component.order = null;
        component.orderNumber = 'ON-3';
        expect(component.orderNumberDisplay).toBe('ON-3');

        component.orderNumber = '';
        component.order = { id: '1234567890' };
        expect(component.orderNumberDisplay).toBe('ORD-567890');

        component.order = null;
        component.orderId = 'abcdef123456';
        expect(component.orderNumberDisplay).toBe('ORD-123456');

        component.orderId = '';
        expect(component.orderNumberDisplay).toMatch(/^REC-\d{8}-\d{4}$/);
      });

      it('should resolve paymentMethodDisplay, isCod, and amountDueDisplay', () => {
        component.order = { paymentMethod: 'bKash' };
        expect(component.paymentMethodDisplay).toBe('bKash');
        expect(component.isCod).toBeFalse();
        expect(component.amountDueDisplay).toBe(0);

        component.order = { payment_method: 'Nagad' };
        expect(component.paymentMethodDisplay).toBe('Nagad');

        component.order = { paymentMethod: 'Bank Transfer' };
        expect(component.paymentMethodDisplay).toBe('Bank Transfer');

        component.order = { paymentMethod: 'COD', status: 'pending', totalAmount: 950 };
        expect(component.paymentMethodDisplay).toBe('Cash on Delivery');
        expect(component.isCod).toBeTrue();
        expect(component.amountDueDisplay).toBe(950);

        component.order = { paymentMethod: 'cod', status: 'delivered', totalAmount: 950 };
        expect(component.amountDueDisplay).toBe(0);

        component.order = { paymentMethod: 'cod', amount_due: 250 };
        expect(component.amountDueDisplay).toBe(250);

        component.order = null;
        component.paymentMethod = '';
        expect(component.paymentMethodDisplay).toBe('Cash');
      });

      it('should resolve customerNameDisplay, customerPhoneDisplay, and customerAddressDisplay', () => {
        component.order = { fullName: 'A', phoneNumber: '017', fullAddress: 'Addr', subDistrict: 'Sub', district: 'Dist' };
        expect(component.customerNameDisplay).toBe('A');
        expect(component.customerPhoneDisplay).toBe('017');
        expect(component.customerAddressDisplay).toBe('Addr, Sub, Dist');

        component.order = { customer: { name: 'B', phone: '018', address_line: 'L1', subdistrict: 'S1', district: 'D1' } };
        expect(component.customerNameDisplay).toBe('B');
        expect(component.customerPhoneDisplay).toBe('018');
        expect(component.customerAddressDisplay).toBe('L1, S1, D1');

        component.order = { address: { full_name: 'C', phone: '019', address_line: 'L2', subdistrict: 'S2', district: 'D2' } };
        expect(component.customerNameDisplay).toBe('C');
        expect(component.customerPhoneDisplay).toBe('019');
        expect(component.customerAddressDisplay).toBe('L2, S2, D2');

        component.order = null;
        component.customer = { fullName: 'D', phoneNumber: '016', fullAddress: 'L3' };
        expect(component.customerNameDisplay).toBe('D');
        expect(component.customerPhoneDisplay).toBe('016');
        expect(component.customerAddressDisplay).toBe('L3');
      });

      it('should clean product names and parse items with gifts, discounts, and fallbacks', () => {
        component.order = null;
        component.orderedItems = [];
        expect(component.parsedItems).toEqual([]);

        component.order = {
          items: [
            { name: null, quantity: 1, unit_price: 100 },
            { name: 'PROD-abc123', quantity: 1, price_at_purchase: 200 },
            { name: '12345678-1234-1234-1234-1234567890ab', quantity: 1, price: 300 },
            { product: { name: 'Saree (PROD-99)', effective_price: 800, price: 1000 }, quantity: 2 },
            { name: 'Gift Scarf', is_gift: true, quantity: 1 },
            { name: 'Discounted', regular_price: 500, unit_price: 400, discount: 100, quantity: 1 },
            { product: { price: 150 }, quantity: 1 },
            { name: 'Zero', quantity: 1 }
          ],
          discountAmount: 0,
          deliveryCharge: 60,
          total_amount: 2500
        };

        const items = component.parsedItems;
        expect(items[0].name).toBe('Product');
        expect(items[1].name).toBe('Product');
        expect(items[2].name).toBe('Product');
        expect(items[3].name).toBe('Saree');
        expect(items[3].discount).toBe(200);
        expect(items[4].is_gift).toBeTrue();
        expect(items[4].lineTotal).toBe(0);
        expect(component.subtotalDisplay).toBe(100 + 200 + 300 + 1600 + 0 + 400 + 150 + 0);
        expect(component.totalDiscountDisplay).toBe(500); // 200*2 + 100*1
        expect(component.deliveryChargeDisplay).toBe(60);
        expect(component.grandTotalDisplay).toBe(2500);
      });

      it('should resolve totalDiscountDisplay, deliveryChargeDisplay, and grandTotalDisplay fallbacks', () => {
        component.order = { discountAmount: 120, delivery_charge: 80, totalAmount: 900 };
        expect(component.totalDiscountDisplay).toBe(120);
        expect(component.deliveryChargeDisplay).toBe(80);
        expect(component.grandTotalDisplay).toBe(900);

        component.order = null;
        component.discount = 50;
        component.deliveryCharge = 40;
        component.total = 500;
        expect(component.totalDiscountDisplay).toBe(50);
        expect(component.deliveryChargeDisplay).toBe(40);
        expect(component.grandTotalDisplay).toBe(500);

        component.total = 0;
        component.orderedItems = [{ name: 'A', unit_price: 200, quantity: 1 }];
        expect(component.grandTotalDisplay).toBe(240);
      });
    });

    describe('downloadReceipt and canvas helpers', () => {
      it('should generate 58mm thermal PDF and emit downloadCompleted', async () => {
        const clickSpy = spyOn(HTMLAnchorElement.prototype, 'click');
        const createUrlSpy = spyOn(window.URL, 'createObjectURL').and.returnValue('blob:thermal');
        const revokeSpy = spyOn(window.URL, 'revokeObjectURL');
        const downloadSpy = spyOn(component.downloadCompleted, 'emit');
        spyOn(window, 'setTimeout').and.callFake(((fn: any) => {
          fn();
          return 0;
        }) as any);

        component.order = {
          orderNumber: 'ORD-T1',
          paymentMethod: 'cod',
          fullName: 'রহিম',
          phoneNumber: '01711111111',
          fullAddress: 'House 10, Road 5, Very Long Address That Should Wrap Over Multiple Lines In Thermal Canvas',
          deliveryCharge: 60,
          discountAmount: 50,
          note: 'Deliver before 5pm',
          items: [
            { name: 'Handloom Saree', unit_price: 1000, regular_price: 1200, discount: 200, quantity: 1 },
            { name: 'Free Gift', is_gift: true, quantity: 1 }
          ]
        };

        await component.downloadReceipt();

        expect(createUrlSpy).toHaveBeenCalled();
        expect(clickSpy).toHaveBeenCalled();
        expect(revokeSpy).toHaveBeenCalledWith('blob:thermal');
        expect(downloadSpy).toHaveBeenCalledTimes(1);
      });

      it('should handle short address, no customer, no note, barcode draw error, and fallback to pdf.save on blob error', async () => {
        spyOn(HTMLAnchorElement.prototype, 'click');
        spyOn(window.URL, 'createObjectURL').and.returnValue('blob:short');
        spyOn(console, 'warn');

        const origDrawImage = CanvasRenderingContext2D.prototype.drawImage;
        spyOn(CanvasRenderingContext2D.prototype, 'drawImage').and.callFake(function (this: any, ...args: any[]) {
          if (args.length === 3) {
            throw new Error('Barcode draw error');
          }
          return (origDrawImage as any).apply(this, args);
        });

        component.order = {
          orderNumber: 'ORD-SHORT',
          paymentMethod: 'cash',
          created_at: '2026-01-01T00:00:00Z',
          fullAddress: 'Dhaka',
          items: [
            { name: 'Item', unit_price: 100, quantity: 1 },
            { name: 'NegDisc', unit_price: -20, discount: 20, quantity: 0 }
          ]
        };

        await component.downloadReceipt();

        // Test savePdf fallback to pdf.save on blob error
        const mockPdf = {
          output: jasmine.createSpy('output').and.throwError('No blob'),
          save: jasmine.createSpy('save')
        };
        (component as any).savePdf(mockPdf, 'Receipt-ORD-SHORT.pdf');

        // Test renderBarcode error catch, cleanProductName empty after strip, isCod fallback, receiptDate fallback, and drawCanvasRow default arg
        const badSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        spyOn(badSvg, 'setAttribute').and.throwError('Barcode render error');
        component.barcodeSvgRef = { nativeElement: badSvg } as any;
        (component as any).renderBarcode();
        expect(console.warn).toHaveBeenCalledWith('Could not generate barcode for thermal invoice:', jasmine.any(Error));
        expect((component as any).cleanProductName('(PROD-123)')).toBe('Product');
        component.order = { paymentMethod: '' };
        component.orderDate = '';
        component.paymentMethod = '';
        expect(component.isCod).toBeFalse();
        expect(component.formattedDateOnly).toBeTruthy();

        const c = document.createElement('canvas');
        const ctx = c.getContext('2d')!;
        expect((component as any).drawCanvasRow(ctx, 0, 100, 'L', 'R', 10)).toBe(31);

        expect(console.warn).toHaveBeenCalled();
        expect(mockPdf.save).toHaveBeenCalledWith('Receipt-ORD-SHORT.pdf');
      });

      it('should catch errors in downloadReceipt', async () => {
        spyOn<any>(component, 'generateThermalCanvas').and.rejectWith(new Error('Canvas error'));
        spyOn(console, 'error');

        await component.downloadReceipt();
        expect(console.error).toHaveBeenCalled();
      });

      it('should cover loadImageElement resolve and reject branches', async () => {
        const origImage = window.Image;
        let lastImg: any;
        (window as any).Image = function () {
          const img: any = {
            crossOrigin: '',
            complete: false,
            naturalWidth: 0,
            onload: null as (() => void) | null,
            onerror: null as (() => void) | null,
            set src(_v: string) {
              lastImg = img;
            }
          };
          return img;
        };

        const p1 = (component as any).loadImageElement('a.png');
        lastImg.onload();
        await expectAsync(p1).toBeResolved();

        const p2 = (component as any).loadImageElement('bad.png');
        lastImg.onerror();
        await expectAsync(p2).toBeRejectedWithError('Failed to load image for canvas');

        // Already complete image
        (window as any).Image = class {
          crossOrigin = '';
          complete = true;
          naturalWidth = 100;
          src = '';
        };
        const p3 = (component as any).loadImageElement('cached.png');
        await expectAsync(p3).toBeResolved();

        (window as any).Image = origImage;
      });
    });

    describe('printReceipt', () => {
      it('should print via iframe on desktop and handle height measurement & trigger errors', async () => {
        const printSpy = spyOn(component.printCompleted, 'emit');
        spyOn(window, 'setTimeout').and.callFake(((fn: any) => {
          fn();
          return 0;
        }) as any);
        await component.printReceipt();
        expect(printSpy).toHaveBeenCalledTimes(1);

        // Height measurement error fallback
        const origEl = component.receiptElementRef.nativeElement;
        component.receiptElementRef = {
          nativeElement: {
            innerHTML: '<div>receipt</div>',
            get scrollHeight() {
              throw new Error('no layout');
            }
          }
        } as any;
        spyOn(console, 'error');
        await component.printReceipt();
        expect(console.error).toHaveBeenCalledWith('Height measurement failed, using fallback', jasmine.any(Error));

        // Outer catch in printReceipt
        spyOn<any>(component, 'triggerIframePrint').and.throwError('iframe fail');
        await component.printReceipt();
        expect(console.error).toHaveBeenCalledWith('Failed to trigger machine print:', jasmine.any(Error));

        // offsetHeight fallback when scrollHeight is 0
        component.receiptElementRef = {
          nativeElement: { innerHTML: '<div>receipt</div>', scrollHeight: 0, offsetHeight: 50 }
        } as any;
        await component.printReceipt();

        // triggerIframePrint when iframe.contentWindow is null
        ((component as any).triggerIframePrint as jasmine.Spy).and.callThrough();
        const origCreateEl = document.createElement.bind(document);
        spyOn(document, 'createElement').and.callFake(((tag: string) => {
          const el = origCreateEl(tag);
          if (tag === 'iframe') {
            Object.defineProperty(el, 'contentWindow', { value: null });
          }
          return el;
        }) as any);
        (component as any).triggerIframePrint('<html></html>');

        component.receiptElementRef = { nativeElement: origEl } as any;
      });

      it('should print via popup window on mobile user agent, or fallback to iframe if blocked', async () => {
        const origUA = navigator.userAgent;
        Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 (iPhone)', configurable: true });
        spyOn(window, 'setTimeout').and.callFake(((fn: any) => {
          fn();
          return 0;
        }) as any);

        const mockWin = {
          document: { open: jasmine.createSpy('open'), write: jasmine.createSpy('write'), close: jasmine.createSpy('close') }
        };
        const openSpy = spyOn(window, 'open').and.returnValue(mockWin as any);
        await component.printReceipt();
        expect(mockWin.document.write).toHaveBeenCalled();

        openSpy.and.returnValue(null);
        await component.printReceipt();

        Object.defineProperty(navigator, 'userAgent', { value: origUA, configurable: true });
      });
    });

    describe('Bluetooth & ESC/POS printing', () => {
      it('should printViaBluetooth and printViaUsb and emit printCompleted on success', async () => {
        const emitSpy = spyOn(component.printCompleted, 'emit');
        component.order = {
          orderNumber: 'ORD-BLE',
          fullName: 'করিম',
          phoneNumber: '01700000000',
          fullAddress: 'ঢাকা',
          deliveryCharge: 50,
          discountAmount: 20,
          note: 'নোট',
          items: [
            { name: 'বাংলা পণ্য', unit_price: 500, quantity: 1 },
            { name: 'Very Long English Product Name Exceeding 32 Characters', unit_price: 300, quantity: 2 },
            { name: 'Gift', is_gift: true, quantity: 1 }
          ]
        };

        const res = await component.printViaUsb();
        expect(res.success).toBeTrue();
        expect(mockBluetoothPrinter.print).toHaveBeenCalledWith(jasmine.any(Uint8Array));
        expect(emitSpy).toHaveBeenCalledTimes(1);

        mockBluetoothPrinter.print.and.resolveTo({ success: false, message: 'Cancelled' });
        const res2 = await component.printViaBluetooth();
        expect(res2.success).toBeFalse();
        expect(emitSpy).toHaveBeenCalledTimes(1);
      });

      it('should build ESC/POS receipt with ASCII customer, COD amount due, Bengali addLine, and bitmap wrapping', () => {
        component.order = {
          orderNumber: 'অর্ডার-১',
          paymentMethod: 'COD',
          totalAmount: 500,
          fullName: 'John',
          phoneNumber: '018',
          fullAddress: 'Dhaka',
          note: 'Call first',
          items: [{ name: 'Craft', unit_price: 100, quantity: 1 }]
        };
        const bytes = component.buildEscPosReceipt();
        expect(bytes).toBeInstanceOf(Uint8Array);
        expect(bytes.length).toBeGreaterThan(50);

        // Bitmap wrapping helpers
        const wrappedText = (component as any).renderTextToEscPosBitmap(
          'This is a very long text string that will definitely wrap onto multiple lines in 384px width',
          false
        );
        expect(wrappedText.length).toBeGreaterThan(0);

        const wrappedRow = (component as any).renderRowToEscPosBitmap(
          'Long Left Label:',
          'This is a very long right value that wraps across multiple lines',
          true
        );
        expect(wrappedRow.length).toBeGreaterThan(0);

        // Edge cases: hasBengali(null), empty text bitmap, empty right wrapped row, null 2d context, and no-customer/no-note ESC/POS
        expect((component as any).hasBengali(null)).toBeFalse();
        expect((component as any).renderTextToEscPosBitmap('').length).toBeGreaterThan(0);
        expect((component as any).renderRowToEscPosBitmap('L'.repeat(60), '').length).toBeGreaterThan(0);

        const origGetCtx = HTMLCanvasElement.prototype.getContext;
        spyOn(HTMLCanvasElement.prototype, 'getContext').and.returnValue(null);
        expect((component as any).renderTextToEscPosBitmap('test')).toEqual([]);
        expect((component as any).renderRowToEscPosBitmap('L', 'R')).toEqual([]);
        expect((component as any).canvasToEscPosBytes(document.createElement('canvas'))).toEqual([]);
        (HTMLCanvasElement.prototype.getContext as jasmine.Spy).and.callFake(origGetCtx);

        component.order = { items: [] };
        component.customer = {};
        component.note = '';
        spyOnProperty(component, 'parsedItems', 'get').and.returnValue([
          { name: '', quantity: 1, unitPrice: 10, lineTotal: 10, is_gift: false }
        ]);
        const orderNoSpy = spyOnProperty(component, 'orderNumberDisplay', 'get').and.returnValue('');
        const emptyBytes = component.buildEscPosReceipt();
        expect(emptyBytes.length).toBeGreaterThan(0);

        // Cover barcode catch block in buildEscPosReceipt
        orderNoSpy.and.returnValue('ORD-ERR');
        spyOn(Array, 'from').and.throwError('Barcode encode err');
        const errBarcodeBytes = component.buildEscPosReceipt();
        expect(errBarcodeBytes.length).toBeGreaterThan(0);
      });
    });
  });

  describe('Server platform', () => {
    let component: ThermalInvoiceComponent;
    let fixture: ComponentFixture<ThermalInvoiceComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [ThermalInvoiceComponent],
        providers: [
          { provide: BluetoothPrinterService, useValue: mockBluetoothPrinter },
          { provide: PLATFORM_ID, useValue: 'server' }
        ]
      }).compileComponents();

      fixture = TestBed.createComponent(ThermalInvoiceComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should safely no-op browser-only methods on server platform', async () => {
      component.ngOnChanges({});
      await component.downloadReceipt();
      await component.printReceipt();
      const bleRes = await component.printViaBluetooth();
      expect(bleRes.success).toBeFalse();
      expect((component as any).renderTextToEscPosBitmap('abc')).toEqual([]);
      expect((component as any).renderRowToEscPosBitmap('L', 'R')).toEqual([]);
    });
  });
});
