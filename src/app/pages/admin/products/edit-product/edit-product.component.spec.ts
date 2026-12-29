import { PLATFORM_ID, signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { EditProductComponent } from './edit-product.component';
import { CategoryService, ProductService } from '../../../../core/services';
import { SlugService } from '../../../../core/services/slug/slug.service';
import { Product } from '../../../../models/product.model';

describe('EditProductComponent', () => {
  let component: EditProductComponent;
  let fixture: ComponentFixture<EditProductComponent>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let slugServiceSpy: jasmine.SpyObj<SlugService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let routeId: string | null = 'p1';

  const sampleProduct: Product = {
    id: 'p1',
    name: 'Clay Pot',
    slug: 'clay-pot',
    price: 200,
    stock: 10,
    discount_type: 'FIXED',
    discount_value: 10,
    discount_starts_at: '2026-01-01T00:00:00Z',
    discount_ends_at: '2026-02-01T00:00:00Z',
    imageUrl: 'pot.jpg',
    imageObjects: [
      { id: 'img1', is_primary: true, image_path: 'p1.jpg' },
      { id: 'img2', is_primary: false, image_medium: 'p2.jpg' },
      { id: 'img3', is_primary: false, image_large: 'p3.jpg' }
    ]
  } as any;

  beforeEach(async () => {
    routeId = 'p1';
    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'getProductById',
      'listProductCategories',
      'getRelatedPins',
      'updateRelatedPins',
      'getProductsWithCount',
      'previewDiscount',
      'updateProduct',
      'updateProductCategories',
      'removeImage',
      'batchUpdateImages',
      'pollImageJob',
      'setPrimaryImage',
      'clearCache'
    ]);
    slugServiceSpy = jasmine.createSpyObj('SlugService', ['getSuggestion']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    productServiceSpy.getProductById.and.returnValue(of(sampleProduct));
    productServiceSpy.listProductCategories.and.returnValue(of([{ id: 'c1' }]));
    productServiceSpy.getRelatedPins.and.returnValue(of({ product_ids: ['p2'], products: [{ id: 'p2', name: 'Lamp' } as any] }));
    productServiceSpy.updateRelatedPins.and.returnValue(of({ product_ids: [], products: [] }));
    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: [{ id: 'p3', name: 'Vase' } as any], total: 1 }));
    productServiceSpy.previewDiscount.and.returnValue(of({ price: '200', effective_price: '180', savings: '20', discount_percent: '10', is_active_now: true }));
    productServiceSpy.updateProduct.and.returnValue(of(sampleProduct));
    productServiceSpy.updateProductCategories.and.returnValue(of({}));
    productServiceSpy.removeImage.and.returnValue(of({}));
    productServiceSpy.batchUpdateImages.and.returnValue(of({ job_id: 'j1' }));
    productServiceSpy.pollImageJob.and.returnValue(of([{ id: 'img1', is_primary: true }]));
    productServiceSpy.setPrimaryImage.and.returnValue(of({}));
    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: 'clay-pot-2', available: true } as any));

    await TestBed.configureTestingModule({
      imports: [EditProductComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => routeId } } } },
        { provide: Router, useValue: routerSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: CategoryService, useValue: { categories: signal([{ id: 'c1', name: 'Clay' }]) } },
        { provide: SlugService, useValue: slugServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();
  });

  afterEach(() => {
    fixture?.destroy();
  });

  function createComp() {
    fixture = TestBed.createComponent(EditProductComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  it('should redirect if route id is missing', () => {
    routeId = null;
    createComp();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/inventory']);
  });

  it('should load product data, categories, pins, scroll listener, and handle load error', () => {
    createComp();
    expect(component.product()?.id).toBe('p1');
    expect(component.productForm.discount_type).toBe('FIXED');
    expect(component.selectedCategoryIds).toEqual(['c1']);
    expect(component.pinnedProducts().length).toBe(1);

    // Scroll listener
    const hideOverlay = jasmine.createSpy('hideOverlay');
    component.calendars = [{ overlayVisible: true, hideOverlay }, { overlayVisible: false, hideOverlay }] as any;
    const div = document.createElement('div');
    div.classList.add('content-body');
    (component as any).scrollListener({ target: div } as any);
    (component as any).scrollListener({ target: document } as any);
    expect(hideOverlay).toHaveBeenCalledTimes(2);

    // Null product, PERCENTAGE normalization, empty categories, pins error
    productServiceSpy.getProductById.and.returnValue(of(null as any));
    component.loadProductData();

    productServiceSpy.getProductById.and.returnValue(of({ id: 'p1', name: 'X', price: 100, discount_type: 'PERCENTAGE' } as any));
    productServiceSpy.listProductCategories.and.returnValue(of([]));
    productServiceSpy.getRelatedPins.and.returnValue(throwError(() => new Error('pins err')));
    component.loadProductData();
    expect(component.productForm.discount_type).toBe('PERCENT');
    expect(component.selectedCategoryIds).toEqual([]);

    // Primitive category ID and category fetch error
    productServiceSpy.getProductById.and.returnValue(of({ id: 'p1', name: 'X', price: 100, discount_type: null } as any));
    productServiceSpy.listProductCategories.and.returnValue(of(['c2' as any]));
    component.loadProductData();
    expect(component.selectedCategoryIds).toEqual(['c2']);

    productServiceSpy.listProductCategories.and.returnValue(throwError(() => new Error('cat err')));
    component.loadProductData();

    component.productId = null;
    component.loadProductData();
    component.loadRelatedPins();
    component.savePins();

    component.productId = 'p1';
    productServiceSpy.getProductById.and.returnValue(throwError(() => new Error('load err')));
    component.loadProductData();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/inventory']);
  });

  it('should handle slug input, name model change, discount preview, and formatDateForInput', fakeAsync(() => {
    createComp();
    // Existing product: changing name alone does not touch the slug
    component.onNameModelChange('New Clay Pot');
    tick(450);
    expect(component.productForm.slug).toBe('clay-pot');
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    // Clearing the slug restores auto-sync with product name and passes excludeId
    component.productForm.slug = '';
    component.onSlugInput();
    tick(450);
    expect(component.productForm.slug).toBe('clay-pot-2');
    expect(slugServiceSpy.getSuggestion).toHaveBeenCalledWith('product', { name: 'Clay Pot', excludeId: 'p1' });

    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: '', available: true } as any));
    component.onNameModelChange('Empty Sug');
    tick(450);
    expect(component.productForm.slug).toBe('');

    slugServiceSpy.getSuggestion.and.returnValue(throwError(() => new Error('offline')));
    component.onNameModelChange('Folk Lamp');
    tick(450);
    expect(component.slugServerUnavailable()).toBeTrue();

    component.onNameModelChange('বাংলা');
    tick(450);
    expect(component.productForm.slug).toBe('');

    component.onNameModelChange('');
    tick(450);
    expect(component.productForm.slug).toBe('');

    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: 'custom-slug', available: true } as any));
    component.productForm.slug = 'custom-slug';
    component.onSlugInput();
    tick(450);
    expect(component.slugTouched).toBeTrue();
    expect(component.slugChanged).toBeTrue();

    // Name change while slugTouched skips API
    slugServiceSpy.getSuggestion.calls.reset();
    component.onNameModelChange('Ignored');
    tick(450);
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    // Slug error sets slugServerUnavailable
    slugServiceSpy.getSuggestion.and.returnValue(throwError(() => new Error('err')));
    component.productForm.slug = 'custom-slug-2';
    component.onSlugInput();
    tick(450);
    expect(component.slugServerUnavailable()).toBeTrue();

    // Cover excludeId=undefined branch when productId is null
    component.productId = null;
    component.slugTouched = false;
    component.onNameModelChange('No Id Pot');
    tick(450);
    expect(slugServiceSpy.getSuggestion).toHaveBeenCalledWith('product', { name: 'No Id Pot', excludeId: undefined });
    component.productForm.slug = 'no-id-slug';
    component.onSlugInput();
    tick(450);
    expect(slugServiceSpy.getSuggestion).toHaveBeenCalledWith('product', { slug: 'no-id-slug', excludeId: undefined });
    component.productId = 'p1';

    // Invalid or same-as-original slug skips API
    slugServiceSpy.getSuggestion.calls.reset();
    component.productForm.slug = component.originalSlug;
    component.onSlugInput();
    tick(450);
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    component.productForm.slug = '';
    component.onSlugInput();
    tick(450);
    expect(component.slugTouched).toBeFalse();

    component.productForm.name = '';
    component.productForm.slug = '';
    component.onSlugInput();
    tick(450);

    // Discount preview error & missing fields
    productServiceSpy.previewDiscount.and.returnValue(throwError(() => new Error('disc err')));
    component.updateDiscountPreview();
    expect(component.discountPreview()).toBeNull();

    component.productForm.price = 0;
    component.updateDiscountPreview();
    expect(component.discountPreview()).toBeNull();

    expect(component.formatDateForInput(null)).toBeNull();
    expect(component.formatDateForInput(new Date())).toEqual(jasmine.any(Date));
    expect(component.formatDateForInput('invalid-date')).toBeNull();
    expect(component.currentDate instanceof Date).toBeTrue();
  }));

  it('should manage pinned products (search, add, remove, reorder, save)', fakeAsync(() => {
    createComp();
    component.onPinSearch({ filter: 'vase' });
    tick(300);
    expect(component.pinSearchResults().length).toBe(1);

    productServiceSpy.getProductsWithCount.and.returnValue(throwError(() => new Error('err')));
    component.onPinSearch({});
    tick(300);
    expect(component.pinSearchResults()).toEqual([]);

    // Guards: self/null/duplicate/limit
    component.addPin(null as any);
    component.addPin({ id: 'p1', name: 'Self' } as any);
    component.addPin({ id: 'p2', name: 'Lamp' } as any);
    component.addPin({ id: 'p3', name: 'Vase' } as any);
    expect(component.pinnedProducts().length).toBe(2);

    component.movePinUp(0); // no-op
    component.movePinUp(1);
    expect(component.pinnedProducts()[0].id).toBe('p3');
    component.movePinDown(1); // no-op
    component.movePinDown(0);
    expect(component.pinnedProducts()[0].id).toBe('p2');

    // Limit 8
    for (let i = 0; i < 6; i++) {
      component.addPin({ id: `x${i}`, name: `X${i}` } as any);
    }
    component.addPin({ id: 'x99', name: 'Overflow' } as any);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Limit Reached' }));

    component.removePin(1);
    component.savePins();
    expect(productServiceSpy.updateRelatedPins).toHaveBeenCalled();

    // Cover formatDateForInput catch block (line 269) & loadRelatedPins with null products & null dates in updateDiscountPreview
    expect(component.formatDateForInput({ [Symbol.toPrimitive]() { throw new Error('bad'); } } as any)).toBeNull();
    productServiceSpy.getRelatedPins.and.returnValue(of({ product_ids: [], products: null as any }));
    component.loadRelatedPins();
    component.productForm.discount_starts_at = null;
    component.productForm.discount_ends_at = null;
    component.updateDiscountPreview();

    // Cover document.documentElement in scrollListener & null slug in slugInput$ & null res.items / null productId in pinSearch
    const hideOverlay = jasmine.createSpy('hideOverlay');
    component.calendars = [{ overlayVisible: true, hideOverlay }] as any;
    (component as any).scrollListener({ target: document.documentElement } as any);
    expect(hideOverlay).toHaveBeenCalled();

    (component as any).slugInput$.next(null);
    tick(450);

    component.productId = null;
    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: null as any, total: 0 }));
    component.onPinSearch({ filter: 'x' });
    tick(300);
    component.productId = 'p1';

    productServiceSpy.updateRelatedPins.and.returnValue(of({ product_ids: [], products: null as any }));
    component.savePins();

    productServiceSpy.updateRelatedPins.and.returnValue(throwError(() => ({ error: { detail: 'Pin err' } })));
    component.savePins();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Pin err' }));

    productServiceSpy.updateRelatedPins.and.returnValue(throwError(() => ({})));
    component.savePins();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to save pins' }));
  }));

  it('should manage images (select main/additional, set primary, remove)', () => {
    createComp();
    const img1 = component.existingImages[0];
    const img2 = component.existingImages[1];
    const img3 = component.existingImages[2];
    expect(component.isImagePrimary(img1)).toBeTrue();

    component.setAsPrimary(img3);
    expect(component.mainImagePreview).toBe('p3.jpg');
    component.setAsPrimary({ id: 'img4' } as any);
    expect(component.mainImagePreview).toBeNull();

    component.setAsPrimary(img2);
    expect(component.isImagePrimary(img2)).toBeTrue();
    expect(component.isImagePrimary(img1)).toBeFalse();

    component.removeExistingImage(img2);
    expect(component.deletedImageIds).toEqual(['img2']);
    expect(component.newPrimaryImageId).toBeNull();

    const mockReader: any = { readAsDataURL: jasmine.createSpy('readAsDataURL'), onload: null };
    spyOn(window as any, 'FileReader').and.returnValue(mockReader);
    const file = new File(['a'], 'a.png', { type: 'image/png' });

    component.onMainImageSelected({ target: { files: [] } });
    component.onMainImageSelected({ files: [file] });
    mockReader.onload({ target: { result: 'data:main' } });
    expect(component.mainImagePreview).toBe('data:main');
    expect(component.isImagePrimary(img1)).toBeFalse();

    component.onAdditionalImagesSelected({ target: { files: [] } });
    component.onAdditionalImagesSelected({ files: [file] });
    mockReader.onload({ target: { result: 'data:add' } });
    expect(component.additionalImagesPreviews).toEqual(['data:add']);
    component.removeNewAdditionalImage(0);
    expect(component.additionalImagesPreviews).toEqual([]);
  });

  it('should validate and saveAndFinish across image modes and cancel', fakeAsync(() => {
    createComp();
    component.productForm.name = '';
    component.saveAndFinish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Product Name is required' }));

    component.productForm.name = 'Clay Pot';
    component.productForm.price = null as any;
    component.saveAndFinish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Price is required' }));

    // Single delete path
    component.productForm.price = 200;
    component.deletedImageIds = ['img2'];
    component.saveAndFinish();
    tick(1500);
    expect(productServiceSpy.removeImage).toHaveBeenCalledWith('p1', 'img2');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/inventory']);

    // Batch upload path + invalid slug kept + pollImageJob with primary image, non-primary image, empty & error
    component.deletedImageIds = ['img1', 'img2'];
    component.selectedMainImage = new File(['a'], 'a.png');
    component.selectedAdditionalImages = [new File(['b'], 'b.png')];
    component.productForm.slug = 'বাংলা';
    productServiceSpy.pollImageJob.and.returnValue(of([{ id: 'img1', is_primary: true } as any]));
    component.saveAndFinish();
    tick(1500);
    expect(productServiceSpy.batchUpdateImages).toHaveBeenCalled();
    expect(productServiceSpy.pollImageJob).toHaveBeenCalled();

    // pollImageJob with non-primary image + hasExistingPrimaryChange + no selectedMainImage
    component.deletedImageIds = ['img1', 'img2'];
    component.selectedMainImage = null;
    component.newPrimaryImageId = 'img2';
    component.initialPrimaryId = 'img1';
    productServiceSpy.pollImageJob.and.returnValue(of([{ id: 'img2', is_primary: false } as any]));
    component.saveAndFinish();
    tick(1500);

    // pollImageJob empty
    component.deletedImageIds = ['img1', 'img2'];
    component.selectedMainImage = new File(['a'], 'a.png');
    productServiceSpy.pollImageJob.and.returnValue(of([]));
    component.saveAndFinish();
    tick(1500);

    component.selectedMainImage = new File(['a'], 'a.png');
    productServiceSpy.pollImageJob.and.returnValue(throwError(() => ({})));
    component.saveAndFinish();
    tick(1500);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Image processing' }));

    // Set primary only path (without dates)
    component.productForm.discount_starts_at = null;
    component.productForm.discount_ends_at = null;
    component.selectedMainImage = null;
    component.selectedAdditionalImages = [];
    component.deletedImageIds = [];
    component.newPrimaryImageId = 'img2';
    component.saveAndFinish();
    tick(1500);
    expect(productServiceSpy.setPrimaryImage).toHaveBeenCalledWith('p1', 'img2');

    // Error paths
    productServiceSpy.updateProduct.and.returnValue(throwError(() => new Error('save fail')));
    component.saveAndFinish();
    flushMicrotasks();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'save fail' }));

    productServiceSpy.updateProduct.and.returnValue(throwError(() => ({})));
    component.saveAndFinish();
    flushMicrotasks();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to save product' }));

    component.cancel();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/inventory']);
  }));

  it('should cover remaining defensive slug fallback branches', fakeAsync(() => {
    createComp();
    let slugReads = 0;
    Object.defineProperty(component.productForm, 'slug', {
      configurable: true,
      get: () => (++slugReads === 1 ? 'abc' : '')
    });
    component.onSlugInput();
    expect(component.slugTouched).toBeTrue();

    let saveReads = 0;
    component.originalSlug = 'orig';
    Object.defineProperty(component.productForm, 'slug', {
      configurable: true,
      get: () => (++saveReads === 1 ? '' : 'invalid slug')
    });
    component.productForm.name = 'Pot';
    component.productForm.price = 100;
    productServiceSpy.updateProduct.and.returnValue(of({ id: 'p1' } as any));
    productServiceSpy.updateProductCategories.and.returnValue(of({}));
    component.saveAndFinish();
    flushMicrotasks();
    expect(productServiceSpy.updateProduct).toHaveBeenCalled();
  }));
});

describe('EditProductComponent (Server Platform)', () => {
  it('should skip browser scroll listener on server platform', async () => {
    const productSpy = jasmine.createSpyObj('ProductService', ['getProductById', 'listProductCategories', 'getRelatedPins', 'previewDiscount']);
    productSpy.getProductById.and.returnValue(of({ id: 'p1', name: 'Pot', price: 100 } as any));
    productSpy.listProductCategories.and.returnValue(of([]));
    productSpy.getRelatedPins.and.returnValue(of({ product_ids: [], products: [] }));

    await TestBed.configureTestingModule({
      imports: [EditProductComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => 'p1' } } } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: ProductService, useValue: productSpy },
        { provide: CategoryService, useValue: { categories: signal([]) } },
        { provide: SlugService, useValue: {} },
        { provide: MessageService, useValue: { add: jasmine.createSpy('add') } },
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(EditProductComponent);
    fixture.detectChanges();
    expect((fixture.componentInstance as any).scrollListener).toBeUndefined();
  });
});
