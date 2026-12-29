import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { CategoryService } from './category.service';
import { CATEGORIES_API } from './category.api';
import { ApiService } from '../api/api.service';
import { ProductService } from '../product/product.service';

describe('CATEGORIES_API & CategoryService', () => {
  let apiSpy: jasmine.SpyObj<ApiService>;
  let productSpy: jasmine.SpyObj<ProductService>;

  function setup(platformId = 'browser', cachedValue?: string | null) {
    localStorage.clear();
    if (cachedValue !== undefined && cachedValue !== null) {
      localStorage.setItem('karukolpo_categories_cache', cachedValue);
    }

    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post', 'patch', 'delete']);
    apiSpy.get.and.returnValue(of([]));
    apiSpy.post.and.returnValue(of({ id: 10, name: 'New', slug: 'new' }));
    apiSpy.patch.and.returnValue(of({ id: 10, name: 'Updated', slug: 'updated' }));
    apiSpy.delete.and.returnValue(of(undefined));

    productSpy = jasmine.createSpyObj('ProductService', [
      'clearCache',
      'getAllProducts',
      'mapBackendToFrontend'
    ]);
    productSpy.getAllProducts.and.returnValue(of([]));
    productSpy.mapBackendToFrontend.and.callFake((p: any) => ({
      id: p.id,
      name: p.name || 'P',
      price: p.price || 10,
      isInStock: true
    } as any));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        CategoryService,
        { provide: ApiService, useValue: apiSpy },
        { provide: ProductService, useValue: productSpy },
        { provide: PLATFORM_ID, useValue: platformId }
      ]
    });
    return TestBed.inject(CategoryService);
  }

  afterEach(() => {
    localStorage.clear();
  });

  it('exposes CATEGORIES_API endpoints', () => {
    expect(CATEGORIES_API.BASE).toBe('categories');
    expect(CATEGORIES_API.LIST).toBe('categories');
    expect(CATEGORIES_API.CREATE).toBe('categories');
    expect(CATEGORIES_API.GET_BY_ID(5)).toBe('categories/5');
    expect(CATEGORIES_API.UPDATE('abc')).toBe('categories/abc');
    expect(CATEGORIES_API.DELETE(9)).toBe('categories/9');
  });

  it('loads cached categories on browser init, handles invalid cache JSON, and refreshes in background', () => {
    const validCache = JSON.stringify([{ id: '99', name: 'Zebra', slug: 'zebra' }]);
    const svc1 = setup('browser', validCache);
    expect(svc1.categories().length).toBe(0); // apiSpy.get returned [] in background refresh

    spyOn(console, 'warn');
    const svc2 = setup('browser', '{bad-json');
    expect(console.warn).toHaveBeenCalled();
    expect(svc2).toBeTruthy();

    // Empty array cache keeps defaults
    const svcEmpty = setup('browser', '[]');
    expect(svcEmpty.categories().length).toBe(0); // apiSpy.get returned [] in background refresh

    // No cache at all -> loadFromCache returns DEFAULT_CATEGORIES
    const svcNoCache = setup('browser');
    localStorage.removeItem('karukolpo_categories_cache');
    expect((svcNoCache as any).loadFromCache().length).toBe(6);

    // Background refresh error
    spyOn(console, 'error');
    apiSpy.get.and.returnValue(throwError(() => new Error('net')));
    svcNoCache.clearCache();
    expect(console.error).toHaveBeenCalled();
    expect(productSpy.clearCache).toHaveBeenCalled();
  });

  it('skips localStorage and background refresh on server platform (SSR)', () => {
    const svc = setup('server');
    expect(apiSpy.get).not.toHaveBeenCalled();
    expect((svc as any).loadFromCache().length).toBe(6);
    svc.clearCache();
    expect(productSpy.clearCache).toHaveBeenCalled();
  });

  it('sorts categories by preferred order and alphabetically for others', () => {
    const svc = setup('server');
    const sorted = svc.sortCategories([
      { id: '1', name: 'Zebra', slug: 'z' },
      { id: '2', name: 'Alpha', slug: 'a' },
      { id: '3', name: 'Sharee', slug: 's' },
      { id: '4', name: 'Protima', slug: 'p' },
      { id: '5', name: undefined as any, slug: 'u' },
      { id: '6', name: '', slug: 'e' }
    ]);
    expect(sorted.map(c => c.id)).toEqual(['4', '3', '5', '6', '2', '1']);
  });

  it('deduplicates concurrent getCategories requests', () => {
    const svc = setup('server');
    const subject = new Subject<any[]>();
    apiSpy.get.and.returnValue(subject.asObservable());

    const r1 = svc.getCategories();
    const r2 = svc.getCategories(0, 50);
    expect(r1).toBe(r2);

    let res1: any;
    let res2: any;
    r1.subscribe(v => (res1 = v));
    r2.subscribe(v => (res2 = v));
    subject.next([
      { id: 1, name: 'Protima', subcategories: [{ name: 'Sub', id: 2 }] },
      { id: null, name: 'NoId', subCategories: [{ name: 'Camel', id: 3 }] }
    ]);
    subject.complete();

    expect(res1.length).toBe(2);
    expect(res2.find((c: any) => c.id === '1').children[0].name).toBe('Sub');
    expect(res2.find((c: any) => c.id === '').children[0].name).toBe('Camel');
  });

  it('getCategoryById maps category and propagates errors', () => {
    const svc = setup('server');
    apiSpy.get.and.returnValue(of({ id: 7, name: 'Shora', children: [{ id: 8, name: 'Mini' }] }));
    let cat: any;
    svc.getCategoryById('7').subscribe(v => (cat = v));
    expect(cat.id).toBe('7');
    expect(cat.children[0].id).toBe('8');

    apiSpy.get.and.returnValue(throwError(() => ({ status: 404 })));
    let caught: any;
    svc.getCategoryById('404').subscribe({ error: err => (caught = err) });
    expect(caught.status).toBe(404);
  });

  it('addCategory, updateCategory, and deleteCategory call API and refresh cache', () => {
    const svc = setup('server');
    svc.addCategory({ id: '', name: 'Art', slug: '' }).subscribe();
    expect(apiSpy.post).toHaveBeenCalledWith('categories', { name: 'Art', slug: undefined });

    svc.updateCategory({ id: '5', name: 'Art 2', slug: 'art-2' }).subscribe();
    expect(apiSpy.patch).toHaveBeenCalledWith('categories/5', { name: 'Art 2', slug: 'art-2' });

    svc.updateCategory({ id: '5', name: 'Art 3', slug: '' }).subscribe();
    expect(apiSpy.patch).toHaveBeenCalledWith('categories/5', { name: 'Art 3', slug: undefined });

    svc.deleteCategory('5').subscribe();
    expect(apiSpy.delete).toHaveBeenCalledWith('categories/5');
  });

  it('getCategoryProducts handles real category ID, fallback, and uncategorized flows', () => {
    const svc = setup('server');

    // Real category with products
    apiSpy.get.and.returnValue(of({ id: 1, name: 'Protima', products: [{ id: 11, name: 'P1' }] }));
    let prods: any[] = [];
    svc.getCategoryProducts('1').subscribe(v => (prods = v));
    expect(prods.length).toBe(1);

    // Real category without products array
    apiSpy.get.and.returnValue(of({ id: 1, name: 'Protima' }));
    svc.getCategoryProducts('1').subscribe(v => (prods = v));
    expect(prods).toEqual([]);

    // Real category error fallback
    spyOn(console, 'warn');
    apiSpy.get.and.returnValue(throwError(() => new Error('fail')));
    productSpy.getAllProducts.and.returnValue(of([{ id: 22 } as any]));
    svc.getCategoryProducts('1').subscribe(v => (prods = v));
    expect(prods.length).toBe(1);

    // Uncategorized when categories already have products (including product with null id)
    apiSpy.get.and.returnValue(of([{ id: 1, name: 'C1', products: [{ id: 100 }, { id: null }] }]));
    productSpy.getAllProducts.and.returnValue(of([{ id: 100 } as any, { id: 200 } as any, { id: '' } as any]));
    svc.getCategoryProducts('uncategorized').subscribe(v => (prods = v));
    expect(prods.map(p => p.id)).toEqual([200, '']);

    // Uncategorized when categories are incomplete (one succeeds, one fails)
    apiSpy.get.and.callFake(((url: string) => {
      if (url.startsWith('categories?')) {
        return of([{ id: 1, name: 'C1' }, { id: 2, name: 'C2' }]);
      }
      if (url === 'categories/1') {
        return of({ id: 1, name: 'C1', products: [{ id: 100 }] });
      }
      return throwError(() => new Error('cat2 fail'));
    }) as any);
    productSpy.getAllProducts.and.returnValue(of([{ id: 100 } as any, { id: 300 } as any]));
    svc.getCategoryProducts('uncategorized').subscribe(v => (prods = v));
    expect(prods.map(p => p.id)).toEqual([300]);

    // Uncategorized outer error fallback
    spyOn(console, 'error');
    apiSpy.get.and.returnValue(throwError(() => new Error('boom')));
    productSpy.getAllProducts.and.returnValue(of([
      { id: 1, categoryId: '5' } as any,
      { id: 2, categoryId: '' } as any,
      { id: 3, categoryId: 'uncategorized' } as any,
      { id: 4, categoryId: '0' } as any
    ]));
    svc.getCategoryProducts('uncategorized').subscribe(v => (prods = v));
    expect(prods.map(p => p.id)).toEqual([2, 3, 4]);
  });

  it('delegates getProductsByCategory, removeProductFromCategory, and moveProductToCategory', () => {
    const svc = setup('server');
    svc.getProductsByCategory('3').subscribe();
    expect(productSpy.getAllProducts).toHaveBeenCalledWith('card', '3');

    svc.removeProductFromCategory('3', '9').subscribe();
    expect(apiSpy.delete).toHaveBeenCalledWith('products/9/categories/3');
    expect(productSpy.clearCache).toHaveBeenCalled();

    spyOn(console, 'error');
    apiSpy.delete.and.returnValue(throwError(() => new Error('del err')));
    svc.removeProductFromCategory('3', '9').subscribe({ error: () => {} });
    expect(console.error).toHaveBeenCalled();

    svc.moveProductToCategory('9', '3', '4').subscribe();
    expect(apiSpy.patch).toHaveBeenCalledWith('categories/3', {
      move_product_id: '9',
      to_category_id: '4'
    });
  });
});
