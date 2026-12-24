import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { HeaderComponent } from './header.component';
import { CartService } from '../../core/services/cart/cart.service';
import { CategoryService } from '../../core/services/category/category.service';

describe('HeaderComponent', () => {
  let component: HeaderComponent;
  let fixture: ComponentFixture<HeaderComponent>;
  let router: Router;
  let mockCartService: { totalItems: ReturnType<typeof signal<number>> };
  let mockCategoryService: { categories: ReturnType<typeof signal<any[]>> };

  beforeEach(async () => {
    mockCartService = { totalItems: signal<number>(3) };
    mockCategoryService = {
      categories: signal<any[]>([
        {
          id: 'cat-1',
          name: 'Sarees',
          slug: 'sarees',
          children: [{ id: 'sub-1', name: 'Jamdani', slug: 'jamdani' }]
        },
        { id: 'cat-2', name: 'Pottery', slug: 'pottery', children: [] }
      ])
    };

    await TestBed.configureTestingModule({
      imports: [HeaderComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: CartService, useValue: mockCartService },
        { provide: CategoryService, useValue: mockCategoryService }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(HeaderComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should navigate to /cart on openCart()', () => {
    const navSpy = spyOn(router, 'navigate');
    component.openCart();
    expect(navSpy).toHaveBeenCalledWith(['/cart']);
  });

  it('should navigate with query param q when searchQuery is non-empty and close mobile menu', () => {
    const navSpy = spyOn(router, 'navigate');
    component.isMobileMenuOpen.set(true);
    component.searchQuery = '  jamdani  ';

    component.onSearchSubmit();

    expect(navSpy).toHaveBeenCalledWith(['/all-products'], { queryParams: { q: 'jamdani' } });
    expect(component.isMobileMenuOpen()).toBeFalse();
  });

  it('should navigate to /all-products without queryParams when searchQuery is blank', () => {
    const navSpy = spyOn(router, 'navigate');
    component.searchQuery = '   ';

    component.onSearchSubmit();

    expect(navSpy).toHaveBeenCalledWith(['/all-products']);
  });

  it('should toggle shop and collections menus mutually exclusively', () => {
    const ev = new MouseEvent('click');
    spyOn(ev, 'stopPropagation');

    component.isCollectionsMenuOpen.set(true);
    component.toggleShopMenu(ev);
    expect(ev.stopPropagation).toHaveBeenCalled();
    expect(component.isShopMenuOpen()).toBeTrue();
    expect(component.isCollectionsMenuOpen()).toBeFalse();

    component.toggleCollectionsMenu(ev);
    expect(component.isCollectionsMenuOpen()).toBeTrue();
    expect(component.isShopMenuOpen()).toBeFalse();
  });

  it('should toggle mobile menu and categories section', () => {
    expect(component.isMobileMenuOpen()).toBeFalse();
    component.toggleMobileMenu();
    expect(component.isMobileMenuOpen()).toBeTrue();

    expect(component.isCategoriesSectionExpanded()).toBeFalse();
    component.toggleCategoriesSection();
    expect(component.isCategoriesSectionExpanded()).toBeTrue();
  });

  it('should expand and collapse category ids', () => {
    const ev = new MouseEvent('click');
    spyOn(ev, 'stopPropagation');
    spyOn(ev, 'preventDefault');

    expect(component.isCategoryExpanded('cat-1')).toBeFalse();
    component.toggleCategoryExpand('cat-1', ev);
    expect(ev.stopPropagation).toHaveBeenCalled();
    expect(ev.preventDefault).toHaveBeenCalled();
    expect(component.isCategoryExpanded('cat-1')).toBeTrue();

    component.toggleCategoryExpand('cat-1', ev);
    expect(component.isCategoryExpanded('cat-1')).toBeFalse();
  });

  it('should close all menus on closeAllMenus()', () => {
    component.isShopMenuOpen.set(true);
    component.isCollectionsMenuOpen.set(true);
    component.isMobileMenuOpen.set(true);

    component.closeAllMenus();

    expect(component.isShopMenuOpen()).toBeFalse();
    expect(component.isCollectionsMenuOpen()).toBeFalse();
    expect(component.isMobileMenuOpen()).toBeFalse();
  });

  it('should close dropdown menus when clicking outside host element and keep open when clicking inside', () => {
    component.isShopMenuOpen.set(true);
    component.isCollectionsMenuOpen.set(true);

    const insideTarget = fixture.nativeElement.querySelector('.header-container');
    component.onDocumentClick({ target: insideTarget } as unknown as MouseEvent);
    expect(component.isShopMenuOpen()).toBeTrue();
    expect(component.isCollectionsMenuOpen()).toBeTrue();

    const outsideTarget = document.createElement('div');
    component.onDocumentClick({ target: outsideTarget } as unknown as MouseEvent);
    expect(component.isShopMenuOpen()).toBeFalse();
    expect(component.isCollectionsMenuOpen()).toBeFalse();
  });
});
