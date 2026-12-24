import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { HotDealsManagerComponent } from './hot-deals-manager.component';
import { ProductService, SiteConfigService } from '../../../core/services';
import { Product } from '../../../models/product.model';

describe('HotDealsManagerComponent', () => {
  let component: HotDealsManagerComponent;
  let fixture: ComponentFixture<HotDealsManagerComponent>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let siteConfigSpy: jasmine.SpyObj<SiteConfigService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;

  const products: Product[] = [{ id: 'p1', name: 'Lamp', price: 200 } as any];

  beforeEach(async () => {
    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'getAllProducts',
      'getHotDeals',
      'replaceHotDeals',
      'clearHotDeals'
    ]);
    siteConfigSpy = jasmine.createSpyObj('SiteConfigService', ['updateConfig']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    productServiceSpy.getAllProducts.and.returnValue(of(products));
    productServiceSpy.getHotDeals.and.returnValue(of(products));
    productServiceSpy.replaceHotDeals.and.returnValue(of([] as any));
    productServiceSpy.clearHotDeals.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [HotDealsManagerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProductService, useValue: productServiceSpy },
        { provide: SiteConfigService, useValue: siteConfigSpy },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HotDealsManagerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load products and saved hot deals on init', () => {
    expect(productServiceSpy.getAllProducts).toHaveBeenCalledWith('card');
    expect(productServiceSpy.getHotDeals).toHaveBeenCalled();
    expect(component.products()).toEqual(products);
    expect(component.selectedProducts()).toEqual(products);
  });

  it('should handle onPage with and without event', () => {
    component.onPage(null);
    component.onPage({ rows: 25, first: 50 });
    expect(component.rows).toBe(25);
    expect(component.first).toBe(50);
  });

  it('should handle errors in loadProducts and loadSavedHotDeals', () => {
    productServiceSpy.getAllProducts.and.returnValue(throwError(() => new Error('err')));
    component.loadProducts();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load products from API' }));

    productServiceSpy.getHotDeals.and.returnValue(throwError(() => new Error('err')));
    component.loadSavedHotDeals();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load existing hot deals' }));
  });

  it('should save, clearAll, and cancel', () => {
    component.onSave();
    expect(productServiceSpy.replaceHotDeals).toHaveBeenCalledWith(['p1']);
    expect(siteConfigSpy.updateConfig).toHaveBeenCalledWith({ hasHotDeals: true });

    productServiceSpy.replaceHotDeals.and.returnValue(throwError(() => new Error('err')));
    component.onSave();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Save Failed' }));

    component.onClearAll();
    expect(component.selectedProducts()).toEqual([]);
    expect(siteConfigSpy.updateConfig).toHaveBeenCalledWith({ hasHotDeals: false });

    productServiceSpy.clearHotDeals.and.returnValue(throwError(() => new Error('err')));
    component.onClearAll();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Clear Failed' }));

    component.onCancel();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Cancelled' }));
  });
});
