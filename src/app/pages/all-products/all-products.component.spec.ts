import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { BehaviorSubject, of, throwError } from 'rxjs';
import { AllProductsComponent } from './all-products.component';
import { ProductService } from '../../core/services/product/product.service';
import { CartService } from '../../core/services/cart/cart.service';
import { CategoryService } from '../../core/services/category/category.service';
import { Product } from '../../models/product.model';

describe('AllProductsComponent', () => {
  let component: AllProductsComponent;
  let fixture: ComponentFixture<AllProductsComponent>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let cartServiceSpy: jasmine.SpyObj<CartService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let titleSpy: jasmine.SpyObj<Title>;
  let metaSpy: jasmine.SpyObj<Meta>;

  const sampleProducts: Product[] = [
    { id: 'p1', name: 'Clay Lamp', price: 250, effective_price: 250, categoryId: 'c1', isInStock: true, slug: 'clay-lamp' } as any,
    { id: 'p2', name: 'Brass Bell', price: 450, categoryId: 'c2', isInStock: false } as any,
    { id: 'p3', name: 'Wooden Bowl', price: 900, categoryId: 'c1', isInStock: true } as any,
    { id: 'p4', name: 'Silk Saree', price: 1500, categoryId: 'c2', isInStock: true } as any,
    { id: 'p5', name: 'Bronze Idol', price: 2500, categoryId: 'c1', isInStock: true } as any
  ];

  beforeEach(async () => {
    queryParams$ = new BehaviorSubject<Record<string, string>>({});
    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'getProductsWithCount',
      'getHotDeals',
      'getBestSellers',
      'getImageUrl'
    ]);
    cartServiceSpy = jasmine.createSpyObj('CartService', ['addToCart']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    titleSpy = jasmine.createSpyObj('Title', ['setTitle']);
    metaSpy = jasmine.createSpyObj('Meta', ['updateTag']);

    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: sampleProducts, total: 5 }));
    productServiceSpy.getHotDeals.and.returnValue(of(sampleProducts));
    productServiceSpy.getBestSellers.and.returnValue(of(sampleProducts));
    productServiceSpy.getImageUrl.and.callFake((u: any) => u || '');

    await TestBed.configureTestingModule({
      imports: [AllProductsComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { queryParams: queryParams$.asObservable() } },
        { provide: Router, useValue: routerSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: CartService, useValue: cartServiceSpy },
        {
          provide: CategoryService,
          useValue: { categories: signal([{ id: 'c1', name: 'Clay', slug: 'clay' }, { id: 'c2', name: 'Metal' }]) }
        },
        { provide: Title, useValue: titleSpy },
        { provide: Meta, useValue: metaSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    spyOn(window, 'scrollTo');
    fixture = TestBed.createComponent(AllProductsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load all products on init and set SEO', () => {
    expect(productServiceSpy.getProductsWithCount).toHaveBeenCalled();
    expect(component.products().length).toBe(5);
    expect(component.totalCount()).toBe(5);
    expect(component.getPageTitle()).toBe('All Products');
    expect(titleSpy.setTitle).toHaveBeenCalledWith('All Products | Karukolpo');
  });

  it('should handle hot-deals and best-selling filters including client-side filtering and errors', () => {
    queryParams$.next({ filter: 'hot-deals' });
    expect(productServiceSpy.getHotDeals).toHaveBeenCalledWith(false, 'card');
    expect(component.getPageTitle()).toBe('Hot Deals');
    expect(titleSpy.setTitle).toHaveBeenCalledWith('Hot Deals | Karukolpo');

    // Client-side filters on hot-deals
    component.searchQuery.set('clay');
    component.selectedCategoryId.set('c1');
    component.selectedAvailability.set('in_stock');
    component.selectedPriceRange.set('under-300');
    component.sortOrder.set('price_asc');
    component.fetchProducts();
    expect(component.products().map(p => p.id)).toEqual(['p1']);

    component.searchQuery.set('');
    component.selectedCategoryId.set(null);
    component.selectedAvailability.set('all');
    component.selectedPriceRange.set('300-600');
    component.sortOrder.set('price_desc');
    component.fetchProducts();
    expect(component.products().map(p => p.id)).toEqual(['p2']);

    component.selectedPriceRange.set('2000-above');
    component.sortOrder.set('name');
    component.fetchProducts();
    expect(component.products().map(p => p.id)).toEqual(['p5']);

    component.selectedPriceRange.set('all');
    component.sortOrder.set('price_asc');
    component.fetchProducts();
    expect(component.products().length).toBe(5);

    component.sortOrder.set('price_desc');
    component.fetchProducts();
    expect(component.products().length).toBe(5);

    component.sortOrder.set('name');
    component.fetchProducts();
    expect(component.products().length).toBe(5);

    productServiceSpy.getHotDeals.and.returnValue(throwError(() => new Error('hot err')));
    component.fetchProducts();
    expect(component.loading()).toBeFalse();

    queryParams$.next({ filter: 'best-selling' });
    expect(productServiceSpy.getBestSellers).toHaveBeenCalledWith(false, 'card');
    expect(component.getPageTitle()).toBe('Best Selling');
    expect(titleSpy.setTitle).toHaveBeenCalledWith('Best Selling | Karukolpo');

    productServiceSpy.getBestSellers.and.returnValue(throwError(() => new Error('best err')));
    component.fetchProducts();
    expect(component.loading()).toBeFalse();
  });

  it('should handle getProductsWithCount error and all price bounds', () => {
    for (const range of ['under-300', '300-600', '600-1000', '1000-2000', '2000-above', 'all']) {
      component.onPriceRangeChange(range);
    }
    component.setAvailability('in_stock');
    component.onCategoryChange('c1');
    component.onSortChange('price_asc');

    productServiceSpy.getProductsWithCount.and.returnValue(throwError(() => new Error('err')));
    component.fetchProducts();
    expect(component.loading()).toBeFalse();
  });

  it('should debounce search input', fakeAsync(() => {
    productServiceSpy.getProductsWithCount.calls.reset();
    component.onSearchInput('pot');
    expect(productServiceSpy.getProductsWithCount).not.toHaveBeenCalled();
    tick(350);
    expect(productServiceSpy.getProductsWithCount).toHaveBeenCalled();
  }));

  it('should check category selection and active filter counts', () => {
    expect(component.isCategorySelected(null)).toBeTrue();
    component.selectedCategoryId.set('c1');
    expect(component.isCategorySelected('c1')).toBeTrue();
    expect(component.isCategorySelected('c2')).toBeFalse();

    component.selectedPriceRange.set('under-300');
    component.selectedAvailability.set('in_stock');
    component.sortOrder.set('price_asc');
    expect(component.activeDrawerFilterCount()).toBe(4);
    expect(component.hasActiveFilters()).toBeTrue();

    component.clearFilters();
    expect(component.hasActiveFilters()).toBeFalse();
    expect(component.activeDrawerFilterCount()).toBe(0);
  });

  it('should handle mobile filter drawer, focus restoration, and window resize', fakeAsync(() => {
    const focusSpy = jasmine.createSpy('focus');
    component.filterTriggerBtn = { nativeElement: { focus: focusSpy } } as any;

    component.openMobileFilters();
    expect(component.isMobileFilterOpen()).toBeTrue();

    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    component.onWindowResize();
    expect(component.isMobileFilterOpen()).toBeFalse();

    component.openMobileFilters();
    component.draftCategoryId.set('c1');
    component.applyMobileFilters();
    tick(50);
    expect(component.selectedCategoryId()).toBe('c1');
    expect(focusSpy).toHaveBeenCalled();

    component.onFilterDrawerHide();
    tick(50);
    expect(component.isMobileFilterOpen()).toBeFalse();
  }));

  it('should paginate, sync query params, navigate to product details, and quick add to cart', () => {
    component.onPageChange({ first: 12, rows: 12 });
    expect(window.scrollTo).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(
      [],
      jasmine.objectContaining({
        queryParams: jasmine.objectContaining({ first: '12' }),
        replaceUrl: true
      })
    );

    // Hydrating identical state from queryParams does not re-fetch
    const callsBefore = productServiceSpy.getProductsWithCount.calls.count();
    queryParams$.next({ first: '12' });
    expect(productServiceSpy.getProductsWithCount.calls.count()).toBe(callsBefore);

    // Hydrating new filter params restores state (and clamps invalid first)
    queryParams$.next({ q: 'pot', category: 'c1', price: '300-600', availability: 'in_stock', sort: 'price_asc', first: '-5' });
    expect(component.searchQuery()).toBe('pot');
    expect(component.selectedCategoryId()).toBe('c1');
    expect(component.selectedPriceRange()).toBe('300-600');
    expect(component.selectedAvailability()).toBe('in_stock');
    expect(component.sortOrder()).toBe('price_asc');
    expect(component.first()).toBe(0);

    component.selectedCategoryId.set(null);
    component.showProductDetails(sampleProducts[0]);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'clay-lamp'], { queryParams: { from: 'all-collections' } });

    component.selectedCategoryId.set('c1');
    component.showProductDetails(sampleProducts[1]);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p2'], { queryParams: { category: 'clay' } });

    component.selectedCategoryId.set('c2');
    component.showProductDetails(sampleProducts[1]);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p2'], { queryParams: { category: 'c2' } });

    component.selectedCategoryId.set('unknown');
    component.showProductDetails(sampleProducts[1]);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/products', 'p2'], { queryParams: { category: 'unknown' } });

    const ev = { stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
    component.quickAddToCart(sampleProducts[0], ev);
    expect(ev.stopPropagation).toHaveBeenCalled();
    expect(cartServiceSpy.addToCart).toHaveBeenCalledWith(sampleProducts[0]);

    cartServiceSpy.addToCart.calls.reset();
    component.quickAddToCart(sampleProducts[1]); // out of stock
    expect(cartServiceSpy.addToCart).not.toHaveBeenCalled();
  });
});
