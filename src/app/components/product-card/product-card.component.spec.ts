import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { ProductCardComponent } from './product-card.component';
import { Product } from '../../models/product.model';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'prod-1',
    name: 'Handwoven Jamdani',
    slug: 'handwoven-jamdani',
    price: 2000,
    effective_price: 2000,
    imageUrl: 'assets/test.webp',
    isInStock: true,
    ...overrides
  } as Product;
}

describe('ProductCardComponent', () => {
  let component: ProductCardComponent;
  let fixture: ComponentFixture<ProductCardComponent>;
  let router: Router;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductCardComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(ProductCardComponent);
    component = fixture.componentInstance;
    component.product = makeProduct();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('stock and discount getters', () => {
    it('should report isOutOfStock correctly', () => {
      component.product = makeProduct({ isInStock: true });
      expect(component.isOutOfStock).toBeFalse();

      component.product = makeProduct({ isInStock: false });
      expect(component.isOutOfStock).toBeTrue();
    });

    it('should detect no discount when effective_price is missing or equal to price', () => {
      component.product = makeProduct({ price: 1000, effective_price: undefined });
      expect(component.hasDiscount).toBeFalse();
      expect(component.discountBadgeText).toBe('');

      component.product = makeProduct({ price: 1000, effective_price: 1000 });
      expect(component.hasDiscount).toBeFalse();
      expect(component.discountBadgeText).toBe('');
    });

    it('should format percentage discount badge using discount_percent or discount_value', () => {
      component.product = makeProduct({
        price: 1000,
        effective_price: 800,
        discount_type: 'percentage',
        discount_percent: 20
      });
      expect(component.hasDiscount).toBeTrue();
      expect(component.discountBadgeText).toBe('20% OFF');

      component.product = makeProduct({
        price: 1000,
        effective_price: 850,
        discount_type: 'percentage',
        discount_percent: undefined,
        discount_value: 15
      });
      expect(component.discountBadgeText).toBe('15% OFF');
    });

    it('should format flat discount badge using savings, discount_value, or price difference', () => {
      component.product = makeProduct({
        price: 1000,
        effective_price: 750,
        discount_type: 'flat',
        savings: 250
      });
      expect(component.discountBadgeText).toBe('৳250 OFF');

      component.product = makeProduct({
        price: 1000,
        effective_price: 700,
        discount_type: 'flat',
        savings: undefined,
        discount_value: 300
      });
      expect(component.discountBadgeText).toBe('৳300 OFF');

      component.product = makeProduct({
        price: 1000,
        effective_price: 600,
        discount_type: 'flat',
        savings: undefined,
        discount_value: undefined
      });
      expect(component.discountBadgeText).toBe('৳400 OFF');

      // Cover fallback (this.product.effective_price || 0) when effective_price is undefined
      spyOnProperty(component, 'hasDiscount', 'get').and.returnValue(true);
      component.product = makeProduct({
        price: 1000,
        effective_price: undefined,
        discount_type: 'flat',
        savings: undefined,
        discount_value: undefined
      });
      expect(component.discountBadgeText).toBe('৳1000 OFF');
    });
  });

  describe('card click and quick add', () => {
    it('should navigate to product slug when cardClick has no observers', () => {
      const navSpy = spyOn(router, 'navigate');
      component.product = makeProduct({ id: 'p1', slug: 'my-slug' });
      component.queryParams = { ref: 'home' };

      component.onCardClick();

      expect(navSpy).toHaveBeenCalledWith(['/products', 'my-slug'], {
        queryParams: { ref: 'home' }
      });
    });

    it('should fallback to product id when slug is missing', () => {
      const navSpy = spyOn(router, 'navigate');
      component.product = makeProduct({ id: 'p99', slug: '' });

      component.onCardClick();

      expect(navSpy).toHaveBeenCalledWith(['/products', 'p99'], {
        queryParams: undefined
      });
    });

    it('should emit cardClick instead of navigating when cardClick is observed', () => {
      const navSpy = spyOn(router, 'navigate');
      const emitted: Product[] = [];
      const sub = component.cardClick.subscribe(p => emitted.push(p));

      component.onCardClick();

      expect(emitted).toEqual([component.product]);
      expect(navSpy).not.toHaveBeenCalled();
      sub.unsubscribe();
    });

    it('should emit addToCart on quick add when in stock and stop propagation', () => {
      const addSpy = spyOn(component.addToCart, 'emit');
      const event = new MouseEvent('click');
      spyOn(event, 'stopPropagation');

      component.product = makeProduct({ isInStock: true });
      component.onQuickAdd(event);

      expect(event.stopPropagation).toHaveBeenCalled();
      expect(addSpy).toHaveBeenCalledWith(component.product);
    });

    it('should not emit addToCart on quick add when out of stock', () => {
      const addSpy = spyOn(component.addToCart, 'emit');
      const event = new MouseEvent('click');
      spyOn(event, 'stopPropagation');

      component.product = makeProduct({ isInStock: false });
      component.onQuickAdd(event);

      expect(event.stopPropagation).toHaveBeenCalled();
      expect(addSpy).not.toHaveBeenCalled();
    });

    it('should trigger handlers from template clicks', () => {
      spyOn(component, 'onCardClick');
      spyOn(component, 'onQuickAdd');

      const card: HTMLElement = fixture.nativeElement.querySelector('.premium-product-card');
      card.click();
      expect(component.onCardClick).toHaveBeenCalled();

      const btn: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-product-add-cart');
      btn.click();
      expect(component.onQuickAdd).toHaveBeenCalled();
    });
  });
});
