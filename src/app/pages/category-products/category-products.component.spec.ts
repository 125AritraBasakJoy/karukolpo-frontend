import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CategoryProductsComponent } from './category-products.component';
import { CategoryService } from '../../core/services/category/category.service';
import { ProductService } from '../../core/services/product/product.service';
import { CartService } from '../../core/services/cart/cart.service';
import { Category } from '../../models/category.model';
import { Product } from '../../models/product.model';

describe('CategoryProductsComponent', () => {
  let component: CategoryProductsComponent;
  let fixture: ComponentFixture<CategoryProductsComponent>;
  let params$: BehaviorSubject<Record<string, string>>;
  let queryParams$: BehaviorSubject<Record<string, string>>;
  let categoryServiceSpy: jasmine.SpyObj<CategoryService>;
  let cartServiceSpy: jasmine.SpyObj<CartService>;
  let router: Router;
  let routerSpy: jasmine.Spy;
  let titleSpy: jasmine.SpyObj<Title>;
  let metaSpy: jasmine.SpyObj<Meta>;

  const sampleProducts: Product[] = [
    { id: 'p1', name: 'Alpha Lamp', description: 'Terracotta lamp', price: 200, effective_price: 200, isInStock: true, slug: 'alpha-lamp', created_at: '2026-01-01' } as any,
    { id: 'p2', name: 'Beta Idol', description: 'Clay idol', price: 450, isInStock: true, slug: 'beta-idol', created_at: '2026-01-03' } as any,
    { id: 'p3', name: 'Gamma Vase', price: 800, isInStock: false, created_at: '2026-01-02' } as any,
    { id: 'p4', name: 'Delta Decor', price: 1500, isInStock: true } as any,
    { id: 'p5', name: 'Epsilon Statue', price: 2500, isInStock: true } as any
  ];

  const sampleCategories: Category[] = [
    { id: 'cat-1', name: 'Protima', slug: 'protima', products: sampleProducts } as any,
    { id: 'cat-2', name: 'Clay Pots', slug: 'clay-pots' } as any
  ];

  beforeEach(async () => {
    params$ = new BehaviorSubject<Record<string, string>>({ id: 'protima' });
    queryParams$ = new BehaviorSubject<Record<string, string>>({});
    categoryServiceSpy = jasmine.createSpyObj('CategoryService', ['getCategoryById', 'getProductsByCategory'], {
      categories: signal(sampleCategories)
    });
    cartServiceSpy = jasmine.createSpyObj('CartService', ['addToCart']);
    titleSpy = jasmine.createSpyObj('Title', ['setTitle']);
    metaSpy = jasmine.createSpyObj('Meta', ['updateTag']);

    categoryServiceSpy.getCategoryById.and.returnValue(of(sampleCategories[0]));
    categoryServiceSpy.getProductsByCategory.and.returnValue(of(sampleProducts));

    await TestBed.configureTestingModule({
      imports: [CategoryProductsComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { params: params$.asObservable(), queryParams: queryParams$.asObservable() } },
        { provide: CategoryService, useValue: categoryServiceSpy },
        { provide: ProductService, useValue: { getImageUrl: (u: string) => u || '' } },
        { provide: CartService, useValue: cartServiceSpy },
        { provide: Title, useValue: titleSpy },
        { provide: Meta, useValue: metaSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    routerSpy = spyOn(router, 'navigate');
    spyOn(window, 'scrollTo');
    fixture = TestBed.createComponent(CategoryProductsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load category with embedded products and update SEO', () => {
    expect(component.category()?.id).toBe('cat-1');
    expect(component.rawProducts().length).toBe(5);
    expect(component.loading()).toBeFalse();
    expect(titleSpy.setTitle).toHaveBeenCalledWith('Protima | Karukolpo Handicrafts');
    expect(metaSpy.updateTag).toHaveBeenCalled();
  });

  it('should canonicalize URL when route id differs from category slug', () => {
    params$.next({ id: 'cat-1' });
    expect(routerSpy).toHaveBeenCalledWith(['/category', 'protima'], {
      replaceUrl: true,
      queryParamsHandling: 'preserve'
    });
  });

  it('should hydrate and sync filter state with query params', () => {
    queryParams$.next({ q: 'lamp', price: 'under-300', availability: 'in_stock', sort: 'price_asc', first: '12' });
    expect(component.searchQuery()).toBe('lamp');
    expect(component.selectedPriceRange()).toBe('under-300');
    expect(component.selectedAvailability()).toBe('in_stock');
    expect(component.sortOrder()).toBe('price_asc');
    expect(component.first()).toBe(12);

    queryParams$.next({ first: '-3' });
    expect(component.first()).toBe(0);
    expect(component.selectedPriceRange()).toBe('all');
    expect(component.selectedAvailability()).toBe('all');
    expect(component.sortOrder()).toBe('featured');

    component.onPageChange({ first: 12, rows: 12 });
    expect(routerSpy).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: jasmine.objectContaining({ first: '12' }),
      replaceUrl: true
    }));
  });

  it('should handle empty products, missing/404 categories, network errors, and retryLoad', () => {
    component.retryLoad(); // no-op before any load

    categoryServiceSpy.getCategoryById.and.returnValue(of({ id: 'cat-2', name: 'Clay', slug: 'clay-pots', products: [] } as any));
    component.loadCategoryAndProducts('clay-pots');
    expect(categoryServiceSpy.getProductsByCategory).toHaveBeenCalledWith('cat-2');

    categoryServiceSpy.getCategoryById.and.returnValue(of({ name: 'NoId', slug: 'no-id', products: [] } as any));
    component.loadCategoryAndProducts('no-id');
    expect(component.rawProducts()).toEqual([]);
    expect(component.loading()).toBeFalse();

    categoryServiceSpy.getCategoryById.and.returnValue(of(null as any));
    component.loadCategoryAndProducts('missing');
    expect(component.notFound()).toBeTrue();
    expect(component.loading()).toBeFalse();

    categoryServiceSpy.getCategoryById.and.returnValue(throwError(() => ({ status: 404 })));
    component.loadCategoryAndProducts('missing-404');
    expect(component.notFound()).toBeTrue();

    categoryServiceSpy.getCategoryById.and.returnValue(throwError(() => ({ status: 500 })));
    component.loadCategoryAndProducts('net-err');
    expect(component.loadError()).toBeTrue();

    categoryServiceSpy.getCategoryById.and.returnValue(of({ id: 'cat-3', name: 'Recovered', slug: 'recovered', products: [] } as any));
    categoryServiceSpy.getProductsByCategory.and.returnValue(of(null as any));
    component.retryLoad();
    expect(component.loadError()).toBeFalse();
    expect(component.rawProducts()).toEqual([]);

    categoryServiceSpy.getProductsByCategory.and.returnValue(throwError(() => new Error('fail')));
    component.loadCategoryAndProducts('net-err');
    expect(component.loading()).toBeFalse();
  });

  describe('with the list of categories already there', () => {
    const real = { id: '069b6fb3-1af8-771a-8000-000000000001', name: 'Mirror', slug: 'mirror' } as any;

    beforeEach(() => {
      (component.categories as any).set([{ id: '5', name: 'Example', slug: 'example' }, real]);
      categoryServiceSpy.getProductsByCategory.calls.reset();
    });

    it('asks for the products without waiting for the category, and only once', () => {
      const slow = new Subject<any>();
      categoryServiceSpy.getCategoryById.and.returnValue(slow);
      params$.next({ id: 'mirror' });
      expect(component.category()?.name).toBe('Mirror');
      expect(component.rawProducts().length).toBe(5);
      expect(component.loading()).toBeFalse();
      slow.next({ ...real, products: [] });
      expect(categoryServiceSpy.getProductsByCategory).toHaveBeenCalledOnceWith(real.id);
      expect(titleSpy.setTitle).toHaveBeenCalledWith('Mirror | Karukolpo Handicrafts');
    });

    it('does not use the ids of the built-in examples', () => {
      categoryServiceSpy.getCategoryById.and.returnValue(new Subject<any>());
      params$.next({ id: 'example' });
      expect(categoryServiceSpy.getProductsByCategory).not.toHaveBeenCalled();
      expect(component.loading()).toBeTrue();
    });

    it('says "not found" for a deleted category, and keeps the products on another error', () => {
      categoryServiceSpy.getCategoryById.and.returnValue(throwError(() => ({ status: 500 })));
      component.loadCategoryAndProducts('mirror');
      expect(component.loadError()).toBeFalse();
      expect(component.rawProducts().length).toBe(5);
      categoryServiceSpy.getCategoryById.and.returnValue(throwError(() => ({ status: 404 })));
      component.loadCategoryAndProducts('mirror');
      expect(component.notFound()).toBeTrue();
    });
  });

  it('never shows an answer that arrives after the visitor has moved on', () => {
    const slow = new Subject<any>();
    categoryServiceSpy.getCategoryById.and.returnValue(slow);
    params$.next({ id: 'other' });
    categoryServiceSpy.getCategoryById.and.returnValue(of(sampleCategories[0]));
    params$.next({ id: 'protima' });
    slow.next({ id: 'cat-9', name: 'Other', slug: 'other', products: [] });
    expect(component.category()?.slug).toBe('protima');
    expect(component.rawProducts().length).toBe(5);
  });

  it('should ignore empty route id param', () => {
    const callsBefore = categoryServiceSpy.getCategoryById.calls.count();
    params$.next({});
    expect(categoryServiceSpy.getCategoryById.calls.count()).toBe(callsBefore);
  });

  it('should compute category subtitles for all branches', () => {
    component.category.set(null);
    expect(component.getCategorySubtitle()).toContain('Discover authentic handmade treasures');

    component.category.set({ name: 'Durga Protima' } as any);
    expect(component.getCategorySubtitle()).toContain('Sacred forms');

    component.category.set({ name: 'Clay Pot' } as any);
    expect(component.getCategorySubtitle()).toContain('Timeless terracotta');

    component.category.set({ name: 'Home Decor' } as any);
    expect(component.getCategorySubtitle()).toContain('Adorn your living spaces');

    component.category.set({ name: 'Bamboo Basket' } as any);
    expect(component.getCategorySubtitle()).toContain('Bamboo Basket');
  });

  it('should filter by search, price ranges, availability, and sort', () => {
    component.onSearchInput('idol');
    expect(component.filteredProducts().map(p => p.id)).toEqual(['p2']);

    component.onSearchInput('terracotta');
    expect(component.filteredProducts().map(p => p.id)).toEqual(['p1']);
    component.onSearchInput('');

    component.onPriceRangeChange('under-300');
    expect(component.filteredProducts().map(p => p.id)).toEqual(['p1']);

    component.onPriceRangeChange('300-600');
    expect(component.filteredProducts().map(p => p.id)).toEqual(['p2']);

    component.onPriceRangeChange('600-1000');
    expect(component.filteredProducts().map(p => p.id)).toEqual(['p3']);

    component.onPriceRangeChange('1000-2000');
    expect(component.filteredProducts().map(p => p.id)).toEqual(['p4']);

    component.onPriceRangeChange('2000-above');
    expect(component.filteredProducts().map(p => p.id)).toEqual(['p5']);

    component.onPriceRangeChange('unknown-range');
    expect(component.filteredProducts().length).toBe(5);
    component.onPriceRangeChange('all');

    component.setAvailability('in_stock');
    expect(component.filteredProducts().length).toBe(4);
    component.setAvailability('all');

    component.onSortChange('price_asc');
    expect(component.filteredProducts()[0].id).toBe('p1');

    component.onSortChange('price_desc');
    expect(component.filteredProducts()[0].id).toBe('p5');

    component.onSortChange('newest');
    expect(component.filteredProducts()[0].id).toBe('p2');

    // Newest when created_at missing
    component.rawProducts.set([{ id: 'x', name: 'X', price: 10, isInStock: true } as any, { id: 'y', name: 'Y', price: 20, isInStock: true } as any]);
    expect(component.filteredProducts().length).toBe(2);

    expect(component.activeDrawerFilterCount()).toBe(1);
    expect(component.hasActiveFilters()).toBeTrue();

    component.clearFilters();
    expect(component.hasActiveFilters()).toBeFalse();
    expect(component.activeDrawerFilterCount()).toBe(0);
  });

  it('should check isCategorySelected', () => {
    expect(component.isCategorySelected('cat-1')).toBeTrue();
    expect(component.isCategorySelected('cat-2')).toBeFalse();
    component.category.set(null);
    expect(component.isCategorySelected('cat-1')).toBeFalse();
  });

  it('should manage mobile filters drawer and navigation', () => {
    component.openMobileFilters();
    expect(component.isMobileFilterOpen()).toBeTrue();
    expect(component.draftCategoryId()).toBe('cat-1');

    component.draftPriceRange.set('under-300');
    component.applyMobileFilters();
    expect(component.selectedPriceRange()).toBe('under-300');
    expect(component.isMobileFilterOpen()).toBeFalse();

    // Navigate to another category by slug and fallback id
    component.draftCategoryId.set('cat-2');
    component.applyMobileFilters();
    expect(routerSpy).toHaveBeenCalledWith(['/category', 'clay-pots']);

    // Navigate to category where slug is empty (fallback to id)
    (component.categories as any).set([...component.categories(), { id: 'cat-3', name: 'No Slug', slug: '' } as any]);
    component.draftCategoryId.set('cat-3');
    component.applyMobileFilters();
    expect(routerSpy).toHaveBeenCalledWith(['/category', 'cat-3']);

    // activeDrawerFilterCount with all 3 filters active
    component.selectedPriceRange.set('under-300');
    component.selectedAvailability.set('in_stock');
    component.sortOrder.set('price-low');
    expect(component.activeDrawerFilterCount()).toBe(3);

    component.draftCategoryId.set('cat-unknown');
    component.applyMobileFilters();
    expect(routerSpy).toHaveBeenCalledWith(['/category', 'cat-unknown']);

    component.draftCategoryId.set(null);
    component.applyMobileFilters();
    expect(routerSpy).toHaveBeenCalledWith(['/all-products']);

    component.resetDraftFilters();
    expect(component.draftPriceRange()).toBe('all');

    component.category.set(null);
    component.openMobileFilters();
    component.resetDraftFilters();
    expect(component.draftCategoryId()).toBeNull();

    component.onFilterDrawerHide();
    expect(component.isMobileFilterOpen()).toBeFalse();
  });

  it('should paginate and navigate to product details and add to cart', () => {
    component.onPageChange({ first: 12, rows: 24 });
    expect(component.first()).toBe(12);
    expect(component.rows()).toBe(24);
    expect(component.pagedProducts()).toEqual([]);

    component.showProductDetails(sampleProducts[0]);
    expect(routerSpy).toHaveBeenCalledWith(['/products', 'alpha-lamp'], { queryParams: { category: 'protima' } });

    component.category.set({ id: 'cat-no-slug', name: 'No Slug', slug: '' } as any);
    component.showProductDetails(sampleProducts[0]);
    expect(routerSpy).toHaveBeenCalledWith(['/products', 'alpha-lamp'], { queryParams: { category: 'cat-no-slug' } });

    component.category.set(null);
    component.showProductDetails(sampleProducts[2]);
    expect(routerSpy).toHaveBeenCalledWith(['/products', 'p3'], { queryParams: undefined });

    const ev = { stopPropagation: jasmine.createSpy('stopPropagation') } as unknown as Event;
    component.quickAddToCart(ev, sampleProducts[0]);
    expect(ev.stopPropagation).toHaveBeenCalled();
    expect(cartServiceSpy.addToCart).toHaveBeenCalledWith(sampleProducts[0]);

    cartServiceSpy.addToCart.calls.reset();
    component.quickAddToCart(ev, sampleProducts[2]); // out of stock
    expect(cartServiceSpy.addToCart).not.toHaveBeenCalled();

    component.onCardAddToCart(sampleProducts[0]);
    expect(cartServiceSpy.addToCart).toHaveBeenCalledWith(sampleProducts[0]);

    cartServiceSpy.addToCart.calls.reset();
    component.onCardAddToCart(sampleProducts[2]);
    expect(cartServiceSpy.addToCart).not.toHaveBeenCalled();
  });
});
