import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { ProductService } from './product.service';
import { PRODUCTS_API } from './product.api';
import { ApiService } from '../api/api.service';
import { Product, ProductImage } from '../../../models/product.model';

describe('PRODUCTS_API & ProductService', () => {
  let service: ProductService;
  let apiSpy: jasmine.SpyObj<ApiService>;

  function createService(platformId = 'browser') {
    apiSpy = jasmine.createSpyObj('ApiService', [
      'get',
      'getResponse',
      'post',
      'put',
      'patch',
      'delete'
    ]);
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        ProductService,
        { provide: ApiService, useValue: apiSpy },
        { provide: PLATFORM_ID, useValue: platformId }
      ]
    });
    return TestBed.inject(ProductService);
  }

  beforeEach(() => {
    service = createService('browser');
  });

  it('exposes PRODUCTS_API endpoints', () => {
    expect(PRODUCTS_API.BASE).toBe('products');
    expect(PRODUCTS_API.LIST).toBe('products');
    expect(PRODUCTS_API.CREATE).toBe('products');
    expect(PRODUCTS_API.GET_BY_ID('1')).toBe('products/1');
    expect(PRODUCTS_API.RELATED('r1')).toBe('products/r1/related?limit=8');
    expect(PRODUCTS_API.RELATED('r1', 4)).toBe('products/r1/related?limit=4');
    expect(PRODUCTS_API.FBT('r1')).toBe('products/r1/frequently-bought-together?limit=3');
    expect(PRODUCTS_API.FBT('r1', 5)).toBe('products/r1/frequently-bought-together?limit=5');
    expect(PRODUCTS_API.RELATED_PINS('1')).toBe('admin/products/1/related-pins');
    expect(PRODUCTS_API.UPDATE('1')).toBe('products/1');
    expect(PRODUCTS_API.DELETE('1')).toBe('products/1');
    expect(PRODUCTS_API.LIST_CATEGORIES('1')).toBe('products/1/categories');
    expect(PRODUCTS_API.ADD_CATEGORY('1', '2')).toBe('products/1/categories/2');
    expect(PRODUCTS_API.REMOVE_CATEGORY('1', '2')).toBe('products/1/categories/2');
    expect(PRODUCTS_API.ADD_MULTIPLE_CATEGORIES('1')).toBe('products/1/categories');
    expect(PRODUCTS_API.UPDATE_CATEGORIES('1')).toBe('products/1/categories');
    expect(PRODUCTS_API.GET_INVENTORY('1')).toBe('products/1/inventory');
    expect(PRODUCTS_API.UPDATE_INVENTORY('1')).toBe('products/1/inventory');
    expect(PRODUCTS_API.ADD_IMAGE('1')).toBe('products/1/images');
    expect(PRODUCTS_API.BULK_UPLOAD_IMAGES('1')).toBe('products/1/images/bulk');
    expect(PRODUCTS_API.BATCH_UPDATE_IMAGES('1')).toBe('products/1/images/batch');
    expect(PRODUCTS_API.GET_IMAGE_UPLOAD_JOB('1', 'j1')).toBe('products/1/images/jobs/j1');
    expect(PRODUCTS_API.REMOVE_IMAGE('1', 'i1')).toBe('products/1/images/i1');
    expect(PRODUCTS_API.SET_PRIMARY_IMAGE('1', 'i1')).toBe('products/1/images/i1/set-primary');
    expect(PRODUCTS_API.DISCOUNT_PREVIEW).toBe('products/discount/preview');
    expect(PRODUCTS_API.HOT_DEALS).toBe('products/hot-deals');
    expect(PRODUCTS_API.HOT_DEALS_DELETE('1')).toBe('products/hot-deals/1');
    expect(PRODUCTS_API.BEST_SELLERS).toBe('products/best-sellers');
    expect(PRODUCTS_API.BEST_SELLERS_DELETE('1')).toBe('products/best-sellers/1');
  });

  describe('ProductService image mapping', () => {
    const image = (id: string, is_primary = false): ProductImage => ({
      id, product_id: '1', is_primary,
      image_path: `${id}.jpg`,
      image_thumb: `${id}-thumb.jpg`,
      image_medium: `${id}-medium.jpg`,
      image_large: `${id}-large.jpg`
    });

    it('puts the primary image first in both gallery and thumbnail order without mutating input', () => {
      const images = [image('first'), image('primary', true), image('last')];
      const original = images.map(img => ({ ...img }));
      images.forEach(Object.freeze);
      Object.freeze(images);

      const product = service.mapBackendToFrontend({ images });
      expect(product.imageObjects).not.toBe(images);
      expect(product.imageObjects!.map(img => img.id)).toEqual(['primary', 'first', 'last']);
      expect(product.imageUrl).toBe(service.getImageUrl('primary-medium.jpg'));
      expect(product.images).toEqual(['primary', 'first', 'last'].map(id => service.getImageUrl(`${id}-large.jpg`)));
      expect(images).toEqual(original);
    });

    it('preserves backend order when no image is primary and handles variant/legacy fallbacks', () => {
      const images = [
        { ...image('medium'), image_large: '' },
        { ...image('thumb'), image_large: '', image_medium: '' },
        { ...image('path'), image_large: '', image_medium: '', image_thumb: '' },
        { ...image('large', true), image_medium: '', image_thumb: '' }
      ];
      const product = service.mapBackendToFrontend({ images });
      expect(product.imageUrl).toBe(service.getImageUrl('large-large.jpg'));

      // Primary image falling back to image_thumb and image_path
      const thumbPrimary = service.mapBackendToFrontend({
        images: [{ ...image('t', true), image_large: '', image_medium: '' }]
      });
      expect(thumbPrimary.imageUrl).toBe(service.getImageUrl('t-thumb.jpg'));

      const pathPrimary = service.mapBackendToFrontend({
        images: [{ ...image('p', true), image_large: '', image_medium: '', image_thumb: '' }]
      });
      expect(pathPrimary.imageUrl).toBe(service.getImageUrl('p.jpg'));

      const legacy = service.mapBackendToFrontend({ image: 'legacy.jpg' });
      expect(legacy.imageUrl).toBe(service.getImageUrl('legacy.jpg'));
      expect(service.mapBackendToFrontend({}).imageUrl).toBe(service.getImageUrl(undefined));
    });
  });

  it('handles getImageUrl prefixes and placeholders', () => {
    expect(service.getImageUrl(null)).toContain('data:image/svg+xml');
    expect(service.getImageUrl('https://cdn.example.com/a.jpg')).toBe('https://cdn.example.com/a.jpg');
    expect(service.getImageUrl('http://cdn.example.com/a.jpg')).toBe('http://cdn.example.com/a.jpg');
    expect(service.getImageUrl('data:image/png;base64,xx')).toBe('data:image/png;base64,xx');
    expect(service.getImageUrl('/uploads/a.jpg')).toContain('/uploads/a.jpg');
    expect(service.getImageUrl('assets/a.jpg')).toContain('/assets/a.jpg');
    expect(service.getImageUrl('a.jpg')).toContain('/uploads/a.jpg');
  });

  it('handles getProductsWithCount, getProducts caching/dedupe, and getAllProducts pagination', () => {
    apiSpy.getResponse.and.returnValue(of(new HttpResponse({
      body: [{ id: 1, name: 'P1', price: '100' }],
      headers: new HttpHeaders({ 'X-Total-Count': '1' })
    })));
    service.getProductsWithCount({
      skip: 0, limit: 10, q: ' pot ', categoryId: '2', minPrice: 10, maxPrice: 200, inStock: true, sort: 'newest', view: 'card'
    }).subscribe(res => expect(res.total).toBe(1));

    apiSpy.getResponse.and.returnValue(of(new HttpResponse({ body: null as any })));
    service.getProductsWithCount().subscribe(res => expect(res.total).toBe(0));

    // Object overload
    apiSpy.getResponse.and.returnValue(of(new HttpResponse({ body: [{ id: 2, price: 50 }] })));
    service.getProducts({ q: 'a' }).subscribe(items => expect(items.length).toBe(1));

    // Numeric overload with deduplication & caching
    const subj = new Subject<any[]>();
    apiSpy.get.and.returnValue(subj.asObservable());
    const p1 = service.getProducts(0, 100);
    const p2 = service.getProducts(0, 100);
    expect(p1).toBe(p2);
    p1.subscribe();
    subj.next([{ id: 3, price: 20 }]);
    subj.complete();

    // Cache hit
    service.getProducts(0, 100).subscribe(items => expect(items.length).toBe(1));
    expect(apiSpy.get).toHaveBeenCalledTimes(1);

    // categoryId + card view bypasses cache
    apiSpy.get.and.returnValue(of([{ id: 4, price: 30 }]));
    service.getProducts(0, 10, '5', false, 'card').subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith('products?skip=0&limit=10&category_id=5&view=card');

    // getAllProducts single-page (total <= 100) with default args
    apiSpy.getResponse.and.returnValue(
      of(new HttpResponse({ body: [{ id: 1, price: 10 }], headers: new HttpHeaders({ 'X-Total-Count': '1' }) }))
    );
    service.getAllProducts().subscribe(all => expect(all.length).toBe(1));

    // getAllProducts multi-page
    apiSpy.getResponse.and.returnValues(
      of(new HttpResponse({ body: [{ id: 1, price: 10 }], headers: new HttpHeaders({ 'X-Total-Count': '150' }) })),
      of(new HttpResponse({ body: [{ id: 2, price: 20 }], headers: new HttpHeaders({ 'X-Total-Count': '150' }) }))
    );
    service.getAllProducts('card', '9').subscribe(all => expect(all.length).toBe(2));

    // SSR does not cache getProducts
    const ssr = createService('server');
    apiSpy.get.and.returnValue(of([{ id: 1, price: 10 }]));
    ssr.getProducts(0, 10).subscribe();
    ssr.getProducts(0, 10).subscribe();
    expect(apiSpy.get).toHaveBeenCalledTimes(2);
  });

  it('handles getProductById, related, FBT, related pins, CRUD, inventory, and categories', () => {
    apiSpy.get.and.returnValue(of({ id: 10, name: 'Pot', price: 100 }));
    service.getProductById('slug-10').subscribe(p => expect(p?.id).toBe('10'));
    // Cache hit by slug and by product.id
    service.getProductById('slug-10').subscribe();
    service.getProductById('10').subscribe();
    expect(apiSpy.get).toHaveBeenCalledTimes(1);

    apiSpy.get.and.returnValue(throwError(() => ({ status: 404 })));
    let caught: any;
    service.getProductById('missing', true).subscribe({ error: err => (caught = err) });
    expect(caught.status).toBe(404);

    apiSpy.get.and.returnValue(of([{ id: 1, price: 10 }]));
    service.getRelatedProducts('r1').subscribe(list => expect(list.length).toBe(1));
    apiSpy.get.and.returnValue(of(null as any));
    service.getRelatedProducts('r1').subscribe(list => expect(list).toEqual([]));
    apiSpy.get.and.returnValue(throwError(() => new Error('err')));
    service.getRelatedProducts('r1').subscribe(list => expect(list).toEqual([]));

    apiSpy.get.and.returnValue(of([{ id: 2, price: 20 }]));
    service.getFrequentlyBoughtTogether('r1').subscribe(list => expect(list.length).toBe(1));
    apiSpy.get.and.returnValue(of(null as any));
    service.getFrequentlyBoughtTogether('r1').subscribe(list => expect(list).toEqual([]));
    apiSpy.get.and.returnValue(throwError(() => new Error('err')));
    service.getFrequentlyBoughtTogether('r1').subscribe(list => expect(list).toEqual([]));

    apiSpy.get.and.returnValue(of({ product_ids: ['1'], products: [{ id: 1, price: 10, is_active: true }] }));
    service.getRelatedPins('5').subscribe(r => expect(r.products.length).toBe(1));
    apiSpy.get.and.returnValue(of(null as any));
    service.getRelatedPins('5').subscribe(r => expect(r.product_ids).toEqual([]));

    apiSpy.put.and.returnValue(of({ product_ids: ['2'], products: [{ id: 2, price: 10, is_active: false }] }));
    service.updateRelatedPins('5', ['2']).subscribe(r => expect(r.products[0].is_active).toBeFalse());
    apiSpy.put.and.returnValue(of(null as any));
    service.updateRelatedPins('5', []).subscribe(r => expect(r.products).toEqual([]));

    const prod: Product = {
      id: '1',
      code: 'P-1',
      description: '',
      imageUrl: '',
      name: 'Pot',
      slug: 'new-slug',
      _originalSlug: 'old-slug',
      price: 100,
      cost: '50' as any,
      discount_type: 'percent',
      discount_value: 10,
      discount_starts_at: new Date(),
      discount_ends_at: 'invalid-date',
      isInStock: true
    };
    apiSpy.post.and.returnValue(of({ id: 1, price: 100 }));
    service.addProduct(prod).subscribe();

    apiSpy.patch.and.returnValue(of({ id: 1, price: 100 }));
    service.updateProduct({
      id: '1',
      code: 'P-1',
      description: '',
      imageUrl: '',
      name: 'Pot',
      price: 100,
      cost: 50,
      discount_type: 'percentage',
      discount_value: 10,
      isInStock: true
    }).subscribe();
    service.updateProduct({
      id: '1',
      code: 'P-1',
      description: '',
      imageUrl: '',
      name: 'Pot',
      price: 100,
      cost: 'bad' as any,
      discount_type: 'fixed',
      discount_value: 10,
      isInStock: true
    }).subscribe();

    apiSpy.delete.and.returnValue(of(undefined));
    service.deleteProduct('1').subscribe();

    apiSpy.get.and.returnValue(of({ product_id: '1', quantity: 5 }));
    service.getInventory('1').subscribe();
    service.updateInventory('1', 4).subscribe();

    service.addCategoryToProduct('1', '2').subscribe();
    service.removeCategoryFromProduct('1', '2').subscribe();
    service.addMultipleCategoriesToProduct('1', ['2', '3']).subscribe();
    service.updateProductCategories('1', ['2']).subscribe();

    apiSpy.get.and.returnValue(of([{ id: '2' }]));
    service.listProductCategories('1').subscribe();
    service.listProductCategories('1').subscribe(); // cache hit

    apiSpy.post.and.returnValue(of({ effective_price: '90' }));
    service.previewDiscount({ discount_type: 'fixed', discount_value: 10, price: 100 }).subscribe();

    service.reduceStock([{ product: { id: '1', stock: 5 } as any, quantity: 2 }]).subscribe();
    service.reduceStock([{ product: { id: '2' } as any, quantity: 1 }]).subscribe();
    service.restoreStock([{ product: { id: '1' } as any, quantity: 2 }]).subscribe();
  });

  it('handles image upload jobs, polling, and batch updates', fakeAsync(() => {
    const imgFile = new File(['x'], 'test.jpg', { type: 'image/jpeg' });
    apiSpy.post.and.returnValue(of({ job_id: 'j1' }));
    apiSpy.patch.and.returnValue(of({ job_id: 'j2' }));
    apiSpy.delete.and.returnValue(of(undefined));

    service.addImage('1', imgFile).subscribe();
    tick();
    expect(apiSpy.post).toHaveBeenCalledWith('products/1/images', jasmine.any(FormData));

    service.bulkUploadImages('1', imgFile, [imgFile]).subscribe();
    tick();
    expect(apiSpy.post).toHaveBeenCalledWith('products/1/images/bulk', jasmine.any(FormData));

    service.removeImage('1', 'img1').subscribe();
    service.setPrimaryImage('1', 'img1').subscribe();

    service.batchUpdateImages('1', 'p1', imgFile, [imgFile], ['d1']).subscribe();
    tick();
    service.batchUpdateImages('1').subscribe();
    tick();
    expect(apiSpy.patch).toHaveBeenCalledTimes(3);

    // pollImageJob: PENDING -> SUCCESS
    apiSpy.get.and.returnValues(
      of({ status: 'PENDING' }),
      of({ status: 'SUCCESS', images: [{ id: '1' }] })
    );
    let result: any;
    service.pollImageJob('1', 'j1').subscribe(r => (result = r));
    tick(1500);
    expect(result).toEqual([{ id: '1' }]);

    // pollImageJob: SUCCESS without images
    apiSpy.get.and.returnValue(of({ status: 'SUCCESS' }));
    service.pollImageJob('1', 'j1').subscribe(r => (result = r));
    expect(result).toEqual([]);

    // pollImageJob: FAILURE
    apiSpy.get.and.returnValue(of({ status: 'FAILURE', error: 'bad image' }));
    service.pollImageJob('1', 'j1').subscribe({ error: err => expect(err.message).toBe('bad image') });

    apiSpy.get.and.returnValue(of({ status: 'FAILURE' }));
    service.pollImageJob('1', 'j1').subscribe({ error: err => expect(err.message).toContain('Async image processing job failed') });

    // pollImageJob: >10 polls switches from FAST_MS (1500) to SLOW_MS (3000)
    const pendingList = Array.from({ length: 11 }, () => of({ status: 'PENDING' }));
    apiSpy.get.and.returnValues(...pendingList, of({ status: 'SUCCESS', images: [{ id: '99' }] }));
    service.pollImageJob('1', 'j2').subscribe(r => (result = r));
    for (let i = 0; i < 10; i++) tick(1500);
    tick(3000);
    expect(result).toEqual([{ id: '99' }]);

    // pollImageJob: deadline exceeded
    apiSpy.get.and.returnValue(of({ status: 'PENDING' }));
    service.pollImageJob('1', 'j1', -1).subscribe({ error: err => expect(err.message).toContain('still running') });
  }));

  it('handles hot deals, best sellers, and low stock products', () => {
    const subjHot = new Subject<any[]>();
    apiSpy.get.and.returnValue(subjHot.asObservable());
    const h1 = service.getHotDeals();
    const h2 = service.getHotDeals();
    expect(h1).toBe(h2);
    h1.subscribe();
    subjHot.next([{ id: 1, price: 10 }]);
    subjHot.complete();
    service.getHotDeals().subscribe(); // cache hit
    apiSpy.get.and.returnValue(of([{ id: 2, price: 20 }]));
    service.getHotDeals(true, 'card').subscribe();

    apiSpy.post.and.returnValue(of([{ id: 1, price: 10 }]));
    apiSpy.put.and.returnValue(of([{ id: 1, price: 10 }]));
    apiSpy.delete.and.returnValue(of(undefined));
    service.setHotDeals(['1']).subscribe();
    service.replaceHotDeals(['1']).subscribe();
    service.clearHotDeals().subscribe();
    service.removeFromHotDeals('1').subscribe();

    const subjBest = new Subject<any[]>();
    apiSpy.get.and.returnValue(subjBest.asObservable());
    const b1 = service.getBestSellers();
    const b2 = service.getBestSellers();
    expect(b1).toBe(b2);
    b1.subscribe();
    subjBest.next([{ id: 1, price: 10 }]);
    subjBest.complete();
    service.getBestSellers().subscribe(); // cache hit
    apiSpy.get.and.returnValue(of([{ id: 2, price: 20 }]));
    service.getBestSellers(true, 'card').subscribe();

    service.setBestSellers(['1']).subscribe();
    service.replaceBestSellers(['1']).subscribe();
    service.clearBestSellers().subscribe();
    service.removeFromBestSellers('1').subscribe();

    service.clearCache();
    apiSpy.get.and.returnValue(of([{ id: 1, stock: 2, price: 10 }, { id: 2, stock: 10, price: 10 }, { id: 3, price: 10 }]));
    service.getLowStockProducts().subscribe(low => expect(low.length).toBe(2));
  });

  it('covers mapBackendToFrontend stock, cost, discount windows, and decodeHtml', () => {
    const p1 = service.mapBackendToFrontend({
      id: 1,
      stock_status: 'instock',
      cost_price: '40',
      price: 100,
      discount_type: 'PERCENT',
      discount_value: '20',
      discount_starts_at: new Date(Date.now() - 10000).toISOString(),
      discount_ends_at: new Date(Date.now() + 10000).toISOString(),
      categories: [{ id: 5 }]
    });
    expect(p1.isInStock).toBeTrue();
    expect(p1.effective_price).toBe(80);
    expect(p1.cost).toBe(40);
    expect(p1.categoryId).toBe('5');

    const p2 = service.mapBackendToFrontend({
      id: 2,
      stock_status: 'outofstock',
      is_in_stock: true,
      price: 100,
      discount_type: 'fixed',
      discount_value: 15,
      discount_starts_at: new Date(Date.now() + 60000).toISOString()
    });
    expect(p2.isInStock).toBeTrue();
    expect(p2.has_active_discount).toBeFalse();

    const p3 = service.mapBackendToFrontend({
      id: 3,
      manual_stock_status: 'OUT_OF_STOCK',
      price: 100,
      discount_value: 10,
      discount_ends_at: new Date(Date.now() - 60000).toISOString()
    });
    expect(p3.isInStock).toBeFalse();

    const p4 = service.mapBackendToFrontend({
      id: 4,
      stock: 3,
      price: 100,
      effective_price: 85,
      discount_type: 'percentage',
      discount_value: 15
    });
    expect(p4.isInStock).toBeTrue();
    expect(p4.has_active_discount).toBeTrue();

    const p5 = service.mapBackendToFrontend({
      id: 5,
      price: 100,
      effective_price: 90,
      has_active_discount: false
    });
    expect(p5.has_active_discount).toBeFalse();

    // Numeric cost, active fixed discount without discount_type, and explicit discount_percent/savings
    const p6 = service.mapBackendToFrontend({
      id: 6,
      cost: 25,
      price: 100,
      discount_type: 'fixed',
      discount_value: 15,
      discount_percent: '15',
      savings: '15'
    });
    expect(p6.cost).toBe(25);
    expect(p6.effective_price).toBe(85);
    expect(p6.discount_percent).toBe(15);
    expect(p6.savings).toBe(15);

    const p7 = service.mapBackendToFrontend({
      id: 7,
      price: 100,
      discount_value: 10
    });
    expect(p7.effective_price).toBe(90);

    // mapFrontendToBackend without discount_type
    const payload = (service as any).mapFrontendToBackend({
      id: '1',
      name: 'N',
      price: 50,
      stock: 1,
      discount_type: null,
      discount_value: 10
    });
    expect(payload.discount_type).toBeNull();
    expect(payload.discount_value).toBeNull();

    // decodeHtml browser & SSR
    expect((service as any).decodeHtml('')).toBe('');
    expect((service as any).decodeHtml('&lt;b&gt;Hi&lt;/b&gt;')).toBe('<b>Hi</b>');
    spyOn(console, 'warn');
    spyOn(document, 'createElement').and.throwError('dom err');
    expect((service as any).decodeHtml('&amp;')).toBe('&amp;');
    expect(console.warn).toHaveBeenCalled();
    const ssr = createService('server');
    expect((ssr as any).decodeHtml('&quot;&amp;&lt;&gt;&#39;&nbsp;')).toBe('"&<>\' ');
  });
});
