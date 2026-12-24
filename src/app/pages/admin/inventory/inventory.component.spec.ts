import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { InventoryComponent } from './inventory.component';
import { ProductService } from '../../../core/services';
import { Product } from '../../../models/product.model';

describe('InventoryComponent', () => {
  let component: InventoryComponent;
  let fixture: ComponentFixture<InventoryComponent>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let confirmationService: ConfirmationService;

  const prod1: Product = {
    id: 'p1',
    name: 'মাটির প্রদীপ Clay Lamp',
    code: 'KL-01',
    description: 'Handcrafted',
    price: 250,
    effective_price: 200,
    stock: 15,
    isInStock: true,
    manualStockStatus: 'IN_STOCK'
  } as any;

  const prod2: Product = {
    id: 'p2',
    name: 'Brass Bell',
    price: 500,
    stock: 0,
    isInStock: false,
    manualStockStatus: 'OUT_OF_STOCK'
  } as any;

  const prod3: Product = {
    id: 'p3',
    name: 'Bamboo Basket',
    price: 150,
    stock: 3,
    isInStock: true
  } as any;

  beforeEach(async () => {
    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'getProducts',
      'getAllProducts',
      'clearCache',
      'updateInventory',
      'deleteProduct'
    ]);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    productServiceSpy.getProducts.and.returnValue(of([prod1, prod2]));
    productServiceSpy.getAllProducts.and.returnValue(of([prod1, prod2, prod3]));
    productServiceSpy.updateInventory.and.returnValue(of({}));
    productServiceSpy.deleteProduct.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [InventoryComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProductService, useValue: productServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryComponent);
    component = fixture.componentInstance;
    confirmationService = fixture.debugElement.injector.get(ConfirmationService);
    fixture.detectChanges();
  });

  it('should load products with buffering and handle full chunk & error', () => {
    component.loadProducts({ first: 0, rows: 2 });
    expect(component.products().length).toBe(2);
    expect(component.totalRecords()).toBe(2);

    // Cached buffer hit (all 2 rows are in buffer)
    productServiceSpy.getProducts.calls.reset();
    component.loadProducts({ first: 0, rows: 2 });
    expect(productServiceSpy.getProducts).not.toHaveBeenCalled();

    // No args & empty event (both with and without lastLazyLoadEvent)
    component.lastLazyLoadEvent = null;
    component.loadProducts();
    component.loadProducts({} as any);

    // Error path
    component.productsBuffer = [];
    productServiceSpy.getProducts.and.returnValue(throwError(() => new Error('err')));
    component.loadProducts({ first: 0, rows: 10 });
    expect(component.loading()).toBeFalse();

    // Full chunk sets totalRecords + 1 & refreshProducts without lastLazyLoadEvent
    component.lastLazyLoadEvent = null;
    const fullChunk = Array.from({ length: 100 }, (_, i) => ({ id: `p${i}`, name: `P${i}` } as Product));
    productServiceSpy.getProducts.and.returnValue(of(fullChunk));
    component.refreshProducts();
    expect(component.totalRecords()).toBe(101);
  });

  it('should perform bilingual search (English, Bangla, digits, stock keywords) with debounce and error fallback', fakeAsync(() => {
    component.searchQuery.set('২৫০'); // Bangla digits for 250
    component.onSearch(false);
    tick(250);
    expect(component.isSearching()).toBeTrue();
    expect(component.filteredProducts.map(p => p.id)).toEqual(['p1']);

    // Paginate while searching
    component.loadProducts({ first: 0, rows: 1 });
    expect(component.products().length).toBe(1);

    // Immediate search with out of stock keyword (cancels previous timer if any)
    component.onSearch(false);
    component.searchQuery.set('স্টক আউট');
    component.onSearch(true);
    expect(component.filteredProducts.map(p => p.id)).toEqual(['p2']);

    // Search matching prod3 without manualStockStatus
    component.searchQuery.set('bamboo');
    component.onSearch(true);
    expect(component.filteredProducts.map(p => p.id)).toEqual(['p3']);

    // Search with products having manualStockStatus undefined, isInStock false, stock > 0 and stock undefined
    component.allProductsCache = [
      { id: 'p4', name: 'Item4', isInStock: false, stock: 5 } as any,
      { id: 'p5', name: 'Item5', isInStock: false, stock: undefined } as any
    ];
    component.lastLazyLoadEvent = null;
    component.searchQuery.set('item4');
    component.onSearch(); // default immediate=false
    tick(250);
    expect(component.filteredProducts.map(p => p.id)).toEqual(['p4']);

    // Direct applySearchFilter with empty / whitespace query
    (component as any).applySearchFilter('');
    (component as any).applySearchFilter('   ');

    // clearSearch with lastLazyLoadEvent present
    component.lastLazyLoadEvent = { first: 0, rows: 10 };
    component.clearSearch();

    // Error fallback uses productsBuffer
    component.allProductsCache = [];
    component.productsBuffer = [prod1];
    productServiceSpy.getAllProducts.and.returnValue(throwError(() => new Error('err')));
    component.searchQuery.set('clay');
    component.onSearch(true);
    expect(component.filteredProducts.map(p => p.id)).toEqual(['p1']);

    // Empty query clears search (with and without lastLazyLoadEvent)
    component.lastLazyLoadEvent = null;
    component.searchQuery.set('   ');
    component.onSearch(true);
    expect(component.isSearching()).toBeFalse();
  }));

  it('should refreshProducts while searching', () => {
    component.isSearching.set(true);
    component.searchQuery.set('brass');
    component.refreshProducts();
    expect(productServiceSpy.getAllProducts).toHaveBeenCalledWith('full');
  });

  it('should editProduct, manageInventory, saveInventoryUpdate, closeInventoryDialog', () => {
    component.editProduct(prod1);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/inventory/edit', 'p1']);

    component.saveInventoryUpdate(); // no selectedProduct

    component.manageInventory({ ...prod1, stock: undefined } as any);
    expect(component.inventoryForm.stock).toBe(0);

    component.manageInventory(prod1);
    expect(component.inventoryDialogVisible).toBeTrue();
    expect(component.inventoryForm.stock).toBe(15);

    component.inventoryForm.stock = 20;
    component.saveInventoryUpdate();
    expect(productServiceSpy.updateInventory).toHaveBeenCalledWith('p1', 20);
    expect(component.inventoryDialogVisible).toBeFalse();

    component.selectedProduct = prod1;
    productServiceSpy.updateInventory.and.returnValue(throwError(() => new Error('fail')));
    component.saveInventoryUpdate();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to update inventory' }));

    component.closeInventoryDialog();
    expect(component.selectedProduct).toBeNull();
  });

  it('should deleteProduct with confirmation and check isImagePrimary', () => {
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    component.deleteProduct(prod1);
    expect(productServiceSpy.deleteProduct).toHaveBeenCalledWith('p1');

    productServiceSpy.deleteProduct.and.returnValue(throwError(() => ({ message: 'Del err' })));
    component.deleteProduct(prod1);
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Del err' }));

    expect(component.isImagePrimary({ is_primary: true } as any)).toBeTrue();
    expect(component.isImagePrimary({ is_primary: false } as any)).toBeFalse();
  });
});

describe('InventoryComponent (Server Platform)', () => {
  it('should skip loadProducts on non-browser platform', async () => {
    const productSpy = jasmine.createSpyObj('ProductService', ['getProducts']);
    await TestBed.configureTestingModule({
      imports: [InventoryComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProductService, useValue: productSpy },
        { provide: MessageService, useValue: { add: jasmine.createSpy('add') } },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(InventoryComponent);
    fixture.detectChanges();
    fixture.componentInstance.loadProducts({ first: 0, rows: 10 });
    expect(productSpy.getProducts).not.toHaveBeenCalled();
  });
});
