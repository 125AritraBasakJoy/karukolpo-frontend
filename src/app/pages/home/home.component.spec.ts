import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { HomeComponent } from './home.component';
import { ProductService } from '../../core/services/product/product.service';
import { ContactService } from '../../core/services/contact/contact.service';
import { ThemeService } from '../../core/services/theme/theme.service';
import { DeliveryService } from '../../core/services/delivery/delivery.service';
import { SiteConfigService } from '../../core/services/site-config/site-config.service';
import { CategoryService } from '../../core/services/category/category.service';
import { CartService } from '../../core/services/cart/cart.service';
import { OrderService } from '../../core/services/order/order.service';
import { PaymentService } from '../../core/services/payment/payment.service';
import { GtagService } from '../../core/services/gtag/gtag.service';
import { JourneyService } from '../../core/services/tracking/journey.service';
import { Product } from '../../models/product.model';

describe('HomeComponent', () => {
  let component: HomeComponent;
  let fixture: ComponentFixture<HomeComponent>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let contactServiceSpy: jasmine.SpyObj<ContactService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let cartServiceMock: any;
  let siteConfigSignal: ReturnType<typeof signal<{ hasHotDeals: boolean; hasBestSellers: boolean }>>;
  let categoriesSignal: ReturnType<typeof signal<any[]>>;

  const sampleProduct: Product = {
    id: 'p1',
    name: 'Clay Lamp',
    slug: 'clay-lamp',
    price: 200,
    isInStock: true,
    categoryId: 'c1',
    categories: [{ id: 'c1', name: 'Prodip', slug: 'prodip' }]
  } as any;

  beforeEach(async () => {
    queryParams$ = new BehaviorSubject<Record<string, string>>({});
    siteConfigSignal = signal({ hasHotDeals: true, hasBestSellers: true });

    productServiceSpy = jasmine.createSpyObj('ProductService', ['getHotDeals', 'getBestSellers', 'getImageUrl']);
    contactServiceSpy = jasmine.createSpyObj('ContactService', ['submitContactForm']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    productServiceSpy.getHotDeals.and.returnValue(of([sampleProduct]));
    productServiceSpy.getBestSellers.and.returnValue(of([sampleProduct]));
    productServiceSpy.getImageUrl.and.callFake((u: any) => u || '');

    cartServiceMock = {
      addToCart: jasmine.createSpy('addToCart'),
      totalItems: signal(2),
      quote: signal(null),
      quoteLoading: signal(false),
      quoteError: signal(null),
      subTotal: signal(0),
      cart: signal([]),
      combos: signal([]),
      isEmpty: () => true,
      canCheckout: () => false,
      fetchQuote: () => {},
      setQuoteWanted: () => {},
      markCheckoutLeft: () => {}
    };

    localStorage.setItem('landingConfig', JSON.stringify({ tagline: 'Crafted Heritage' }));

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { queryParams: queryParams$.asObservable() } },
        { provide: Router, useValue: routerSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: ContactService, useValue: contactServiceSpy },
        { provide: ThemeService, useValue: { isDarkMode: signal(false), toggleTheme: () => {} } },
        { provide: DeliveryService, useValue: {} },
        { provide: SiteConfigService, useValue: { siteConfig: siteConfigSignal } },
        {
          provide: CategoryService,
          useValue: {
            categories: (categoriesSignal = signal([
              { id: 'c3', name: 'Zebra Craft', slug: 'zebra' },
              { id: 'c1', name: 'Prodip', slug: 'prodip' },
              { id: 'c2', name: 'Protima', slug: 'protima' },
              { id: 'c4', name: 'Alpha Craft', slug: 'alpha' },
              { id: 'c5', name: '', slug: '' }
            ]))
          }
        },
        { provide: CartService, useValue: cartServiceMock },
        { provide: OrderService, useValue: {} },
        { provide: PaymentService, useValue: {} },
        { provide: GtagService, useValue: {} },
        { provide: JourneyService, useValue: {} },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: Title, useValue: jasmine.createSpyObj('Title', ['setTitle']) },
        { provide: Meta, useValue: jasmine.createSpyObj('Meta', ['updateTag']) },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HomeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem('landingConfig');
  });

  it('should load special sections, landing config, and sort categories', () => {
    expect(component.hotDeals().length).toBe(1);
    expect(component.bestSelling().length).toBe(1);
    expect(component.landingPageTagline()).toBe('Crafted Heritage');
    expect(component.categories().map(c => c.name)).toEqual(['Protima', 'Prodip', '', 'Alpha Craft', 'Zebra Craft']);

    // Cover both a.name and b.name falsy in categories sort comparator
    categoriesSignal.set([
      { id: 'c5', name: '', slug: '' },
      { id: 'c6', name: undefined as any, slug: 'c6' }
    ]);
    expect(component.categories().length).toBe(2);

    // Cover landingConfig without tagline and null hotDeals/bestSellers responses
    localStorage.setItem('landingConfig', JSON.stringify({}));
    component.loadLandingPageConfig();
    expect(component.landingPageTagline()).toBe('Authentic Bangladeshi Handcrafts');

    productServiceSpy.getHotDeals.and.returnValue(of(null as any));
    productServiceSpy.getBestSellers.and.returnValue(of(null as any));
    (component as any).loadSpecialSections();
    expect(component.hotDeals()).toEqual([]);
    expect(component.bestSelling()).toEqual([]);
  });

  it('should handle checkout query param', fakeAsync(() => {
    queryParams$.next({ checkout: 'true' });
    tick(100);
    expect(component.checkoutRequested()).toBeTrue();
    expect(routerSpy.navigate).toHaveBeenCalledWith([], {
      queryParams: { checkout: null },
      queryParamsHandling: 'merge'
    });
  }));

  it('should handle loadSpecialSections branches (both false, partial, error)', () => {
    siteConfigSignal.set({ hasHotDeals: false, hasBestSellers: false });
    component.loadProducts();
    expect(component.loading()).toBeFalse();

    siteConfigSignal.set({ hasHotDeals: false, hasBestSellers: true });
    component.loadProducts();
    expect(productServiceSpy.getBestSellers).toHaveBeenCalled();

    siteConfigSignal.set({ hasHotDeals: true, hasBestSellers: false });
    productServiceSpy.getHotDeals.and.returnValue(throwError(() => new Error('err')));
    component.loadProducts();
    expect(component.loading()).toBeFalse();
  });

  it('should map category images and product category names', () => {
    expect(component.getProductCategoryName(sampleProduct)).toBe('Prodip');
    expect(component.getProductCategoryName({ id: 'x' } as any)).toBe('Handmade Craft');

    expect(component.getCategoryImage('')).toBe('assets/categories/protima.webp');
    expect(component.getCategoryImage('Prodip')).toBe('assets/categories/prodip.webp');
    expect(component.getCategoryImage('Shora')).toBe('assets/categories/shora.webp');
    expect(component.getCategoryImage('Sharee')).toBe('assets/categories/sharee.webp');
    expect(component.getCategoryImage('Mirror')).toBe('assets/categories/mirror.webp');
    expect(component.getCategoryImage('Home Decor')).toBe('assets/categories/homedecor.webp');
    expect(component.getCategoryImage('Protima')).toBe('assets/categories/protima.webp');
    expect(component.getCategoryImage('Unknown')).toBe('assets/categories/protima.webp');
  });

  it('should submit contact form with validation, success, and error', () => {
    component.submitContactForm();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error', detail: 'Please fill out all fields.' }));

    const resetForm = jasmine.createSpy('resetForm');
    component.contactForm = { name: 'A', contactInfo: '017', message: 'Hi' };
    contactServiceSpy.submitContactForm.and.returnValue(of({ ok: true }));
    component.submitContactForm({ resetForm } as any);
    expect(resetForm).toHaveBeenCalled();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));

    component.contactForm = { name: 'A', contactInfo: '017', message: 'Hi' };
    contactServiceSpy.submitContactForm.and.returnValue(throwError(() => new Error('fail')));
    component.submitContactForm();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to send message. Please try again later.' }));
  });

  it('should handle cart actions, navigation, and scrolling', () => {
    const ev = { stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
    component.quickAddToCart(ev, sampleProduct);
    component.onCardAddToCart(sampleProduct);
    component.addToCart(sampleProduct);
    expect(cartServiceMock.addToCart).toHaveBeenCalledTimes(3);

    cartServiceMock.addToCart.calls.reset();
    const oos = { ...sampleProduct, isInStock: false } as Product;
    component.quickAddToCart(ev, oos);
    component.onCardAddToCart(oos);
    expect(cartServiceMock.addToCart).not.toHaveBeenCalled();
    expect(component.getTotalCartItems()).toBe(2);

    component.showProductDetails(sampleProduct);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'clay-lamp'], { queryParams: { category: 'prodip' } });

    component.showProductDetails({ id: 'p2', categoryId: 'uncategorized', categories: [{ id: 'c9', slug: 'folk' }] } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p2'], { queryParams: { category: 'folk' } });

    component.goToAboutUs();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/about']);

    component.viewAllProducts();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/all-products']);

    component.selectCategory({ id: 'c1', slug: 'prodip' } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/category', 'prodip']);

    component.selectCategory(null);
    expect(component.selectedCategory).toBeNull();

    // Scroll helpers
    const mockEl = {
      querySelectorAll: () => [],
      clientWidth: 400,
      scrollWidth: 1000,
      scrollLeft: 0,
      scrollBy: jasmine.createSpy('scrollBy'),
      scrollTo: jasmine.createSpy('scrollTo')
    } as unknown as HTMLElement;
    component.scrollLeft(mockEl);
    component.scrollRight(mockEl);
    expect(mockEl.scrollBy).toHaveBeenCalledTimes(2);

    const cardEl = {
      querySelectorAll: () => [{ offsetLeft: 0 }, { offsetLeft: 300 }],
      clientWidth: 300,
      scrollWidth: 600,
      scrollLeft: 100,
      scrollTo: jasmine.createSpy('scrollTo')
    } as unknown as HTMLElement;
    component.scrollRight(cardEl);
    component.scrollLeft(cardEl);
    expect(cardEl.scrollTo).toHaveBeenCalledTimes(2);

    // At end / start of scroll so nextCard / prevCard are not found
    const endEl = {
      querySelectorAll: () => [{ offsetLeft: 0 }, { offsetLeft: 300 }],
      clientWidth: 300,
      scrollWidth: 600,
      scrollLeft: 400,
      scrollTo: jasmine.createSpy('scrollTo')
    } as unknown as HTMLElement;
    component.scrollRight(endEl);
    expect(endEl.scrollTo as jasmine.Spy).toHaveBeenCalledWith({ left: 300, behavior: 'smooth' });

    const startEl = {
      querySelectorAll: () => [{ offsetLeft: 0 }, { offsetLeft: 300 }],
      clientWidth: 300,
      scrollWidth: 600,
      scrollLeft: 0,
      scrollTo: jasmine.createSpy('scrollTo')
    } as unknown as HTMLElement;
    component.scrollLeft(startEl);
    expect(startEl.scrollTo as jasmine.Spy).toHaveBeenCalledWith({ left: 0, behavior: 'smooth' });

    // Additional showProductDetails & selectCategory branches
    component.showProductDetails({ id: 'p-noslug', categoryId: 'c5' } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p-noslug'], { queryParams: { category: 'c5' } });

    component.showProductDetails({ id: 'p-unknowncat', categoryId: 'nonexistent' } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p-unknowncat'], { queryParams: undefined });

    component.showProductDetails({ id: 'p-catarr', categories: [{ id: 'c5', slug: '' }] } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p-catarr'], { queryParams: { category: 'c5' } });

    component.showProductDetails({ id: 'p-catarr2', categories: [{ id: 'other-id' }] } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p-catarr2'], { queryParams: { category: 'c5' } });

    component.showProductDetails({ id: 'p-catarr3', categories: [{ id: 'c1', slug: 'prodip' }] } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p-catarr3'], { queryParams: { category: 'prodip' } });

    categoriesSignal.set([{ id: 'c1', name: 'Prodip', slug: 'prodip' }]);
    component.showProductDetails({ id: 'p-catarr-noslug', categories: [{ id: 'other-id' }] } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p-catarr-noslug'], { queryParams: { category: 'other-id' } });

    component.selectCategory({ id: 'c5', slug: '' } as any);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/category', 'c5']);

    const scrollIntoView = jasmine.createSpy('scrollIntoView');
    spyOn(document, 'getElementById').and.returnValue({ scrollIntoView } as any);
    component.scrollToHotDeals();
    component.scrollToCategories();
    expect(scrollIntoView).toHaveBeenCalledTimes(2);

    component.openPaymentModal('o1');
  });
});

describe('HomeComponent Server platform', () => {
  it('should skip browser-only calls on server platform', async () => {
    const productServiceSpy = jasmine.createSpyObj('ProductService', ['getHotDeals', 'getBestSellers', 'getImageUrl']);
    productServiceSpy.getHotDeals.and.returnValue(of([]));
    productServiceSpy.getBestSellers.and.returnValue(of([]));
    productServiceSpy.getImageUrl.and.returnValue('');

    await TestBed.configureTestingModule({
      imports: [HomeComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { queryParams: of({}) } },
        { provide: Router, useValue: jasmine.createSpyObj('Router', ['navigate']) },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: ContactService, useValue: jasmine.createSpyObj('ContactService', ['submitContactForm']) },
        { provide: ThemeService, useValue: { isDarkMode: signal(false), toggleTheme: () => {} } },
        { provide: DeliveryService, useValue: {} },
        { provide: SiteConfigService, useValue: { siteConfig: signal({ hasHotDeals: false, hasBestSellers: false }) } },
        { provide: CategoryService, useValue: { categories: signal([]) } },
        {
          provide: CartService,
          useValue: {
            addToCart: () => 0,
            totalItems: signal(0),
            quote: signal(null),
            quoteLoading: signal(false),
            quoteError: signal(null),
            subTotal: signal(0),
            cart: signal([]),
            combos: signal([]),
            isEmpty: () => true,
            canCheckout: () => false,
            fetchQuote: () => {},
            setQuoteWanted: () => {},
            markCheckoutLeft: () => {}
          }
        },
        { provide: OrderService, useValue: {} },
        { provide: PaymentService, useValue: {} },
        { provide: GtagService, useValue: {} },
        { provide: JourneyService, useValue: {} },
        { provide: MessageService, useValue: jasmine.createSpyObj('MessageService', ['add']) },
        { provide: Title, useValue: jasmine.createSpyObj('Title', ['setTitle']) },
        { provide: Meta, useValue: jasmine.createSpyObj('Meta', ['updateTag']) },
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(HomeComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    component.scrollToHotDeals();
    component.scrollToCategories();
    component.ngOnDestroy();
    expect(component).toBeTruthy();
  });
});
