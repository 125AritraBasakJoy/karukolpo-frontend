import { signal } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { ComboWizardComponent } from './combo-wizard.component';
import { ComboService } from '../../../../core/services/combo/combo.service';
import { ProductService } from '../../../../core/services/product/product.service';
import { CategoryService } from '../../../../core/services/category/category.service';
import { Product } from '../../../../models/product.model';

describe('ComboWizardComponent', () => {
  let component: ComboWizardComponent;
  let fixture: ComponentFixture<ComboWizardComponent>;
  let comboServiceSpy: jasmine.SpyObj<ComboService>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let messageService: MessageService;
  let routeId: string | null = null;
  let prefillParam: string | null = null;

  const p1: Product = { id: 'p1', name: 'Pot', price: 200, effective_price: 200, stock: 5 } as any;
  const p2: Product = { id: 'p2', name: 'Lamp', price: 300, effective_price: 300, stock: 5 } as any;
  const p3: Product = { id: 'p3', name: 'Vase', price: 400, stock: 0 } as any;
  const p4: Product = { id: 'p4', name: 'Bowl' } as any;

  beforeEach(async () => {
    routeId = null;
    prefillParam = null;

    comboServiceSpy = jasmine.createSpyObj('ComboService', ['getAdminComboById', 'createAdminCombo', 'updateAdminCombo']);
    productServiceSpy = jasmine.createSpyObj('ProductService', ['getProductsWithCount', 'getProductById']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: [p1, p2], total: 2 }));
    productServiceSpy.getProductById.and.callFake((id: string) => of(id === 'p1' ? p1 : p2));
    comboServiceSpy.createAdminCombo.and.returnValue(of({ id: 'new-c' } as any));
    comboServiceSpy.updateAdminCombo.and.returnValue(of({ id: 'c1' } as any));

    await TestBed.configureTestingModule({
      imports: [ComboWizardComponent],
      providers: [
        provideNoopAnimations(),
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: {
              paramMap: { get: () => routeId },
              queryParamMap: { get: () => prefillParam }
            }
          }
        },
        { provide: Router, useValue: routerSpy },
        { provide: ComboService, useValue: comboServiceSpy },
        { provide: ProductService, useValue: productServiceSpy },
        { provide: CategoryService, useValue: { categories: signal([{ id: 'cat1', name: 'Clay' }]) } }
      ]
    }).compileComponents();

    spyOn(window, 'scrollTo');
  });

  function createComp() {
    fixture = TestBed.createComponent(ComboWizardComponent);
    component = fixture.componentInstance;
    messageService = fixture.debugElement.injector.get(MessageService);
    fixture.detectChanges();
  }

  it('should initialize in create mode with prefill, empty prefill, and debounced search', fakeAsync(() => {
    prefillParam = 'p1,p2';
    createComp();
    tick(300);
    expect(component.isEditMode()).toBeFalse();
    expect(component.productRows.length).toBe(2);
    expect(component.catalogSearchResults().length).toBe(2);
    expect(component.categories().length).toBe(1);

    // Search with filter & error fallback
    component.onProductSearch({ filter: 'pot' });
    tick(300);
    expect(productServiceSpy.getProductsWithCount).toHaveBeenCalledWith({ q: 'pot', view: 'card', limit: 20 });

    productServiceSpy.getProductsWithCount.and.returnValue(throwError(() => new Error('search err')));
    component.onProductSearch({});
    tick(300);
    expect(component.catalogSearchResults()).toEqual([]);

    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: null as any, total: 0 }));
    component.onProductSearch({ filter: 'x' });
    tick(300);
    expect(component.catalogSearchResults()).toEqual([]);

    // Prefill edge cases
    component.prefillFromSuggestion(',');
    productServiceSpy.getProductById.and.returnValue(throwError(() => new Error('err')));
    component.prefillFromSuggestion('p1');
  }));

  it('should initialize in edit mode for fixed and mix_and_match combos and handle error', () => {
    routeId = 'c1';
    comboServiceSpy.getAdminComboById.and.returnValue(of({
      id: 'c1',
      name: 'Mix Combo',
      description: 'Desc',
      kind: 'mix_and_match',
      slot_count: 3,
      pricing_type: 'percentage',
      pricing_value: '20',
      is_active: true,
      starts_at: '2026-01-01T00:00:00Z',
      ends_at: '2026-02-01T00:00:00Z',
      items: [{ product: p1, quantity: 1 }, { product: p2, quantity: 1 }]
    } as any));
    createComp();
    expect(component.isEditMode()).toBeTrue();
    expect(component.poolProducts.length).toBe(2);

    // Fixed mode loadExistingCombo with minimal fields
    comboServiceSpy.getAdminComboById.and.returnValue(of({
      id: 'c2',
      kind: 'fixed',
      pricing_type: 'fixed_price',
      pricing_value: 350,
      is_active: false,
      items: [{ product: p1 }]
    } as any));
    component.loadExistingCombo('c2');
    expect(component.isActive).toBeFalse();
    expect(component.productRows[0].quantity).toBe(1);

    comboServiceSpy.getAdminComboById.and.returnValue(throwError(() => ({ error: { detail: 'Load fail' } })));
    component.loadExistingCombo('c1');
    expect(component.loading()).toBeFalse();

    comboServiceSpy.getAdminComboById.and.returnValue(throwError(() => ({})));
    component.loadExistingCombo('c1');
    expect(component.loading()).toBeFalse();
  });

  it('should manage fixed rows and dropdown options', () => {
    createComp();
    component.catalogSearchResults.set([p1, p2]);
    component.productRows = [{ product: p3, quantity: 1 }, { product: p1, quantity: 1 }];

    const opts = component.getRowDropdownOptions(0);
    expect(opts[0].id).toBe('p3');
    expect(opts.find(o => o.id === 'p1')?.disabled).toBeTrue();

    component.addProductRow();
    expect(component.productRows.length).toBe(3);
    component.addProductRow();
    component.addProductRow();
    component.addProductRow(); // hits max 5 limit
    expect(component.productRows.length).toBe(5);

    component.removeProductRow(0);
    component.removeProductRow(0);
    component.removeProductRow(0);
    component.removeProductRow(0);
    component.removeProductRow(0); // hits min 1 limit
    expect(component.productRows.length).toBe(1);
  });

  it('should manage mix_and_match pool and category import', () => {
    createComp();
    component.catalogSearchResults.set([p1, p2]);
    expect(component.getPoolDropdownOptions().length).toBe(2);

    component.onPoolProductSelected({ value: null });
    component.onPoolProductSelected({ value: p1 });
    expect(component.poolProducts.length).toBe(1);
    expect(component.getPoolDropdownOptions().find(o => o.id === 'p1')?.disabled).toBeTrue();

    component.onPoolProductSelected({ value: { ...p1, disabled: true } });
    component.addPoolProduct(p1); // duplicate warn
    expect(component.poolProducts.length).toBe(1);

    // Max 50 check
    for (let i = 0; i < 49; i++) {
      component.poolProducts.push({ id: `x${i}`, name: `X${i}`, price: 10 } as any);
    }
    component.addPoolProduct(p2);
    expect(component.poolProducts.length).toBe(50);

    component.removePoolProduct(0);
    expect(component.poolProducts.length).toBe(49);

    // importCategoryProducts guard when no category selected
    component.selectedCategoryForPool = null;
    component.importCategoryProducts();

    component.poolProducts = [p1];
    component.selectedCategoryForPool = { id: 'cat1', name: 'Clay', slug: 'clay' };
    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: [p1, p2], total: 2 }));
    component.importCategoryProducts();
    expect(component.poolProducts.length).toBe(2);

    productServiceSpy.getProductsWithCount.and.returnValue(of({ items: null as any, total: 0 }));
    component.importCategoryProducts();

    productServiceSpy.getProductsWithCount.and.returnValue(throwError(() => new Error('err')));
    component.importCategoryProducts();
    expect(component.categoryImportLoading).toBeFalse();
  });

  it('should compute pricing previews across fixed/mix_and_match and all pricing types', () => {
    createComp();
    component.kind = 'fixed';
    component.productRows = [{ product: null, quantity: 1 }, { product: p1, quantity: 1 }, { product: p2, quantity: 1 }, { product: p4, quantity: 1 }];
    expect(component.previewListTotal).toBe(500);
    expect(component.totalUnitsInSet).toBe(4);

    component.pricingType = 'fixed_price';
    component.pricingValue = 400;
    expect(component.previewComboPrice).toBe(400);
    expect(component.previewSavings).toBe(100);
    expect(component.previewSavingsPercent).toBe(20);
    expect(component.isAValidSaving).toBeTrue();

    component.pricingType = 'percentage';
    component.pricingValue = 10;
    expect(component.previewComboPrice).toBe(450);

    component.pricingType = 'cheapest_free';
    component.pricingValue = 0;
    expect(component.previewComboPrice).toBe(500);

    component.pricingType = 'unknown' as any;
    expect(component.previewComboPrice).toBe(500);

    // Mix and match with empty pool and populated pool (stock null, stock 0, price undefined, slotCount > total stock)
    component.kind = 'mix_and_match';
    component.poolProducts = [];
    expect(component.previewListTotal).toBe(0);
    expect(component.previewSavingsPercent).toBe(0);

    component.slotCount = 25;
    component.poolProducts = [p4, p3, p1, p2];
    component.pricingType = 'cheapest_free';
    component.pricingValue = 1;
    expect(component.totalUnitsInSet).toBe(25);
    expect(component.previewListTotal).toBeGreaterThan(0);
    expect(component.previewComboPrice).toBeGreaterThanOrEqual(0);

    // Trigger while loop with cheapest item having price vs no price
    component.slotCount = 5;
    component.poolProducts = [p3]; // stock 0, price 400 -> take 1, while fills 4 more
    expect(component.getMixAndMatchCheapestUnits().length).toBe(5);
    component.poolProducts = [p4, p4]; // both have undefined effective_price & price -> covers pA/pB ?? 0 and while ?? 0
    expect(component.getMixAndMatchCheapestUnits()).toEqual([0, 0, 0, 0, 0]);
  });

  it('should validate all 3 steps and stepper navigation', () => {
    createComp();
    // Step 1 fail
    component.name = '';
    component.goToStep(2);
    expect(component.activeStep()).toBe(1);

    component.name = 'Festival Combo';
    component.goToStep(2);
    expect(component.activeStep()).toBe(2);
    component.goToStep(1);
    expect(component.activeStep()).toBe(1);
    component.goToStep(2);

    // Step 2 fixed mode validations
    component.productRows = [{ product: null, quantity: 1 }];
    expect(component.validateStep(2)).toBeFalse();

    component.productRows = [{ product: p1, quantity: 1 }, { product: p1, quantity: 1 }];
    expect(component.validateStep(2)).toBeFalse();

    component.productRows = [{ product: p1, quantity: 1 }];
    expect(component.validateStep(2)).toBeFalse();

    // Step 2 mix_and_match validations & pass
    component.kind = 'mix_and_match';
    component.slotCount = 1;
    expect(component.validateStep(2)).toBeFalse();
    component.slotCount = 3;
    component.poolProducts = [p1];
    expect(component.validateStep(2)).toBeFalse();
    component.poolProducts = [p1, p2];
    expect(component.validateStep(2)).toBeTrue();

    // onStepClick fails when step 2 invalid
    component.activeStep.set(1);
    component.poolProducts = [p1];
    component.onStepClick(3);
    expect(component.activeStep()).toBe(1);

    // Pass step 2
    component.kind = 'fixed';
    component.productRows = [{ product: p1, quantity: 1 }, { product: p2, quantity: 1 }];
    component.onStepClick(3);
    expect(component.activeStep()).toBe(3);

    component.onStepClick(1);
    expect(component.activeStep()).toBe(1);

    // Step 3 validations
    component.pricingValue = 0;
    expect(component.validateStep(3)).toBeFalse();

    component.pricingType = 'percentage';
    component.pricingValue = 95;
    expect(component.validateStep(3)).toBeFalse();

    component.pricingType = 'cheapest_free';
    component.pricingValue = 5;
    expect(component.validateStep(3)).toBeFalse();

    component.pricingType = 'fixed_price';
    component.pricingValue = 600;
    expect(component.validateStep(3)).toBeFalse();

    component.pricingValue = 400;
    component.startsAt = new Date('2026-02-01');
    component.endsAt = new Date('2026-01-01');
    expect(component.validateStep(3)).toBeFalse();

    component.endsAt = new Date('2026-03-01');
    expect(component.validateStep(3)).toBeTrue();
    expect(component.validateStep(99)).toBeTrue();
  });

  it('should saveCombo in create and edit mode, handle errors, and cancel', fakeAsync(() => {
    createComp();
    component.name = '';
    component.saveCombo(); // fails step 1

    component.name = 'Festival Combo';
    component.description = 'Holiday pack';
    component.startsAt = new Date('2026-01-01');
    component.endsAt = new Date('2026-02-01');
    component.productRows = [{ product: p1, quantity: 1 }, { product: p2, quantity: 1 }];
    component.pricingType = 'fixed_price';
    component.pricingValue = 400;
    component.saveCombo();
    tick(600);
    expect(comboServiceSpy.createAdminCombo).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/combos']);

    // Mix and match edit mode success with empty description and null dates
    component.isEditMode.set(true);
    component.comboId.set('c1');
    component.kind = 'mix_and_match';
    component.description = '   ';
    component.startsAt = null;
    component.endsAt = null;
    component.poolProducts = [p1, p2];
    component.saveCombo();
    tick(600);
    expect(comboServiceSpy.updateAdminCombo).toHaveBeenCalled();

    // Error paths
    comboServiceSpy.updateAdminCombo.and.returnValue(throwError(() => ({ error: { detail: 'Save failed' } })));
    component.saveCombo();
    expect(component.serverError()).toBe('Save failed');

    comboServiceSpy.updateAdminCombo.and.returnValue(throwError(() => ({ message: 'Net error' })));
    component.saveCombo();
    expect(component.serverError()).toBe('Net error');

    comboServiceSpy.updateAdminCombo.and.returnValue(throwError(() => ({})));
    component.saveCombo();
    expect(component.serverError()).toBe('Failed to save combo offer');

    component.cancel();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/combos']);
  }));
});
