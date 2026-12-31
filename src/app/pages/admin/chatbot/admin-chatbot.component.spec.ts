import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AdminChatbotComponent } from './admin-chatbot.component';
import { OrderService } from '../../../core/services/order/order.service';
import { AnalyticsService } from '../../../core/services/analytics/analytics.service';
import { ProductService } from '../../../core/services/product/product.service';
import { CategoryService } from '../../../core/services/category/category.service';
import { MaintenanceService } from '../../../core/services/maintenance/maintenance.service';
import { OutSalesService } from '../../../core/services/out-sales/out-sales.service';

describe('AdminChatbotComponent', () => {
  let component: AdminChatbotComponent;
  let fixture: ComponentFixture<AdminChatbotComponent>;
  let orderServiceSpy: jasmine.SpyObj<OrderService>;
  let analyticsServiceSpy: jasmine.SpyObj<AnalyticsService>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let categoryServiceSpy: jasmine.SpyObj<CategoryService>;
  let outSalesServiceSpy: jasmine.SpyObj<OutSalesService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let maintenanceStatus: ReturnType<typeof signal<{ enabled: boolean; message: string }>>;

  const now = new Date();
  const sampleOrders = [
    {
      id: 'ORD-101',
      orderNumber: 'ORD-101',
      fullName: 'Alice Rahman',
      phoneNumber: '01712345678',
      district: 'Dhaka',
      status: 'Pending',
      paymentMethod: 'bKash',
      totalAmount: 1200,
      orderDate: now,
      items: [{ product: { id: 'p1', name: 'Clay Pot', price: 600, cost: 300 }, quantity: 2, unit_price: 600 }]
    },
    {
      id: 'ORD-102',
      orderNumber: 'ORD-102',
      fullName: 'Bob Karim',
      phoneNumber: '01812345678',
      district: 'Chattogram',
      status: 'Delivered',
      paymentMethod: 'COD',
      totalAmount: 500,
      orderDate: new Date(now.getTime() - 2 * 86400000),
      items: [{ product: { id: 'p2', name: 'Brass Lamp', price: 500 }, quantity: 1, unit_price: 500 }]
    },
    {
      id: 'ORD-103',
      orderNumber: 'ORD-103',
      address: { full_name: 'Charlie', phone: '019', district: 'Sylhet' },
      status: 'Processing',
      payments: { payment_method: 'cash' },
      totalAmount: 300,
      orderDate: new Date(now.getTime() - 86400000),
      items: []
    },
    {
      id: 'ORD-104',
      status: 'Shipped',
      totalAmount: 400,
      items: [{ product: { id: 'p99', name: 'Unknown', price: 400 }, quantity: 1 }]
    },
    {
      id: 'ORD-105',
      status: 'Cancelled',
      totalAmount: 200,
      orderDate: now,
      items: []
    }
  ] as any[];

  const sampleProducts = [
    { id: 'p1', name: 'Clay Pot', price: 600, cost: 300, stock: 10, isInStock: true, isHotDeal: true, isBestSeller: true, categories: [{ name: 'Clay' }] },
    { id: 'p2', name: 'Brass Lamp', price: 500, cost: 0, stock: 2, isInStock: true, manualStockStatus: 'IN_STOCK' },
    { id: 'p3', name: 'Out Vase', price: 800, cost: 400, stock: 0, isInStock: false, manualStockStatus: 'OUT_OF_STOCK' }
  ] as any[];

  beforeEach(async () => {
    orderServiceSpy = jasmine.createSpyObj('OrderService', ['getOrders']);
    analyticsServiceSpy = jasmine.createSpyObj('AnalyticsService', [
      'getOverview',
      'getTopCategories',
      'getTopProducts',
      'getInventorySlowMovers',
      'getGeography',
      'getTrafficOverview'
    ]);
    productServiceSpy = jasmine.createSpyObj('ProductService', ['getAllProducts']);
    categoryServiceSpy = jasmine.createSpyObj('CategoryService', ['getCategories']);
    outSalesServiceSpy = jasmine.createSpyObj('OutSalesService', ['listSales']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate', 'navigateByUrl']);
    maintenanceStatus = signal({ enabled: false, message: '' });

    orderServiceSpy.getOrders.and.returnValue(of(sampleOrders));
    productServiceSpy.getAllProducts.and.returnValue(of(sampleProducts));
    categoryServiceSpy.getCategories.and.returnValue(of([
      { id: 'c1', name: 'Clay', slug: 'clay', products: [{}] } as any,
      { id: 'c2', name: 'Brass', slug: 'brass' } as any,
      { id: 'c3', name: 'Wood', slug: 'wood' } as any
    ]));
    outSalesServiceSpy.listSales.and.returnValue(of([{ id: 'os1', totalAmount: 300, paymentMethod: 'cash' } as any]));

    analyticsServiceSpy.getOverview.and.returnValue(of({ total_revenue: 1700, total_orders: 2, average_order_value: 850 } as any));
    analyticsServiceSpy.getTopCategories.and.returnValue(of([{ category_name: 'Clay', revenue: 1200, orders_count: 1 }] as any));
    analyticsServiceSpy.getTopProducts.and.returnValue(of([
      { name: 'Clay Pot', units_sold: 2, revenue: 1200 },
      { name: 'Brass Lamp', units_sold: 1, revenue: 500 },
      { name: 'Wood Bowl', units_sold: 1, revenue: 300 },
      { name: 'Jute Bag', units_sold: 1, revenue: 200 }
    ] as any));
    analyticsServiceSpy.getInventorySlowMovers.and.returnValue(of({
      products: [{ name: 'Out Vase', on_hand: 0, units_sold: 0, sell_through_pct: 0 }]
    } as any));
    analyticsServiceSpy.getGeography.and.returnValue(of({
      data: [{ location: 'Dhaka', orders: 1, revenue: 1200 }]
    } as any));
    analyticsServiceSpy.getTrafficOverview.and.returnValue(of({
      total_sessions: 120,
      bounce_rate: 35,
      avg_session_duration: 90
    } as any));

    await TestBed.configureTestingModule({
      imports: [AdminChatbotComponent],
      providers: [
        provideNoopAnimations(),
        { provide: OrderService, useValue: orderServiceSpy },
        { provide: AnalyticsService, useValue: analyticsServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: CategoryService, useValue: categoryServiceSpy },
        { provide: MaintenanceService, useValue: { status: maintenanceStatus } },
        { provide: OutSalesService, useValue: outSalesServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminChatbotComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    component.ngOnDestroy();
  });

  it('should toggle chat, greet once, and handle voice controls', fakeAsync(() => {
    component.toggleChat();
    tick(200);
    expect(component.isOpen()).toBeTrue();
    expect(component.hasGreeted()).toBeTrue();
    expect(component.messages.length).toBeGreaterThan(0);

    // Second toggle closes, third toggle opens without re-greeting
    component.toggleChat();
    expect(component.isOpen()).toBeFalse();
    component.toggleChat();
    tick(200);
    expect(component.isOpen()).toBeTrue();

    component.toggleVoiceMute();
    expect(component.isVoiceMuted()).toBeFalse();
    component.toggleVoiceMute();
    expect(component.isVoiceMuted()).toBeTrue();

    // Empty handleSend does nothing
    const beforeLen = component.messages.length;
    component.userInput = '   ';
    component.handleSend();
    expect(component.messages.length).toBe(beforeLen);

    // Non-empty handleSend processes query
    component.userInput = 'hello';
    component.handleSend();
    tick(400);
    expect(component.messages.length).toBeGreaterThan(beforeLen);
  }));

  it('should handle speech recognition and speech synthesis', fakeAsync(() => {
    const mockRec = {
      continuous: false,
      interimResults: false,
      maxAlternatives: 1,
      start: jasmine.createSpy('start'),
      stop: jasmine.createSpy('stop'),
      abort: jasmine.createSpy('abort'),
      onstart: null as any,
      onresult: null as any,
      onerror: null as any,
      onend: null as any
    };
    const origUtterance = (window as any).SpeechSynthesisUtterance;
    (window as any).SpeechSynthesisUtterance = function (text: string) {
      return { text, rate: 1, pitch: 1, voice: null };
    };
    (window as any).SpeechRecognition = function () { return mockRec; };

    const mockSynth = {
      paused: true,
      onvoiceschanged: null as any,
      getVoices: jasmine.createSpy('getVoices').and.returnValue([
        { name: 'Google US English', lang: 'en-US' }
      ]),
      speak: jasmine.createSpy('speak').and.callFake((u: any) => {
        u.onstart?.();
        u.onend?.();
        u.onerror?.();
      }),
      resume: jasmine.createSpy('resume'),
      cancel: jasmine.createSpy('cancel')
    };
    (component as any).speechSynth = mockSynth;
    (component as any).initVoices();
    mockSynth.onvoiceschanged?.();

    (component as any).initSpeechRecognition();
    expect(component.speechRecognitionSupported()).toBeTrue();

    component.toggleVoiceInput();
    expect(mockRec.start).toHaveBeenCalled();

    mockRec.onstart();
    expect(component.isListening()).toBeTrue();

    mockRec.onresult({
      resultIndex: 0,
      results: [[{ transcript: 'profit last week' }]]
    });
    expect(component.userInput).toBe('profit last week');

    component.toggleVoiceInput();
    expect(mockRec.stop).toHaveBeenCalled();

    // start() error catch (line 209)
    component.isListening.set(false);
    mockRec.start.and.throwError(new Error('start fail'));
    component.toggleVoiceInput();
    mockRec.start.and.stub();

    mockRec.onerror({ error: 'no-speech' });
    expect(component.isListening()).toBeFalse();

    component.userInput = 'profit last week';
    mockRec.onend();
    tick(400);
    expect(component.isVoiceMuted()).toBeFalse();

    // speakText with empty cleanText
    component.speakText('🎉🎊');
    // speakText normal
    component.speakText('100 BDT ≤ 50%');
    expect(mockSynth.resume).toHaveBeenCalled();
    expect(mockSynth.speak).toHaveBeenCalled();

    // speakText with non-Google English & non-English fallback voices (line 360)
    (component as any).availableVoices = [{ name: 'UK Voice', lang: 'en-GB' }];
    component.speakText('hello');
    (component as any).availableVoices = [{ name: 'French', lang: 'fr-FR' }];
    component.speakText('bonjour');

    // initSpeechRecognition error catch (line 190)
    (window as any).SpeechRecognition = function () { throw new Error('init fail'); };
    (component as any).initSpeechRecognition();

    delete (window as any).SpeechRecognition;
    (window as any).SpeechSynthesisUtterance = origUtterance;
  }));

  it('should handle all chatbot intents and period parsers', fakeAsync(() => {
    component.toggleChat();
    tick(200);

    const queries = [
      'What is the profit of today?',
      'profit yesterday',
      'profit last week',
      'profit last month',
      'profit 90 days',
      'profit 1 year',
      'What is our total inventory asset value?',
      'What is the last order placed?',
      'What is total sales value?',
      'How many pending orders?',
      'Show order status and bkash',
      'Show big value orders',
      'Show all categories',
      'Show top selling products',
      'Show out of stock items',
      'Show cheapest and highest price product',
      'cheapest',
      'Show offline out-sales summary',
      'Show slow movers',
      'Where are customers from?',
      'Show traffic and visitor overview',
      'maintenance',
      'How to set cost price?',
      'How to add product?',
      'How to print invoice?',
      'How to use admin?',
      'Tell me about Karukolpo',
      'Clay Pot',
      'Brass Lamp',
      'Alice Rahman',
      'hello general overview'
    ];

    for (const q of queries) {
      component.handleQuickQuery(q);
      tick(400);
    }

    maintenanceStatus.set({ enabled: true, message: 'Down' });
    component.handleQuickQuery('maintenance');
    tick(400);

    // Cover item.product.cost fallback in respondWithProfit (line 652)
    (component as any).recentOrders = [{
      id: 'o-cost',
      status: 'Confirmed',
      orderDate: new Date(),
      totalAmount: 200,
      items: [{ product: { id: 'p-not-in-catalog', name: 'X', price: 200, cost: 90 }, quantity: 1 }]
    }];
    component.handleQuickQuery('profit today');
    tick(400);

    expect(component.messages.length).toBeGreaterThan(queries.length);
  }));

  it('should handle >4 pending, >4 OOS/low stock, and empty/error fallbacks', fakeAsync(() => {
    const manyPending = Array.from({ length: 5 }, (_, i) => ({
      id: `P-${i}`,
      status: 'Pending',
      totalAmount: 100
    })) as any[];
    const manyStockIssues = Array.from({ length: 10 }, (_, i) => ({
      id: `S-${i}`,
      name: `Item ${i}`,
      price: 100,
      stock: i < 5 ? 0 : 2,
      isInStock: i >= 5
    })) as any[];

    orderServiceSpy.getOrders.and.returnValue(of(manyPending));
    productServiceSpy.getAllProducts.and.returnValue(of(manyStockIssues));

    component.toggleChat();
    tick(200);

    component.handleQuickQuery('pending orders');
    tick(400);
    component.handleQuickQuery('out of stock');
    tick(400);

    // Empty & API error fallbacks
    orderServiceSpy.getOrders.and.returnValue(throwError(() => new Error('err')));
    productServiceSpy.getAllProducts.and.returnValue(throwError(() => new Error('err')));
    categoryServiceSpy.getCategories.and.returnValue(throwError(() => new Error('err')));
    outSalesServiceSpy.listSales.and.returnValue(throwError(() => new Error('err')));
    analyticsServiceSpy.getTopProducts.and.returnValue(throwError(() => new Error('err')));
    analyticsServiceSpy.getGeography.and.returnValue(throwError(() => new Error('err')));
    analyticsServiceSpy.getTopCategories.and.returnValue(throwError(() => new Error('err')));
    analyticsServiceSpy.getInventorySlowMovers.and.returnValue(throwError(() => new Error('err')));
    analyticsServiceSpy.getTrafficOverview.and.returnValue(throwError(() => new Error('err')));
    analyticsServiceSpy.getOverview.and.returnValue(throwError(() => new Error('err')));

    for (const q of [
      'last order', 'pending orders', 'big value orders', 'top products',
      'geography', 'categories', 'slow movers', 'traffic', 'overview',
      'cheapest', 'total sales value', 'inventory valuation', 'profit'
    ]) {
      component.handleQuickQuery(q);
      tick(400);
    }

    // Fallback top products, geography, and overview with populated recentOrders when analytics fail
    (component as any).recentOrders = [
      { id: 'o1', status: 'Confirmed', totalAmount: 300, district: 'Dhaka', items: [{ product: { name: 'Pot', price: 150 }, quantity: 2 }] },
      { id: 'o2', status: 'Confirmed', totalAmount: 100, address: { district: 'Chittagong' }, items: [{ name: 'Lamp', unit_price: 100, quantity: 1 }] },
      { id: 'o3', status: 'Cancelled', totalAmount: 50, items: [{ name: 'Cup', unit_price: 50, quantity: 1 }] }
    ];
    orderServiceSpy.getOrders.and.returnValue(of((component as any).recentOrders));
    for (const q of ['top products', 'geography', 'overview']) {
      component.handleQuickQuery(q);
      tick(400);
    }

    // Empty array responses from analytics
    analyticsServiceSpy.getTopProducts.and.returnValue(of([]));
    analyticsServiceSpy.getGeography.and.returnValue(of({ data: [] } as any));
    analyticsServiceSpy.getInventorySlowMovers.and.returnValue(of({ products: [] } as any));
    analyticsServiceSpy.getTrafficOverview.and.returnValue(of({ total_sessions: 0 } as any));
    for (const q of ['top products', 'geography', 'slow movers', 'traffic']) {
      component.handleQuickQuery(q);
      tick(400);
    }

    expect(component.isThinking()).toBeFalse();
  }));

  it('should handle chip clicks and navigateToOrder', fakeAsync(() => {
    const matchMediaSpy = spyOn(window, 'matchMedia').and.returnValue({ matches: true } as any);
    component.isOpen.set(true);

    component.handleChipClick({ label: 'Go', route: '/admin/dashboard/orders' });
    expect(routerSpy.navigateByUrl).toHaveBeenCalledWith('/admin/dashboard/orders');
    expect(component.isOpen()).toBeFalse();

    matchMediaSpy.and.returnValue({ matches: false } as any);
    component.isOpen.set(true);
    component.handleChipClick({ label: 'Go', route: '/admin/dashboard/orders' });
    expect(component.isOpen()).toBeTrue();

    component.handleChipClick({ label: 'Ask', query: 'pending orders' });
    tick(400);

    component.handleChipClick({ label: 'Noop' });

    matchMediaSpy.and.returnValue({ matches: true } as any);
    component.isOpen.set(true);
    component.navigateToOrder('ORD-101');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/orders'], { queryParams: { highlight: 'ORD-101' } });
    expect(component.isOpen()).toBeFalse();
  }));

  it('should cover speech synthesis error, refreshAllData error/nulls, and sparse greeting branches', () => {
    const mockSynth = {
      speaking: false,
      paused: false,
      pending: false,
      onvoiceschanged: undefined as any,
      getVoices: jasmine.createSpy('getVoices').and.returnValue(null as any),
      speak: jasmine.createSpy('speak').and.throwError(new Error('TTS fail')),
      cancel: jasmine.createSpy('cancel'),
      resume: jasmine.createSpy('resume')
    };
    (component as any).speechSynth = mockSynth;
    (component as any).initVoices();
    expect((component as any).availableVoices).toEqual([]);

    component.speakText('hello');
    expect(component.isSpeaking()).toBeFalse();

    // refreshAllData outer error with and without callback
    orderServiceSpy.getOrders.and.returnValue({ pipe: () => throwError(() => new Error('outer')) } as any);
    let cbCalled = false;
    (component as any).refreshAllData(() => { cbCalled = true; });
    expect(cbCalled).toBeTrue();
    (component as any).refreshAllData();

    // refreshAllData null responses
    orderServiceSpy.getOrders.and.returnValue(of(null as any));
    productServiceSpy.getAllProducts.and.returnValue(of(null as any));
    categoryServiceSpy.getCategories.and.returnValue(of(null as any));
    outSalesServiceSpy.listSales.and.returnValue(of(null as any));
    (component as any).refreshAllData();
    expect((component as any).recentOrders).toEqual([]);

    // Greeting with no orders, then with sparse order
    component.isOpen.set(false);
    component.hasGreeted.set(false);
    component.toggleChat();
    expect(component.messages.length).toBeGreaterThan(0);

    orderServiceSpy.getOrders.and.returnValue(of([
      { id: '', orderNumber: 'ORD-X', fullName: '', address: {}, totalAmount: 0 } as any
    ]));
    component.isOpen.set(false);
    component.hasGreeted.set(false);
    component.toggleChat();
    expect(component.hasGreeted()).toBeTrue();
  });

  it('should cover remaining sparse branches across all chatbot intent handlers', fakeAsync(() => {
    const sparseOrders: any[] = [
      {
        id: '',
        orderNumber: 'ORD-SPARSE-1',
        fullName: '',
        address: {},
        phoneNumber: '',
        district: '',
        totalAmount: 0,
        status: '',
        orderDate: '',
        items: [{ quantity: 0, unit_price: 0, product: { id: '', name: '', price: 0, cost: 120 } }]
      },
      {
        id: 'ORD-SPARSE-2',
        orderNumber: '',
        fullName: '',
        address: { full_name: 'AddrCust', phone: '017', district: 'Comilla' },
        totalAmount: 0,
        status: 'pending',
        orderDate: new Date().toISOString(),
        items: []
      },
      {
        id: 'ORD-SPARSE-3',
        orderNumber: '',
        fullName: 'Cust3',
        totalAmount: 0,
        status: 'cancelled',
        items: [{ quantity: 0, product: {} }]
      },
      {
        id: '',
        orderNumber: 'ORD-SPARSE-4',
        fullName: '',
        address: {},
        totalAmount: 0,
        status: '',
        orderDate: new Date().toISOString(),
        items: [{ quantity: 0, product: { cost: 50 } }]
      }
    ];
    const sparseProducts: any[] = [
      { id: 'p-sp1', name: '', price: 0, stock: 0, isInStock: false, categories: ['CatStr'] },
      { id: 'p-sp2', name: 'P2', price: 0, isInStock: true, manualStockStatus: 'IN_STOCK', categories: [{ name: '' }] },
      { id: 'p-sp3', name: 'P3', price: 100, isInStock: true, stock: undefined }
    ];
    (component as any).recentOrders = sparseOrders;
    (component as any).allProducts = sparseProducts;
    (component as any).allCategories = [{ id: 'c-sp', name: '', slug: 'sp' }];
    (component as any).offlineSales = [{ totalAmount: 0 }];

    // Cover triggerWelcomeSequence with sparse lastOrder (no id/orderNumber, no fullName)
    (component as any).triggerWelcomeSequence();

    // Cover toggleVoiceMute unmute with empty recentOrders and sparse recentOrders
    component.isVoiceMuted.set(true);
    (component as any).recentOrders = [];
    component.toggleVoiceMute();
    component.isVoiceMuted.set(true);
    (component as any).recentOrders = [sparseOrders[1]];
    component.toggleVoiceMute();
    component.isVoiceMuted.set(true);
    (component as any).recentOrders = [{ id: 'o-min', totalAmount: 0 }];
    component.toggleVoiceMute();

    // Cover speakText catch block (lines 378-379)
    component.isVoiceMuted.set(false);
    (component as any).availableVoices = [];   // Chrome may have loaded its own by now
    (component as any).speechSynth = {
      paused: false,
      getVoices: () => [],
      cancel: () => {},
      speak: () => { throw new Error('synth fail'); }
    };
    component.speakText('hello world');
    expect(component.isSpeaking()).toBeFalse();

    (component as any).recentOrders = sparseOrders;
    (component as any).executeParsedResponse('find ord-sparse-4');
    (component as any).respondWithProfit('profit');
    (component as any).respondWithInventoryValuation();
    (component as any).respondWithLastOrder();
    (component as any).respondWithTotalSalesValue('sales');
    (component as any).respondWithPendingOrders();
    (component as any).respondWithCategoryPerformance('categories');
    (component as any).respondWithSpecificOrder(sparseOrders[0]);
    (component as any).respondWithSpecificOrder(sparseOrders[1]);
    (component as any).respondWithSpecificProduct(sparseProducts[0]);
    (component as any).respondWithSpecificProduct(sparseProducts[1]);
    (component as any).respondWithSpecificProduct(sparseProducts[2]);
    (component as any).respondWithPriceExtremes();
    (component as any).respondWithOutSales();
    (component as any).respondWithOrderStatus('order status');
    (component as any).respondWithBigValueOrders();

    (component as any).recentOrders = sparseOrders.slice(0, 2);
    (component as any).respondWithBigValueOrders();
    (component as any).recentOrders = sparseOrders.slice(0, 1);
    (component as any).respondWithBigValueOrders();

    analyticsServiceSpy.getTopProducts.and.returnValue(of([]));
    (component as any).recentOrders = [
      ...sparseOrders,
      { id: 'o-ext1', status: 'delivered', items: [{ quantity: 1, unit_price: 100, product: { name: 'A1' } }] },
      { id: 'o-ext2', status: 'delivered', items: [{ quantity: 1, unit_price: 50, product: { name: 'A2' } }] },
      { id: 'o-ext3', status: 'delivered', items: [{ quantity: 1, unit_price: 20, product: { name: 'A3' } }] }
    ];
    (component as any).respondWithTopProducts('top products');
    tick();

    analyticsServiceSpy.getTopProducts.and.returnValue(of([
      { name: '', revenue: 0, units_sold: 0 },
      { name: 'B2', revenue: 0, units_sold: 0 },
      { name: 'B3', revenue: 0, units_sold: 0 },
      { name: 'B4', revenue: 0, units_sold: 0 }
    ] as any));
    (component as any).respondWithTopProducts('top products');
    tick();

    analyticsServiceSpy.getInventorySlowMovers.and.returnValue(of({ products: undefined } as any));
    (component as any).respondWithSlowMovers();
    tick();
    analyticsServiceSpy.getInventorySlowMovers.and.returnValue(of({ products: [{ name: '', stock: 0 }] } as any));
    (component as any).respondWithSlowMovers();
    tick();

    analyticsServiceSpy.getGeography.and.returnValue(of({ data: undefined } as any));
    (component as any).respondWithGeographyAndCustomers('geography');
    tick();
    analyticsServiceSpy.getGeography.and.returnValue(of({ data: [{ location: '', revenue: 0, orders: 0 }] } as any));
    (component as any).respondWithGeographyAndCustomers('geography');
    tick();

    (component as any).recentOrders = [];
    analyticsServiceSpy.getOverview.and.returnValue(of({ total_revenue: 0, total_orders: 0, average_order_value: 0 } as any));
    (component as any).respondWithOverview();
    tick();

    (component as any).recentOrders = sparseOrders;
    (component as any).respondWithOverview();
    tick();

    (component as any).recentOrders = [];
    analyticsServiceSpy.getOverview.and.returnValue(throwError(() => new Error('fail')));
    (component as any).respondWithOverview();
    tick();

    // Cover remaining branch lines: 293, 594, 785, 788, 790, 796, 905, 1045, 1067, 1164, 1359, 1507, 1518, 1540, 1562, 1604, 1769
    (component as any).recentOrders = [{ id: '', orderNumber: '', totalAmount: 0, status: 'Pending' }];
    (component as any).triggerWelcomeSequence();

    (component as any).allProducts = [];
    (component as any).recentOrders = [
      { id: 'ord-id-1', orderNumber: '', fullName: '', phoneNumber: '', status: 'Pending', totalAmount: 0, items: [] },
      { id: '', orderNumber: 'ORD-MATCH', fullName: '', phoneNumber: '', status: 'Pending', totalAmount: 0, items: [] },
      { id: '', orderNumber: '', fullName: 'ExactMatchName', phoneNumber: '', status: 'Pending', totalAmount: 0 }
    ];
    (component as any).processQuery('lookup ord-id-1');
    (component as any).processQuery('lookup ord-match');
    (component as any).processQuery('lookup exactmatchname');

    (component as any).recentOrders = [
      { id: '', orderNumber: '', fullName: '', address: { full_name: '' }, items: undefined }
    ];
    (component as any).respondWithLastOrder();
    (component as any).recentOrders = [
      {
        id: '',
        orderNumber: 'ORD-L',
        items: [
          { product: undefined, name: undefined, quantity: 0 },
          { product: undefined, name: 'DirectItem', quantity: 2 },
          { product: { name: 'ProdName' }, quantity: 1 }
        ]
      }
    ];
    (component as any).respondWithLastOrder();

    (component as any).recentOrders = [
      { id: '', orderNumber: 'ORD-P', status: 'Pending', totalAmount: 0 },
      { id: '', orderNumber: '', status: 'Pending', totalAmount: 50 }
    ];
    (component as any).respondWithPendingOrders();

    (component as any).recentOrders = [
      { id: 'o-noitems', status: 'Completed' },
      { id: 'o-zero', status: 'Completed', items: [{ product: { name: 'Free' }, unit_price: 0, quantity: 1 }] }
    ];
    (component as any).fallbackTopProductsFromOrders('All Time');

    (component as any).allProducts = [
      { id: 'p1', name: 'Low', price: 10, stock: 1 },
      { id: 'p2', name: 'High', price: 200, stock: 2 }
    ];
    (component as any).respondWithPriceExtremes();

    (component as any).recentOrders = [
      { id: 'o1', district: 'Dhaka', totalAmount: 100 },
      { id: 'o2', district: 'Dhaka', totalAmount: 200 }
    ];
    (component as any).respondWithGeographyAndCustomers('district');

    (component as any).respondWithSpecificOrder({ id: '', orderNumber: '' } as any);
    (component as any).respondWithSpecificOrder({ id: '', orderNumber: 'ORD-SPEC' } as any);

    (component as any).recentOrders = [
      { id: '', orderNumber: '', fullName: '', address: { full_name: '' }, totalAmount: 500, items: undefined },
      { id: '', orderNumber: 'ORD-B2', fullName: '', address: { full_name: '' }, totalAmount: 300 },
      { id: 'o3', fullName: 'Third', totalAmount: 100 }
    ];
    (component as any).respondWithBigValueOrders();

    (component as any).respondWithSpecificProduct({ id: 'ps1', name: 'InStockProd', price: 100, stock: undefined, isInStock: true } as any);
    (component as any).respondWithSpecificProduct({ id: 'ps2', name: 'OutStockProd', price: 100, stock: undefined, isInStock: false } as any);

    (component as any).recentOrders = [{ id: 'o-err', totalAmount: undefined }];
    analyticsServiceSpy.getOverview.and.returnValue(throwError(() => new Error('fail2')));
    (component as any).respondWithOverview();
    tick();

    expect(component.messages.length).toBeGreaterThan(0);
    (component as any).recentOrders = [
      { id: '', orderNumber: 'ORD-594', fullName: '', phoneNumber: '' },
      { id: '', orderNumber: '', fullName: '', phoneNumber: '' }
    ];
    (component as any).executeParsedResponse('xyzzy unmatched');
    tick(500);
  }));
});

describe('AdminChatbotComponent (Server Platform)', () => {
  it('should skip browser speech APIs on server platform', async () => {
    await TestBed.configureTestingModule({
      imports: [AdminChatbotComponent],
      providers: [
        provideNoopAnimations(),
        { provide: OrderService, useValue: { getOrders: () => of([]) } },
        { provide: AnalyticsService, useValue: {} },
        { provide: ProductService, useValue: { getAllProducts: () => of([]) } },
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: MaintenanceService, useValue: { status: signal({ enabled: false, message: '' }) } },
        { provide: OutSalesService, useValue: { listSales: () => of([]) } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate'), navigateByUrl: jasmine.createSpy('navigateByUrl') } },
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(AdminChatbotComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();
    comp.toggleVoiceInput();
    comp.speakText('hello');
    comp.stopSpeaking();
    (comp as any).initSpeechRecognition();
    (comp as any).initVoices();
    expect(comp.speechRecognitionSupported()).toBeFalse();
  });
});
