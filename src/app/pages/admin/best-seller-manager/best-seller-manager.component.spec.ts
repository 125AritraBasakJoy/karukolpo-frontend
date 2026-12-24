import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { BestSellerManagerComponent } from './best-seller-manager.component';
import { ProductService, SiteConfigService } from '../../../core/services';
import { Product } from '../../../models/product.model';

describe('BestSellerManagerComponent', () => {
  let component: BestSellerManagerComponent;
  let fixture: ComponentFixture<BestSellerManagerComponent>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let siteConfigSpy: jasmine.SpyObj<SiteConfigService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;

  const products: Product[] = [{ id: 'p1', name: 'Pot', price: 100 } as any];

  beforeEach(async () => {
    productServiceSpy = jasmine.createSpyObj('ProductService', [
      'getAllProducts',
      'getBestSellers',
      'replaceBestSellers',
      'clearBestSellers'
    ]);
    siteConfigSpy = jasmine.createSpyObj('SiteConfigService', ['updateConfig']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    productServiceSpy.getAllProducts.and.returnValue(of(products));
    productServiceSpy.getBestSellers.and.returnValue(of(products));
    productServiceSpy.replaceBestSellers.and.returnValue(of([] as any));
    productServiceSpy.clearBestSellers.and.returnValue(of(void 0));

    await TestBed.configureTestingModule({
      imports: [BestSellerManagerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProductService, useValue: productServiceSpy },
        { provide: SiteConfigService, useValue: siteConfigSpy },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BestSellerManagerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load products and saved best sellers on init', () => {
    expect(productServiceSpy.getAllProducts).toHaveBeenCalledWith('card');
    expect(productServiceSpy.getBestSellers).toHaveBeenCalled();
    expect(component.products()).toEqual(products);
    expect(component.selectedProducts()).toEqual(products);
  });

  it('should save pagination settings on onPage', () => {
    component.onPage({ rows: 20, first: 10 });
    expect(component.rows).toBe(20);
    expect(component.first).toBe(10);
  });

  it('should handle errors in loadProducts and loadSavedBestSelling', () => {
    productServiceSpy.getAllProducts.and.returnValue(throwError(() => new Error('err')));
    component.loadProducts();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load products from API' }));

    productServiceSpy.getBestSellers.and.returnValue(throwError(() => new Error('err')));
    component.loadSavedBestSelling();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load existing best sellers' }));
  });

  it('should save, clearAll, and cancel', () => {
    component.onSave();
    expect(productServiceSpy.replaceBestSellers).toHaveBeenCalledWith(['p1']);
    expect(siteConfigSpy.updateConfig).toHaveBeenCalledWith({ hasBestSellers: true });

    productServiceSpy.replaceBestSellers.and.returnValue(throwError(() => new Error('err')));
    component.onSave();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Save Failed' }));

    component.onClearAll();
    expect(component.selectedProducts()).toEqual([]);
    expect(siteConfigSpy.updateConfig).toHaveBeenCalledWith({ hasBestSellers: false });

    productServiceSpy.clearBestSellers.and.returnValue(throwError(() => new Error('err')));
    component.onClearAll();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Clear Failed' }));

    component.onCancel();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Cancelled' }));
  });
});
