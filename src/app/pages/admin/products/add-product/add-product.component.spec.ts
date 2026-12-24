import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { AddProductComponent } from './add-product.component';
import { CategoryService, ProductService } from '../../../../core/services';
import { SlugService } from '../../../../core/services/slug/slug.service';

describe('AddProductComponent', () => {
  let component: AddProductComponent;
  let fixture: ComponentFixture<AddProductComponent>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let categoryServiceSpy: jasmine.SpyObj<CategoryService>;
  let slugServiceSpy: jasmine.SpyObj<SlugService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'previewDiscount',
      'addProduct',
      'updateInventory',
      'addMultipleCategoriesToProduct',
      'bulkUploadImages',
      'pollImageJob',
      'clearCache'
    ]);
    categoryServiceSpy = jasmine.createSpyObj('CategoryService', ['getCategories']);
    slugServiceSpy = jasmine.createSpyObj('SlugService', ['getSuggestion']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    categoryServiceSpy.getCategories.and.returnValue(of([{ id: 'c1', name: 'Clay' } as any]));
    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: 'clay-pot', available: true } as any));
    productServiceSpy.previewDiscount.and.returnValue(of({ price: '100', effective_price: '80', savings: '20', discount_percent: '20', is_active_now: true }));
    productServiceSpy.addProduct.and.returnValue(of({ id: 'p1' } as any));
    productServiceSpy.updateInventory.and.returnValue(of({}));
    productServiceSpy.addMultipleCategoriesToProduct.and.returnValue(of({}));
    productServiceSpy.bulkUploadImages.and.returnValue(of({ job_id: 'j1' } as any));
    productServiceSpy.pollImageJob.and.returnValue(of([] as any));

    await TestBed.configureTestingModule({
      imports: [AddProductComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProductService, useValue: productServiceSpy },
        { provide: CategoryService, useValue: categoryServiceSpy },
        { provide: SlugService, useValue: slugServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AddProductComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    component.ngOnDestroy();
  });

  it('should load categories and handle scroll listener', () => {
    expect(component.categories().length).toBe(1);
    expect(component.currentDate instanceof Date).toBeTrue();

    const hideOverlay = jasmine.createSpy('hideOverlay');
    component.calendars = [{ overlayVisible: true, hideOverlay }, { overlayVisible: false, hideOverlay }] as any;
    const contentDiv = document.createElement('div');
    contentDiv.classList.add('content-body');
    (component as any).scrollListener({ target: contentDiv } as any);
    expect(hideOverlay).toHaveBeenCalledTimes(1);

    (component as any).scrollListener({ target: document } as any);
    expect(hideOverlay).toHaveBeenCalledTimes(2);

    (component as any).scrollListener({ target: document.documentElement } as any);
    expect(hideOverlay).toHaveBeenCalledTimes(3);

    (component as any).scrollListener({ target: document.createElement('span') } as any);
    expect(hideOverlay).toHaveBeenCalledTimes(3);
  });

  it('should handle debounced slug suggestion and validation', fakeAsync(() => {
    component.onNameModelChange('Clay Pot');
    tick(450);
    expect(component.product.slug).toBe('clay-pot');

    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: '', available: true } as any));
    component.onNameModelChange('Clay Pot 2');
    tick(450);
    expect(component.product.slug).toBe('');

    slugServiceSpy.getSuggestion.and.returnValue(throwError(() => new Error('offline')));
    component.onNameModelChange('Folk Lamp');
    tick(450);
    expect(component.slugServerUnavailable()).toBeTrue();

    component.onNameModelChange('বাংলা');
    tick(450);
    expect(component.product.slug).toBe('');

    component.onNameModelChange('');
    tick(450);
    expect(component.product.slug).toBe('');

    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: 'custom-pot', available: true } as any));
    component.product.slug = 'custom-pot';
    component.onSlugInput();
    tick(450);
    expect(component.slugTouched).toBeTrue();

    // Name change while slugTouched is true skips API
    slugServiceSpy.getSuggestion.calls.reset();
    component.onNameModelChange('Ignored');
    tick(450);
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    // Slug error sets slugServerUnavailable
    slugServiceSpy.getSuggestion.and.returnValue(throwError(() => new Error('err')));
    component.product.slug = 'custom-pot-2';
    component.onSlugInput();
    tick(450);
    expect(component.slugServerUnavailable()).toBeTrue();

    // Invalid backend slug skips API
    slugServiceSpy.getSuggestion.calls.reset();
    component.product.slug = 'বাংলা';
    component.onSlugInput();
    tick(450);
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    component.product.slug = '';
    component.product.name = 'Pot';
    component.onSlugInput();
    tick(450);
    expect(component.slugTouched).toBeFalse();

    component.product.slug = '';
    component.product.name = '';
    component.onSlugInput();
    tick(450);

    // Emit null directly to slugInput$ to cover slug?.trim() || ''
    (component as any).slugInput$.next(null);
    tick(450);
  }));

  it('should handle discount preview', () => {
    component.product.discount_type = null;
    component.onDiscountTypeChange();
    expect(component.discountPreview()).toBeNull();

    component.product.price = 100;
    component.product.discount_type = 'FIXED';
    component.product.discount_value = 20;
    component.product.discount_starts_at = null;
    component.product.discount_ends_at = null;
    component.onDiscountTypeChange();

    component.product.discount_starts_at = new Date('2026-01-01');
    component.product.discount_ends_at = new Date('2026-02-01');
    component.onDiscountTypeChange();
    expect(component.discountPreview()).toEqual({ price: '100', effective_price: '80', savings: '20', discount_percent: '20', is_active_now: true });

    productServiceSpy.previewDiscount.and.returnValue(throwError(() => new Error('err')));
    component.updateDiscountPreview();
    expect(component.discountPreview()).toBeNull();
  });

  it('should handle main and additional image selection, validation, readFile, and removal', async () => {
    const validFile = new File(['abc'], 'pot.png', { type: 'image/png' });
    const badFile = new File(['abc'], 'doc.txt', { type: 'text/plain' });
    const bigFile = { name: 'big.png', type: 'image/png', size: 20 * 1024 * 1024 } as File;

    // Test real readFile
    const mockReader: any = { readAsDataURL: jasmine.createSpy('readAsDataURL'), onload: null, onerror: null, result: 'data:real' };
    spyOn(window as any, 'FileReader').and.returnValue(mockReader);
    const rfPromise = component.readFile(validFile);
    mockReader.onload();
    expect(await rfPromise).toBe('data:real');

    const rfErrPromise = component.readFile(validFile);
    mockReader.onerror(new Error('read err'));
    await expectAsync(rfErrPromise).toBeRejected();

    const readSpy = spyOn(component, 'readFile').and.returnValue(Promise.resolve('data:image/png;base64,abc'));

    const target = { files: [badFile], value: 'x' };
    component.onMainImageSelect({ target });
    expect(target.value).toBe('');

    component.onMainImageSelect({ target: { files: [], value: 'x' } });

    component.onMainImageSelect({ target: { files: [bigFile], value: 'x' } });
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'File Too Large' }));

    component.onMainImageSelect({ target: { files: [validFile], value: 'x' } });
    await Promise.resolve();
    expect(component.mainImagePreview).toBe('data:image/png;base64,abc');

    readSpy.and.returnValue(Promise.reject(new Error('fail')));
    component.onMainImageSelect({ target: { files: [validFile], value: 'x' } });
    await Promise.resolve();
    await Promise.resolve();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Image Error' }));

    component.removeMainImage();
    expect(component.selectedMainFile).toBeNull();

    readSpy.and.returnValue(Promise.resolve('data:image/png;base64,abc'));
    component.onAdditionalImageSelect({ target: { files: [], value: 'x' } });
    component.onAdditionalImageSelect({ target: { files: [validFile, badFile], value: 'x' } });
    await Promise.resolve();
    expect(component.galleryItems.length).toBe(1);
    component.removeAdditionalImage(component.galleryItems[0].id);
    expect(component.galleryItems.length).toBe(0);

    readSpy.and.returnValue(Promise.reject(new Error('fail')));
    component.onAdditionalImageSelect({ target: { files: [validFile], value: 'x' } });
    await Promise.resolve();
    await Promise.resolve();
    expect(component.galleryItems.length).toBe(0);

    component.galleryItems = [{ id: 'g1', file: validFile, preview: '' }];
    component.removeAdditionalImage(0);
    expect(component.galleryItems.length).toBe(0);
  });

  it('should validate steps and navigate wizard', fakeAsync(() => {
    const scrollIntoView = jasmine.createSpy('scrollIntoView');
    const mockBtn = { scrollIntoView };
    component.stepsTrackRef = {
      nativeElement: { querySelectorAll: () => [mockBtn, mockBtn, mockBtn] }
    } as any;

    // Step 1 failures
    expect(component.validateStep1()).toBeFalse();
    component.product.name = 'Pot';
    expect(component.validateStep1()).toBeFalse();
    component.product.price = 100;
    component.product.cost = -5;
    expect(component.validateStep1()).toBeFalse();
    component.product.cost = 50;

    component.product.discount_type = 'FIXED';
    component.product.discount_value = -1;
    expect(component.validateStep1()).toBeFalse();
    component.product.discount_value = 200;
    expect(component.validateStep1()).toBeFalse();
    component.product.discount_value = 20;
    component.product.discount_starts_at = new Date('2026-02-01');
    component.product.discount_ends_at = new Date('2026-01-01');
    expect(component.validateStep1()).toBeFalse();
    component.product.discount_ends_at = new Date('2026-03-01');

    component.galleryItems = [{ id: '1', file: new File([''], 'a.png'), preview: '' }];
    expect(component.validateStep1()).toBeFalse();
    component.galleryItems = [];

    expect(component.validateStep1()).toBeTrue();

    // Step 2 failures
    component.inventoryQuantity = null;
    expect(component.validateStep2()).toBeFalse();
    component.inventoryQuantity = -1;
    expect(component.validateStep2()).toBeFalse();
    component.inventoryQuantity = 5;
    expect(component.validateStep2()).toBeTrue();

    // Step navigation guards
    component.loading.set(true);
    component.onStepClick(2);
    component.goToStep(2);
    component.loading.set(false);

    component.onStepClick(1); // same step
    // Step 1 validation failure on onStepClick and goToStep
    const savedName = component.product.name;
    component.product.name = '';
    component.onStepClick(2);
    component.goToStep(2);
    expect(component.activeStep()).toBe(1);
    component.product.name = savedName;

    // Missing stepsTrackRef guard
    const savedRef = component.stepsTrackRef;
    component.stepsTrackRef = undefined as any;
    component.goToStep(2);
    tick(50);
    component.stepsTrackRef = savedRef;
    component.activeStep.set(1);

    component.goToStep(2);
    tick(50);
    expect(component.activeStep()).toBe(2);
    expect(scrollIntoView).toHaveBeenCalled();

    component.onStepClick(3);
    tick(50);
    expect(component.activeStep()).toBe(3);

    // onStepClick when step 2 fails
    component.activeStep.set(2);
    component.inventoryQuantity = -1;
    component.onStepClick(3);
    component.goToStep(3);
    expect(component.activeStep()).toBe(2);

    // onStepClick when step 1 fails after being on step 2
    component.inventoryQuantity = 5;
    component.product.name = '';
    component.onStepClick(3);
    tick(50);
    expect(component.activeStep()).toBe(1);
    component.product.name = 'Pot';

    component.createdProductId = 'p1';
    component.onStepClick(1);
    component.goToStep(1);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Save in Progress' }));
  }));

  it('should compute preview helpers and saveProduct (with images, job polling, without images/categories, and partial failure)', async () => {
    expect(component.getSelectedCategoryNames()).toEqual([]);
    component.selectedCategories = ['c1', 'c99'];
    expect(component.getSelectedCategoryNames()).toEqual(['Clay', 'Category c99']);

    expect(component.getEffectivePrice()).toBe(0);
    component.product.price = 100;
    expect(component.getEffectivePrice()).toBe(100);
    component.product.discount_type = 'FIXED';
    component.product.discount_value = 30;
    expect(component.getEffectivePrice()).toBe(70);

    // Loading guard
    component.loading.set(true);
    await component.saveProduct();
    component.loading.set(false);

    // Validation guards
    component.product.name = '';
    await component.saveProduct();
    expect(component.activeStep()).toBe(1);

    component.product.name = 'Clay Pot';
    component.inventoryQuantity = -1;
    await component.saveProduct();
    expect(component.activeStep()).toBe(2);

    // Save with images (including galleryItems), valid slug, cost=null, & categories
    component.inventoryQuantity = 5;
    component.product.slug = 'valid-slug';
    component.product.cost = null;
    component.product.discount_starts_at = new Date('2026-01-01');
    component.product.discount_ends_at = new Date('2026-02-01');
    component.selectedMainFile = new File(['a'], 'a.png', { type: 'image/png' });
    component.galleryItems = [{ id: 'g1', file: new File(['b'], 'b.png', { type: 'image/png' }), preview: '' }];

    await component.saveProduct();
    expect(productServiceSpy.addProduct).toHaveBeenCalled();
    expect(productServiceSpy.updateInventory).toHaveBeenCalledWith('p1', 5);
    expect(productServiceSpy.addMultipleCategoriesToProduct).toHaveBeenCalledWith('p1', ['c1', 'c99']);
    expect(productServiceSpy.bulkUploadImages).toHaveBeenCalled();
    expect(productServiceSpy.pollImageJob).toHaveBeenCalled();
    expect(component.activeStep()).toBe(1);

    // Save with non-ASCII slug, cost=25, without categories (null) & without main file
    component.product.name = 'Clay Pot 2';
    component.product.price = 100;
    component.product.cost = 25;
    component.product.slug = 'বাংলা';
    component.selectedCategories = null as any;
    component.selectedMainFile = null;
    await component.saveProduct();

    // Poll image job error
    component.product.name = 'Clay Pot 3';
    component.product.price = 100;
    component.selectedMainFile = new File(['a'], 'a.png', { type: 'image/png' });
    productServiceSpy.pollImageJob.and.returnValue(throwError(() => ({})));
    await component.saveProduct();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Image Processing' }));

    // Partial failure with selectedMainFile & null selectedCategories
    component.product.name = 'Pot 2';
    component.product.price = 100;
    component.selectedCategories = null as any;
    component.selectedMainFile = new File(['a'], 'a.png', { type: 'image/png' });
    productServiceSpy.updateInventory.and.returnValue(throwError(() => ({})));
    await component.saveProduct();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Save Failed' }));
  });

  it('should handle cancel with and without createdProductId', () => {
    component.loading.set(true);
    component.cancel();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
    component.loading.set(false);

    component.createdProductId = 'p1';
    spyOn(window, 'confirm').and.returnValue(false);
    component.cancel();
    expect(routerSpy.navigate).not.toHaveBeenCalled();

    (window.confirm as jasmine.Spy).and.returnValue(true);
    component.cancel();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard']);

    component.createdProductId = null;
    component.cancel();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard']);
  });

  it('should cover remaining defensive slug and selectedCategories branches', async () => {
    let reads = 0;
    const origProd = { ...component.product };
    Object.defineProperty(component.product, 'slug', {
      configurable: true,
      get: () => (++reads === 1 ? 'abc' : '')
    });
    component.onSlugInput();
    expect(component.slugTouched).toBeTrue();
    component.product = origProd;

    component.product.name = 'Pot';
    component.product.price = 100;
    component.selectedCategories = null as any;
    component.isCategoriesLinked = false;
    productServiceSpy.addProduct.and.returnValue(throwError(() => new Error('boom')));
    await component.saveProduct();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));

    // Also cover !isCategoriesLinked && selectedCategories.length > 0 in catch block
    component.product.name = 'Pot';
    component.product.price = 100;
    component.selectedCategories = ['c1'];
    component.isCategoriesLinked = false;
    component.createdProductId = 'p1';
    component.isInventorySaved = true;
    productServiceSpy.addMultipleCategoriesToProduct.and.returnValue(throwError(() => new Error('boom2')));
    await component.saveProduct();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({
      severity: 'error',
      detail: jasmine.stringMatching(/Categories/)
    }));
  });
});

describe('AddProductComponent (Server Platform)', () => {
  it('should skip browser listeners on server platform', async () => {
    await TestBed.configureTestingModule({
      imports: [AddProductComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProductService, useValue: {} },
        { provide: CategoryService, useValue: { getCategories: () => of([]) } },
        { provide: SlugService, useValue: {} },
        { provide: MessageService, useValue: { add: jasmine.createSpy('add') } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(AddProductComponent);
    fixture.detectChanges();
    (fixture.componentInstance as any).scrollActiveStepIntoView(1);
    expect(fixture.componentInstance.categories()).toEqual([]);
  });
});
