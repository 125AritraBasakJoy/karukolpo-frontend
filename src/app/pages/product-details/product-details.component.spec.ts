import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router, convertToParamMap } from '@angular/router';
import { MessageService } from 'primeng/api';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { ProductDetailsComponent } from './product-details.component';
import { ProductService } from '../../core/services/product/product.service';
import { ComboService } from '../../core/services/combo/combo.service';
import { CartService } from '../../core/services/cart/cart.service';
import { CategoryService } from '../../core/services/category/category.service';
import { AuthService } from '../../core/services/auth/auth.service';
import { JourneyService } from '../../core/services/tracking/journey.service';
import { Product } from '../../models/product.model';
import { ComboView } from '../../models/combo.model';

describe('ProductDetailsComponent', () => {
  let component: ProductDetailsComponent;
  let fixture: ComponentFixture<ProductDetailsComponent>;
  let paramMap$: BehaviorSubject<any>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let comboServiceSpy: jasmine.SpyObj<ComboService>;
  let cartServiceSpy: jasmine.SpyObj<CartService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let journeySpy: jasmine.SpyObj<JourneyService>;
  let signedIn = false;
  let router: Router;
  let routerSpy: jasmine.Spy;
  let titleSpy: jasmine.SpyObj<Title>;
  let metaSpy: jasmine.SpyObj<Meta>;

  const mainProduct: Product = {
    id: 'p1',
    name: 'Terracotta Lamp',
    slug: 'terracotta-lamp',
    description: '<p>Handcrafted lamp</p>',
    price: 500,
    effective_price: 400,
    isInStock: true,
    imageUrl: 'lamp.jpg',
    images: ['lamp1.jpg', 'lamp2.jpg'],
    imageObjects: [{ image_thumb: 't1.jpg' }, { image_medium: 'm2.jpg' }, { image_large: 'l3.jpg' }, { image_path: 'p4.jpg' }],
    categoryId: 'cat-1',
    categories: [{ id: 'cat-1', slug: 'clay', name: 'Clay' }]
  } as any;

  const fbt1: Product = { id: 'fbt-1', name: 'Wick', price: 50, isInStock: true } as any;
  const fbt2: Product = { id: 'fbt-2', name: 'Oil', price: 100, isInStock: false } as any;

  beforeEach(async () => {
    paramMap$ = new BehaviorSubject(convertToParamMap({ id: 'terracotta-lamp' }));
    queryParams$ = new BehaviorSubject<Record<string, string>>({});

    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'getProductById',
      'listProductCategories',
      'getRelatedProducts',
      'getFrequentlyBoughtTogether',
      'getImageUrl'
    ]);
    comboServiceSpy = jasmine.createSpyObj('ComboService', ['getProductCombos']);
    cartServiceSpy = jasmine.createSpyObj('CartService', ['addToCart', 'addComboToCart']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    journeySpy = jasmine.createSpyObj('JourneyService', ['viewProduct']);
    signedIn = false;
    titleSpy = jasmine.createSpyObj('Title', ['setTitle']);
    metaSpy = jasmine.createSpyObj('Meta', ['updateTag']);

    productServiceSpy.getProductById.and.returnValue(of(mainProduct));
    productServiceSpy.listProductCategories.and.returnValue(of([]));
    productServiceSpy.getRelatedProducts.and.returnValue(of([fbt1]));
    productServiceSpy.getFrequentlyBoughtTogether.and.returnValue(of([fbt1, fbt2]));
    productServiceSpy.getImageUrl.and.callFake((u: any) => u || '');
    comboServiceSpy.getProductCombos.and.returnValue(of([{
      id: 'c1',
      name: 'Mix Combo',
      kind: 'mix_and_match',
      savings: 50,
      slot_count: 1,
      list_total: 100,
      combo_price: 50,
      items: [{ product: { id: 'p1', name: 'Terracotta Lamp', price: 100, imageUrl: 'lamp.jpg' }, quantity: 1 }]
    } as unknown as ComboView]));
    cartServiceSpy.addToCart.and.returnValue(1);

    await TestBed.configureTestingModule({
      imports: [ProductDetailsComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: paramMap$.asObservable(), queryParams: queryParams$.asObservable() } },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: ComboService, useValue: comboServiceSpy },
        { provide: CartService, useValue: cartServiceSpy },
        {
          provide: CategoryService,
          useValue: { categories: signal([{ id: 'cat-1', name: 'Clay Art', slug: 'clay' }]) }
        },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: AuthService, useValue: { isAuthenticated: () => signedIn } },
        { provide: JourneyService, useValue: journeySpy },
        { provide: Title, useValue: titleSpy },
        { provide: Meta, useValue: metaSpy }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    routerSpy = spyOn(router, 'navigate');
    fixture = TestBed.createComponent(ProductDetailsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load product, combos, fbt, related products, and SEO on init', () => {
    expect(component.product()?.id).toBe('p1');
    expect(component.combos().length).toBe(1);
    expect(component.fbtProducts().length).toBe(2);
    expect(component.relatedProducts().length).toBe(1);
    expect(component.hasOffersOrFbt()).toBeTrue();
    expect(component.savings()).toBe(100);
    expect(component.savingsPercentage()).toBe(20);
    expect(component.fbtTotal()).toBe(550);
    expect(component.fbtSelectedCount()).toBe(3);
    expect(component.images()).toEqual(['lamp1.jpg', 'lamp2.jpg']);
    expect(component.thumbnailImages()).toEqual(['t1.jpg', 'm2.jpg', 'l3.jpg', 'p4.jpg']);
    expect(titleSpy.setTitle).toHaveBeenCalledWith('Terracotta Lamp | Karukolpo');
  });

  it('reports the view of a product, but not that of a signed-in admin', () => {
    expect(journeySpy.viewProduct).toHaveBeenCalledOnceWith('p1', '/products/terracotta-lamp');

    productServiceSpy.getProductById.and.returnValue(of({ ...mainProduct, slug: undefined } as any));
    component.loadProduct('p1');
    expect(journeySpy.viewProduct).toHaveBeenCalledWith('p1', '/products/p1');

    journeySpy.viewProduct.calls.reset();
    signedIn = true;
    component.loadProduct('terracotta-lamp');
    expect(journeySpy.viewProduct).not.toHaveBeenCalled();
  });

  it('never shows an answer that arrives after the visitor has moved on', () => {
    const slow = { product: new Subject<any>(), combos: new Subject<any>(), fbt: new Subject<any>(), related: new Subject<any>() };
    productServiceSpy.getProductById.and.callFake((id: string) => id === 'other' ? slow.product : of(mainProduct));
    comboServiceSpy.getProductCombos.and.callFake((id: string) => id === 'other' ? slow.combos : of([]));
    productServiceSpy.getFrequentlyBoughtTogether.and.callFake((id: string) => id === 'other' ? slow.fbt : of([]));
    productServiceSpy.getRelatedProducts.and.callFake((id: string) => id === 'other' ? slow.related : of([]));

    paramMap$.next(convertToParamMap({ id: 'other' }));
    paramMap$.next(convertToParamMap({ id: 'terracotta-lamp' }));   // "back" before the other one is there
    slow.product.next({ ...mainProduct, id: 'p2', slug: 'other', name: 'Other' });
    slow.combos.next([{ id: 'c2' }]);
    slow.fbt.next([fbt1]);
    slow.related.next([fbt1]);

    expect(component.product()?.id).toBe('p1');
    expect(component.combos()).toEqual([]);
    expect(component.fbtProducts()).toEqual([]);
    expect(component.relatedProducts()).toEqual([]);
    expect(component.loading()).toBeFalse();
  });

  it('does not bring the visitor back when an old address answers after leaving', () => {
    const slow = new Subject<any>();
    productServiceSpy.getProductById.and.returnValue(slow);
    paramMap$.next(convertToParamMap({ id: 'old-slug' }));
    routerSpy.calls.reset();
    fixture.destroy();
    slow.next(mainProduct);
    expect(routerSpy).not.toHaveBeenCalled();
  });

  it('should compute categoryName and categoryLink across all branches', () => {
    // From all-collections
    queryParams$.next({ from: 'all-collections' });
    expect(component.categoryName()).toBe('All Collections');
    expect(component.categoryLink()).toEqual(['/all-products']);

    // From category query param matching catalog
    queryParams$.next({ category: 'clay' });
    expect(component.categoryName()).toBe('Clay Art');
    expect(component.categoryLink()).toEqual(['/category', 'clay']);

    // From category query param NOT matching catalog (and product has no matching category)
    const prevProduct = component.product();
    component.product.set({ id: 'p-none', categoryId: 'uncategorized' } as any);
    queryParams$.next({ category: 'bamboo' });
    expect(component.categoryName()).toBe('Bamboo');
    expect(component.categoryLink()).toEqual(['/category', 'bamboo']);
    component.product.set(prevProduct);

    // From product.categories when no query params
    queryParams$.next({});
    expect(component.categoryName()).toBe('Clay Art');
    expect(component.categoryLink()).toEqual(['/category', 'clay']);

    // From product.categories with unmatched object
    component.product.set({ id: 'p2', categories: [{ name: 'Folk Art' }] } as any);
    expect(component.categoryName()).toBe('Folk Art');
    expect(component.categoryLink()).toEqual(['/category', 'Folk Art']);

    // From product.categoryId
    component.product.set({ id: 'p3', categoryId: 'cat-1' } as any);
    expect(component.categoryName()).toBe('Clay Art');
    expect(component.categoryLink()).toEqual(['/category', 'clay']);

    // Fallback
    component.product.set({ id: 'p4', categoryId: 'uncategorized' } as any);
    expect(component.categoryName()).toBe('All Collections');
    expect(component.categoryLink()).toEqual(['/all-products']);

    // Additional categoryName / categoryLink branches
    queryParams$.next({ category: 'cat-1' });
    expect(component.categoryName()).toBe('Clay Art');
    expect(component.categoryLink()).toEqual(['/category', 'clay']);

    queryParams$.next({});
    // Primitive category in product.categories matching catalog
    component.product.set({ id: 'p5', categories: ['cat-1'] } as any);
    expect(component.categoryName()).toBe('Clay Art');
    expect(component.categoryLink()).toEqual(['/category', 'clay']);

    // Primitive category NOT matching catalog
    component.product.set({ id: 'p6', categories: ['unknown-cat'] } as any);
    expect(component.categoryName()).toBe('All Collections');
    expect(component.categoryLink()).toEqual(['/category', 'unknown-cat']);

    // Object with categoryId and slug, and empty object falling through
    component.product.set({ id: 'p7', categories: [{ categoryId: 'cat-1' }] } as any);
    expect(component.categoryName()).toBe('Clay Art');
    component.product.set({ id: 'p8', categories: [{ slug: 'clay' }] } as any);
    expect(component.categoryName()).toBe('Clay Art');
    component.product.set({ id: 'p9', categories: [{}], categoryId: 'clay' } as any);
    expect(component.categoryName()).toBe('Clay Art');
    expect(component.categoryLink()).toEqual(['/category', 'clay']);

    // Unmatched categoryId
    component.product.set({ id: 'p10', categoryId: 'does-not-exist' } as any);
    expect(component.categoryName()).toBe('All Collections');
    expect(component.categoryLink()).toEqual(['/all-products']);

    // Category in catalog without slug (uses id)
    (component.categoryService.categories as any).set([{ id: 'no-slug-id', name: 'No Slug' }]);
    queryParams$.next({ category: 'no-slug-id' });
    expect(component.categoryLink()).toEqual(['/category', 'no-slug-id']);
    queryParams$.next({});
    component.product.set({ id: 'p11', categories: ['no-slug-id'] } as any);
    expect(component.categoryLink()).toEqual(['/category', 'no-slug-id']);
    component.product.set({ id: 'p12', categoryId: 'no-slug-id' } as any);
    expect(component.categoryLink()).toEqual(['/category', 'no-slug-id']);
  });

  it('should handle image/savings edge cases when product is null or missing arrays', () => {
    component.product.set(null);
    component.fbtSelectedIds.set(new Set());
    expect(component.images()).toEqual([]);
    expect(component.thumbnailImages()).toEqual([]);
    expect(component.savings()).toBe(0);
    expect(component.savingsPercentage()).toBe(0);
    expect(component.fbtTotal()).toBe(0);
    expect(component.fbtSelectedCount()).toBe(0);
    expect(component.isOutOfStock()).toBeFalse();

    component.combos.set([]);
    component.fbtProducts.set([]);
    expect(component.hasOffersOrFbt()).toBeFalse();

    component.fbtProducts.set([{ id: 'f1', effective_price: 150 } as any]);
    component.fbtSelectedIds.set(new Set(['f1']));
    component.product.set({ id: 'p5', price: 100, imageUrl: 'single.jpg' } as any);
    expect(component.images()).toEqual(['single.jpg']);
    expect(component.thumbnailImages()).toEqual(['single.jpg']);
    expect(component.savingsPercentage()).toBe(0);
    expect(component.fbtTotal()).toBe(250);

    component.product.set({ id: 'p6' } as any);
    expect(component.images()).toEqual([]);
    expect(component.fbtTotal()).toBe(150);

    component.fbtProducts.set([{ id: 'f1', effective_price: 30 } as any, { id: 'f2' } as any]);
    component.fbtSelectedIds.set(new Set(['f1', 'f2']));
    expect(component.fbtTotal()).toBe(30);
  });

  it('should handle slug canonicalization, missing categories fetch, null product, and errors', () => {
    const uncatProduct = { id: 'p99', name: 'Pot', slug: 'pot-slug', price: 100, isInStock: true } as any;
    productServiceSpy.getProductById.and.returnValue(of(uncatProduct));
    productServiceSpy.listProductCategories.and.returnValue(of([{ id: 'cat-1' }]));
    paramMap$.next(convertToParamMap({ id: 'p99' }));

    expect(routerSpy).toHaveBeenCalledWith(['/products', 'pot-slug'], {
      replaceUrl: true,
      queryParamsHandling: 'preserve'
    });
    expect(component.product()?.categoryId).toBe('cat-1');

    productServiceSpy.listProductCategories.and.returnValue(throwError(() => new Error('cat err')));
    component.loadProduct('p99');

    // listProductCategories with categoryId on object and primitive string, and null product during update
    productServiceSpy.getProductById.and.returnValue(of({ id: 'p100', name: 'Jar' } as any));
    productServiceSpy.listProductCategories.and.returnValue(of([{ categoryId: 'cat-2' }]));
    component.loadProduct('p100');
    expect(component.product()?.categoryId).toBe('cat-2');

    productServiceSpy.listProductCategories.and.returnValue(of(['cat-3' as any]));
    component.loadProduct('p100');
    expect(component.product()?.categoryId).toBe('cat-3');

    // Null product when listProductCategories emits asynchronously
    const delayedCats$ = new BehaviorSubject<any[] | null>(null);
    productServiceSpy.listProductCategories.and.returnValue(delayedCats$.asObservable() as any);
    component.loadProduct('p100');
    component.product.set(null);
    delayedCats$.next([{ id: 'cat-4' }]);
    expect(component.product()).toBeNull();

    // No id in paramMap
    paramMap$.next(convertToParamMap({}));

    component.retryLoad(); // no-op if no previous product id

    productServiceSpy.getProductById.and.returnValue(of(null as any));
    component.loadProduct('missing');
    expect(component.notFound()).toBeTrue();

    productServiceSpy.getProductById.and.returnValue(throwError(() => ({ status: 404 })));
    component.loadProduct('missing-404');
    expect(component.notFound()).toBeTrue();

    productServiceSpy.getProductById.and.returnValue(throwError(() => ({ status: 500 })));
    component.loadProduct('fail');
    expect(component.loadError()).toBeTrue();

    productServiceSpy.getProductById.and.returnValue(of(mainProduct));
    component.retryLoad();
    expect(component.loadError()).toBeFalse();
    expect(component.product()?.id).toBe('p1');
  });

  it('should handle errors and null responses in combos, fbt, and related products', () => {
    comboServiceSpy.getProductCombos.and.returnValue(of(null as any));
    component.loadCombos('p1');
    expect(component.combos()).toEqual([]);

    comboServiceSpy.getProductCombos.and.returnValue(throwError(() => new Error('err')));
    component.loadCombos('p1');
    expect(component.loadingCombos()).toBeFalse();

    productServiceSpy.getFrequentlyBoughtTogether.and.returnValue(of(null as any));
    component.loadFbt('p1');
    expect(component.fbtProducts()).toEqual([]);

    productServiceSpy.getFrequentlyBoughtTogether.and.returnValue(throwError(() => new Error('err')));
    component.loadFbt('p1');
    expect(component.loadingFbt()).toBeFalse();

    productServiceSpy.getRelatedProducts.and.returnValue(throwError(() => new Error('err')));
    component.loadRelatedProducts('p1');
    expect(component.relatedProducts()).toEqual([]);
    expect(component.loadingRelated()).toBeFalse();
  });

  it('should handle FBT toggling and adding to cart', () => {
    component.toggleFbtItem('p1'); // main product cannot be toggled off
    expect(component.isFbtSelected('p1')).toBeTrue();

    component.toggleFbtItem('fbt-1');
    expect(component.isFbtSelected('fbt-1')).toBeFalse();
    component.toggleFbtItem('fbt-1');
    expect(component.isFbtSelected('fbt-1')).toBeTrue();

    cartServiceSpy.addToCart.calls.reset();
    component.addFbtSelectedToCart();
    expect(cartServiceSpy.addToCart).toHaveBeenCalledTimes(2); // main + fbt1 (fbt2 is out of stock)
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Added to Cart' }));

    component.product.set({ id: 'p1', isInStock: false } as any);
    cartServiceSpy.addToCart.calls.reset();
    component.addFbtSelectedToCart();
    expect(cartServiceSpy.addToCart).toHaveBeenCalledTimes(1); // only fbt1
  });

  it('should handle combos actions and helpers', () => {
    const combo = { id: 'c1', kind: 'mix_and_match', savings: '50' } as unknown as ComboView;
    component.onAddCombo({ combo, picks: ['a'] });
    expect(cartServiceSpy.addComboToCart).toHaveBeenCalledWith(combo, 1, ['a']);

    component.onConfigureCombo(combo);
    expect(component.selectedMixCombo()).toEqual(combo);
    expect(component.mixPickerVisible()).toBeTrue();

    expect(component.isMixAndMatch(combo)).toBeTrue();
    expect(component.isMixAndMatch({ kind: 'fixed' } as any)).toBeFalse();
    expect(component.getComboSavingsNumber(combo)).toBe(50);
    expect(component.getComboSavingsNumber({ savings: 'invalid' } as any)).toBe(0);
    expect(component.getComboSavingsNumber({ savings: 0 } as any)).toBe(0);

    component.onPicksConfirmed({ combo, picks: ['b'] });
    expect(cartServiceSpy.addComboToCart).toHaveBeenCalledWith(combo, 1, ['b']);
  });

  it('should handle scroll helpers', () => {
    const el = { scrollBy: jasmine.createSpy('scrollBy') } as unknown as HTMLElement;
    component.scrollLeft(el);
    component.scrollRight(el);
    component.scrollLeft(undefined);
    component.scrollRight(undefined);
    expect(el.scrollBy).toHaveBeenCalledTimes(2);

    component.pCombosList = undefined;
    component.relatedList = undefined;
    component.scrollCombosLeft();
    component.scrollCombosRight();
    component.scrollRelatedLeft();
    component.scrollRelatedRight();

    component.pCombosList = { nativeElement: el } as any;
    component.relatedList = { nativeElement: el } as any;
    component.scrollCombosLeft();
    component.scrollCombosRight();
    component.scrollRelatedLeft();
    component.scrollRelatedRight();
    expect(el.scrollBy).toHaveBeenCalledTimes(6);
  });

  it('should handle stock check, quantity, cart, buyNow, tabs, and navigation', () => {
    expect(component.isOutOfStock()).toBeFalse();
    expect(component.isOutOfStock(fbt2)).toBeTrue();

    component.incrementQuantity();
    expect(component.quantity()).toBe(2);
    component.decrementQuantity();
    expect(component.quantity()).toBe(1);
    component.decrementQuantity();
    expect(component.quantity()).toBe(1);

    component.addToCart();
    expect(cartServiceSpy.addToCart).toHaveBeenCalledWith(mainProduct, 1);

    component.buyNow();
    expect(routerSpy).toHaveBeenCalledWith(['/cart']);

    routerSpy.calls.reset();
    cartServiceSpy.addToCart.and.returnValue(0);
    component.buyNow();
    expect(routerSpy).not.toHaveBeenCalled();

    component.product.set(null);
    cartServiceSpy.addToCart.calls.reset();
    component.addToCart();
    component.buyNow();
    expect(cartServiceSpy.addToCart).not.toHaveBeenCalled();

    component.selectTab('care');
    expect(component.activeTab()).toBe('care');

    queryParams$.next({ category: 'clay', from: 'home' });
    component.showProductDetails(fbt1);
    expect(routerSpy).toHaveBeenCalledWith(['/products', 'fbt-1'], {
      queryParams: { category: 'clay', from: 'home' }
    });

    queryParams$.next({});
    component.showProductDetails({ id: 'p-slug', slug: 'my-slug' } as any);
    expect(routerSpy).toHaveBeenCalledWith(['/products', 'my-slug'], { queryParams: undefined });

    const ev = { stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
    component.quickAddToCart(ev, fbt1);
    expect(ev.stopPropagation).toHaveBeenCalled();
  });

  it('should handle galleria, image navigation, zoom, keyboard, and touch swipe', () => {
    component.showGalleria(1);
    expect(component.displayGalleria()).toBeTrue();
    expect(component.activeImageIndex()).toBe(1);

    const ev = { stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
    component.nextImage(ev);
    expect(component.activeImageIndex()).toBe(0);
    component.prevImage(ev);
    expect(component.activeImageIndex()).toBe(1);
    component.nextImage();
    component.prevImage();
    component.selectImage(0);
    expect(component.activeImageIndex()).toBe(0);

    // Single image: next/prev do not change index
    component.product.set({ id: 'single', images: ['only.jpg'] } as any);
    component.nextImage();
    component.prevImage();
    expect(component.activeImageIndex()).toBe(0);
    component.product.set(mainProduct);

    component.onMouseMove({
      currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 300, height: 300 }) },
      clientX: 150,
      clientY: 150
    } as any);
    expect(component.isZooming()).toBeTrue();

    // Small container where maxLeft <= 0 and maxTop <= 0
    component.onMouseMove({
      currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 100, height: 100 }) },
      clientX: 50,
      clientY: 50
    } as any);
    expect(component.zoomBgX()).toBe(0);
    expect(component.zoomBgY()).toBe(0);

    component.onMouseMove({ currentTarget: null } as any);
    component.onMouseMove({
      currentTarget: { getBoundingClientRect: () => ({ left: 0, top: 0, width: 0, height: 0 }) }
    } as any);
    component.onMouseLeave();
    expect(component.isZooming()).toBeFalse();

    component.onDocumentKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    component.onDocumentKeydown(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    component.onDocumentKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    component.onDocumentKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.displayGalleria()).toBeFalse();

    // Ignored when lightbox closed
    component.onDocumentKeydown(new KeyboardEvent('keydown', { key: 'ArrowRight' }));

    component.onTouchStart({ changedTouches: [{ screenX: 200 }] } as any);
    component.onTouchEnd({ changedTouches: [{ screenX: 100 }] } as any);
    expect(component.activeImageIndex()).toBe(1);

    component.onTouchStart({ changedTouches: [{ screenX: 100 }] } as any);
    component.onTouchEnd({ changedTouches: [{ screenX: 200 }] } as any);
    expect(component.activeImageIndex()).toBe(0);

    // Small swipe <= minSwipeDistance
    component.onTouchStart({ changedTouches: [{ screenX: 100 }] } as any);
    component.onTouchEnd({ changedTouches: [{ screenX: 110 }] } as any);
    expect(component.activeImageIndex()).toBe(0);
  });
});
