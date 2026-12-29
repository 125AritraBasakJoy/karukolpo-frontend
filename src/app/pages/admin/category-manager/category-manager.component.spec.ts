import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { CategoryManagerComponent } from './category-manager.component';
import { CategoryService, ProductService } from '../../../core/services';
import { SlugService } from '../../../core/services/slug/slug.service';
import { Category } from '../../../models/category.model';
import { Product } from '../../../models/product.model';

describe('CategoryManagerComponent', () => {
  let component: CategoryManagerComponent;
  let fixture: ComponentFixture<CategoryManagerComponent>;
  let categoryServiceSpy: jasmine.SpyObj<CategoryService>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let slugServiceSpy: jasmine.SpyObj<SlugService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let confirmationService: ConfirmationService;

  const cat1: Category = { id: 'c1', name: 'Protima', slug: 'protima', products: [{ id: 'p1', name: 'Durga' } as any] };
  const cat2: Category = { id: 'c2', name: 'Prodip', slug: 'prodip' };
  const prod1: Product = { id: 'p1', name: 'Durga', price: 500 } as any;
  const prod2: Product = { id: 'p2', name: 'Shankha', price: 300 } as any;

  beforeEach(async () => {
    categoryServiceSpy = jasmine.createSpyObj('CategoryService', [
      'getCategories',
      'deleteCategory',
      'getCategoryProducts',
      'removeProductFromCategory',
      'updateCategory',
      'addCategory',
      'clearCache'
    ]);
    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'getAllProducts',
      'listProductCategories',
      'updateProductCategories',
      'updateProduct',
      'clearCache'
    ]);
    slugServiceSpy = jasmine.createSpyObj('SlugService', ['getSuggestion']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    categoryServiceSpy.getCategories.and.returnValue(of([cat1, cat2]));
    categoryServiceSpy.deleteCategory.and.returnValue(of(void 0));
    categoryServiceSpy.getCategoryProducts.and.returnValue(of([prod1]));
    categoryServiceSpy.removeProductFromCategory.and.returnValue(of(void 0));
    categoryServiceSpy.updateCategory.and.returnValue(of(cat1));
    categoryServiceSpy.addCategory.and.returnValue(of(cat2));

    productServiceSpy.getAllProducts.and.returnValue(of([prod1]));
    productServiceSpy.listProductCategories.and.returnValue(of([{ id: 'c2' }]));
    productServiceSpy.updateProductCategories.and.returnValue(of({}));
    productServiceSpy.updateProduct.and.returnValue(of(prod1));

    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: 'protima', available: true } as any));

    await TestBed.configureTestingModule({
      imports: [CategoryManagerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: CategoryService, useValue: categoryServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: SlugService, useValue: slugServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    spyOn(window, 'scrollTo');
    fixture = TestBed.createComponent(CategoryManagerComponent);
    component = fixture.componentInstance;
    confirmationService = fixture.debugElement.injector.get(ConfirmationService);
    fixture.detectChanges();
  });

  it('should load categories with buffering and refresh', () => {
    component.loadCategories({ first: 0, rows: 2 });
    expect(component.categories().length).toBe(2);
    expect(component.totalRecords()).toBe(2);

    // Second call uses buffer (all 2 rows are in buffer)
    categoryServiceSpy.getCategories.calls.reset();
    component.loadCategories({ first: 0, rows: 2 });
    expect(categoryServiceSpy.getCategories).not.toHaveBeenCalled();

    // Call with no args / undefined first & rows (both with and without lastLazyLoadEvent)
    component.lastLazyLoadEvent = null;
    component.loadCategories();
    component.loadCategories({} as any);

    // Error path
    component.categoriesBuffer = [];
    categoryServiceSpy.getCategories.and.returnValue(throwError(() => new Error('err')));
    component.loadCategories({ first: 0, rows: 10 });
    expect(component.loading()).toBeFalse();

    // Full chunk sets totalRecords + 1 & refreshCategories without lastLazyLoadEvent
    component.lastLazyLoadEvent = null;
    const fullChunk = Array.from({ length: 100 }, (_, i) => ({ id: `c${i}`, name: `Cat ${i}` } as Category));
    categoryServiceSpy.getCategories.and.returnValue(of(fullChunk));
    component.refreshCategories();
    expect(component.totalRecords()).toBe(101);
  });

  it('should handle debounced slug suggestion and validation', fakeAsync(() => {
    component.openNew();
    component.categoryForm.get('name')!.setValue('Clay Pot');
    tick(450);
    expect(slugServiceSpy.getSuggestion).toHaveBeenCalledWith('category', { name: 'Clay Pot' });

    // Empty suggestion returned
    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: '', available: true } as any));
    component.categoryForm.get('name')!.setValue('Clay Art');
    tick(450);
    expect(component.categoryForm.get('slug')!.value).toBe('');

    // Error fallback uses slugifyLocal (ASCII and non-ASCII)
    slugServiceSpy.getSuggestion.and.returnValue(throwError(() => new Error('offline')));
    component.categoryForm.get('name')!.setValue('Folk Art');
    tick(450);
    expect(component.slugServerUnavailable()).toBeTrue();

    component.categoryForm.get('name')!.setValue('বাংলা');
    tick(450);
    expect(component.categoryForm.get('slug')!.value).toBe('');

    // Clear name resets slug
    component.categoryForm.get('name')!.setValue('');
    tick(450);
    expect(component.categoryForm.get('slug')!.value).toBe('');

    // Typing valid slug checks availability (success & error)
    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: 'folk-art', available: true } as any));
    component.categoryForm.get('slug')!.setValue('folk-art');
    tick(450);
    expect(component.slugTouched).toBeTrue();

    slugServiceSpy.getSuggestion.and.returnValue(throwError(() => new Error('offline')));
    component.categoryForm.get('slug')!.setValue('folk-art-2');
    tick(450);
    expect(component.slugServerUnavailable()).toBeTrue();

    // Name change while slugTouched is true skips API
    slugServiceSpy.getSuggestion.calls.reset();
    component.categoryForm.get('name')!.setValue('Ignored Name');
    tick(450);
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    // Invalid backend slug skips API
    component.categoryForm.get('slug')!.setValue('বাংলা');
    tick(450);
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    // Clearing slug restores auto-sync when name is present
    component.categoryForm.get('name')!.setValue('Terracotta', { emitEvent: false });
    component.categoryForm.get('slug')!.setValue('');
    tick(450);
    expect(component.slugTouched).toBeFalse();

    // Clearing slug when name is empty
    component.categoryForm.get('name')!.setValue('', { emitEvent: false });
    component.categoryForm.get('slug')!.setValue('abc');
    tick(450);
    component.categoryForm.get('slug')!.setValue('');
    tick(450);
    expect(component.slugTouched).toBeFalse();

    // Editing an existing category: name change does not touch slug; clearing slug passes excludeId
    slugServiceSpy.getSuggestion.calls.reset();
    component.editCategory({ id: 'c1', name: 'Clay', slug: 'clay' });
    expect(component.slugTouched).toBeTrue();
    component.categoryForm.get('name')!.setValue('Clay Updated');
    tick(450);
    expect(component.categoryForm.get('slug')!.value).toBe('clay');
    expect(slugServiceSpy.getSuggestion).not.toHaveBeenCalled();

    component.categoryForm.get('slug')!.setValue('');
    tick(450);
    expect(slugServiceSpy.getSuggestion).toHaveBeenCalledWith('category', { name: 'Clay Updated', excludeId: 'c1' });

    // Clearing slug when suggestion is empty or offline
    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: '', available: true } as any));
    component.categoryForm.get('slug')!.setValue('temp');
    tick(450);
    component.categoryForm.get('slug')!.setValue('');
    tick(450);
    expect(component.categoryForm.get('slug')!.value).toBe('');

    slugServiceSpy.getSuggestion.and.returnValue(throwError(() => new Error('offline')));
    component.categoryForm.get('slug')!.setValue('temp-2');
    tick(450);
    component.categoryForm.get('slug')!.setValue('');
    tick(450);
    expect(component.slugServerUnavailable()).toBeTrue();

    // Typing a new name while slugTouched is false passes excludeId
    slugServiceSpy.getSuggestion.and.returnValue(of({ suggestion: '', available: true } as any));
    component.categoryForm.get('name')!.setValue('Clay Renamed');
    tick(450);
    expect(slugServiceSpy.getSuggestion).toHaveBeenCalledWith('category', { name: 'Clay Renamed', excludeId: 'c1' });

    component.categoryForm.get('slug')!.setValue('clay-new');
    tick(450);
    expect(slugServiceSpy.getSuggestion).toHaveBeenCalledWith('category', { slug: 'clay-new', excludeId: 'c1' });
  }));

  it('should openNew, editCategory, hideDialog, and saveCategory (create, update, errors)', () => {
    component.openNew();
    expect(component.categoryDialog).toBeTrue();

    component.saveCategory(); // invalid form
    expect(categoryServiceSpy.addCategory).not.toHaveBeenCalled();

    // Create
    component.categoryForm.setValue({ name: 'Prodip', slug: 'prodip' });
    component.saveCategory();
    expect(categoryServiceSpy.addCategory).toHaveBeenCalled();

    categoryServiceSpy.addCategory.and.returnValue(throwError(() => ({ status: 401 })));
    component.openNew();
    component.categoryForm.setValue({ name: 'Prodip', slug: '' });
    component.saveCategory();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Authentication required.' }));

    categoryServiceSpy.addCategory.and.returnValue(throwError(() => ({ message: 'Bad' })));
    component.saveCategory();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Bad' }));

    categoryServiceSpy.addCategory.and.returnValue(throwError(() => ({})));
    component.saveCategory();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to create category' }));

    // Edit
    component.editCategory(cat1);
    expect(component.currentCategoryId).toBe('c1');
    component.saveCategory();
    expect(categoryServiceSpy.updateCategory).toHaveBeenCalled();

    categoryServiceSpy.updateCategory.and.returnValue(throwError(() => ({ status: 403 })));
    component.editCategory(cat1);
    component.saveCategory();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Authentication required.' }));

    categoryServiceSpy.updateCategory.and.returnValue(throwError(() => ({ message: 'Update fail' })));
    component.saveCategory();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Update fail' }));

    categoryServiceSpy.updateCategory.and.returnValue(throwError(() => ({})));
    component.saveCategory();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to update category' }));
  });

  it('should deleteCategory with confirmation (success & error)', () => {
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    component.deleteCategory(cat1);
    expect(categoryServiceSpy.deleteCategory).toHaveBeenCalledWith('c1');

    categoryServiceSpy.deleteCategory.and.returnValue(throwError(() => ({ message: 'Delete err' })));
    component.deleteCategory(cat1);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Delete err' }));
  });

  it('should viewProducts, viewUncategorizedProducts, and fallback on error', () => {
    component.viewProducts(cat1);
    expect(component.productsDialog).toBeTrue();
    expect(component.categoryProducts).toEqual([prod1]);

    // Null products returned when categoryProducts is empty
    categoryServiceSpy.getCategoryProducts.and.returnValue(of(null as any));
    component.viewProducts(cat2);
    expect(component.categoryProducts).toEqual([]);

    // Null products returned when categoryProducts already has items
    component.viewProducts(cat1);
    expect(component.categoryProducts).toEqual([prod1]);

    categoryServiceSpy.getCategoryProducts.and.returnValue(throwError(() => new Error('err')));
    component.viewProducts(cat2);
    expect(productServiceSpy.getAllProducts).toHaveBeenCalledWith('card', 'c2');

    // Fallback with null result and null viewingCategory
    component.viewingCategory = null;
    productServiceSpy.getAllProducts.and.returnValue(of(null as any));
    component.fetchProductsFallback('c2');
    expect(component.categoryProducts).toEqual([]);

    productServiceSpy.getAllProducts.and.returnValue(throwError(() => new Error('fallback err')));
    component.fetchProductsFallback('c2');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load products' }));

    categoryServiceSpy.getCategoryProducts.and.returnValue(of([prod1]));
    component.viewUncategorizedProducts();
    expect((component.viewingCategory as any)?.id).toBe('uncategorized');

    categoryServiceSpy.getCategoryProducts.and.returnValue(throwError(() => new Error('err')));
    component.viewUncategorizedProducts();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load products' }));
  });

  it('should removeProductFromCategory and moveProduct / confirmMove', () => {
    component.viewingCategory = null;
    component.removeProductFromCategory(prod1);

    component.viewingCategory = cat1;
    component.categoryProducts = [prod1, prod2];
    productServiceSpy.listProductCategories.and.returnValue(of([{ categoryId: 'c2' }, {}, 'c3']));
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    component.removeProductFromCategory(prod1);
    expect(categoryServiceSpy.removeProductFromCategory).toHaveBeenCalledWith('c1', 'p1');
    expect(component.categoryProducts).toEqual([prod2]);

    // Remove last item & sync error caught
    productServiceSpy.listProductCategories.and.returnValue(throwError(() => new Error('sync err')));
    component.removeProductFromCategory(prod2);
    expect(component.categoryProducts).toEqual([]);

    // Remove outer subscribe error (when catchError's console.warn throws)
    const warnSpy = spyOn(console, 'warn').and.callFake(() => { throw new Error('outer err'); });
    categoryServiceSpy.removeProductFromCategory.and.returnValue(throwError(() => new Error('inner')));
    component.removeProductFromCategory(prod1);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'outer err' }));

    warnSpy.and.callFake(() => { throw {}; });
    component.removeProductFromCategory(prod1);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to remove product' }));
    warnSpy.and.callThrough();
    categoryServiceSpy.removeProductFromCategory.and.returnValue(of(void 0));

    // confirmMove guard
    component.selectedProductForMove = null;
    component.confirmMove();

    component.categories.set([cat1, cat2]);
    component.viewingCategory = cat1;
    component.moveProduct(prod1);
    expect(component.moveDialog).toBeTrue();
    expect(component.otherCategories.length).toBe(1);

    component.targetCategoryIds = ['c2'];
    productServiceSpy.listProductCategories.and.returnValue(of([{ id: 'c2' }]));
    component.confirmMove();
    expect(productServiceSpy.updateProductCategories).toHaveBeenCalledWith('p1', ['c2']);
    expect(component.moveDialog).toBeFalse();

    // Empty categories list in step 3 sets categoryId = '0'
    component.selectedProductForMove = { ...prod1 };
    component.targetCategoryIds = ['c2'];
    component.viewingCategory = { id: 'uncategorized', name: 'Uncategorized', slug: 'uncategorized' };
    productServiceSpy.listProductCategories.and.returnValue(of([]));
    component.confirmMove();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Product assigned to Prodip' }));

    // Category without id uses targetIds[0]
    component.selectedProductForMove = { ...prod1 };
    component.targetCategoryIds = ['c2'];
    productServiceSpy.listProductCategories.and.returnValue(of([{}]));
    component.confirmMove();

    // Null categories list in step 3 covers categories || []
    component.selectedProductForMove = { ...prod1 };
    component.targetCategoryIds = ['c2'];
    productServiceSpy.listProductCategories.and.returnValue(of(null as any));
    component.confirmMove();

    // selectedProductForMove cleared before step 2 covers return of(null)
    component.selectedProductForMove = { ...prod1 };
    component.targetCategoryIds = ['c2'];
    productServiceSpy.updateProductCategories.and.callFake(() => {
      component.selectedProductForMove = null;
      return of({});
    });
    component.confirmMove();
    productServiceSpy.updateProductCategories.and.returnValue(of({}));

    // Direct finalizeMove with default isAssign and non-empty categoryProducts
    component.categoryProducts = [{ ...prod1 }, { ...prod2 }];
    component.finalizeMove('p1', 'Prodip');
    expect(component.categoryProducts.length).toBe(1);

    // Step 3 error caught
    component.selectedProductForMove = { ...prod1 };
    component.targetCategoryIds = ['c2'];
    productServiceSpy.listProductCategories.and.returnValue(throwError(() => new Error('step3')));
    component.confirmMove();

    // Error paths in confirmMove
    productServiceSpy.updateProductCategories.and.returnValue(throwError(() => ({ status: 401 })));
    component.selectedProductForMove = prod1;
    component.targetCategoryIds = ['c2'];
    component.confirmMove();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Authentication error. Please login again.' }));

    productServiceSpy.updateProductCategories.and.returnValue(throwError(() => ({ message: 'Move fail' })));
    component.confirmMove();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Move fail' }));

    productServiceSpy.updateProductCategories.and.returnValue(throwError(() => ({})));
    component.confirmMove();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to update product category' }));
  });

  it('should handle image error and trackByProductId', () => {
    component.handleImageError('');
    component.handleImageError('p1');
    expect(component.imageLoadError['p1']).toBeTrue();
    expect(component.trackByProductId(0, prod1)).toBe('p1');
  });
});
