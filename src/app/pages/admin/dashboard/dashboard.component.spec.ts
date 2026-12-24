import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NavigationEnd, provideRouter, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Subject } from 'rxjs';
import { DashboardComponent } from './dashboard.component';
import { AuthService, NotificationService, PwaInstallService, ThemeService } from '../../../core/services';
import { OrderService } from '../../../core/services/order/order.service';
import { AnalyticsService } from '../../../core/services/analytics/analytics.service';
import { ProductService } from '../../../core/services/product/product.service';
import { CategoryService } from '../../../core/services/category/category.service';
import { MaintenanceService } from '../../../core/services/maintenance/maintenance.service';
import { OutSalesService } from '../../../core/services/out-sales/out-sales.service';

describe('DashboardComponent', () => {
  let component: DashboardComponent;
  let fixture: ComponentFixture<DashboardComponent>;
  let router: Router;
  let currentUrl: string;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let notificationServiceMock: any;
  let pwaInstallSpy: jasmine.SpyObj<PwaInstallService>;
  let isMobileMatch = false;

  beforeEach(async () => {
    currentUrl = '/admin/dashboard/out-sales/create';

    authServiceSpy = jasmine.createSpyObj('AuthService', ['logout']);
    notificationServiceMock = {
      init: jasmine.createSpy('init'),
      stop: jasmine.createSpy('stop'),
      notificationsSignal: signal<any[]>([
        { id: '1', type: 'order', is_read: false },
        { id: '2', type: 'order_placed', read: false },
        { id: '3', type: 'system', is_read: false },
        { id: '4', type: 'order', is_read: true },
        { id: '5', type: 'order', is_read: false, read: true }
      ]),
      unreadCountSignal: signal(3),
      hasPermissionSignal: signal(true),
      markAllRead: jasmine.createSpy('markAllRead'),
      requestPermission: jasmine.createSpy('requestPermission')
    };
    pwaInstallSpy = jasmine.createSpyObj('PwaInstallService', ['isStandalone', 'canInstall', 'isIOS', 'promptInstall']);
    pwaInstallSpy.isStandalone.and.returnValue(false);
    pwaInstallSpy.canInstall.and.returnValue(true);
    pwaInstallSpy.isIOS.and.returnValue(false);

    spyOn(window, 'matchMedia').and.callFake(() => ({ matches: isMobileMatch } as any));

    await TestBed.configureTestingModule({
      imports: [DashboardComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: AuthService, useValue: authServiceSpy },
        { provide: ThemeService, useValue: { isDarkMode: signal(false), toggleTheme: () => {} } },
        { provide: NotificationService, useValue: notificationServiceMock },
        { provide: PwaInstallService, useValue: pwaInstallSpy },
        { provide: MessageService, useValue: jasmine.createSpyObj('MessageService', ['add']) },
        { provide: OrderService, useValue: {} },
        { provide: AnalyticsService, useValue: {} },
        { provide: ProductService, useValue: {} },
        { provide: CategoryService, useValue: {} },
        { provide: MaintenanceService, useValue: {} },
        { provide: OutSalesService, useValue: {} }
      ]
    }).compileComponents();

    router = TestBed.inject(Router);
    spyOnProperty(router, 'url', 'get').and.callFake(() => currentUrl);
    spyOn(router, 'navigate').and.returnValue(Promise.resolve(true));

    fixture = TestBed.createComponent(DashboardComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('should initialize, compute unreadOrderCount, and build breadcrumbs', () => {
    expect(notificationServiceMock.init).toHaveBeenCalled();
    expect(component.unreadOrderCount).toBe(2);
    expect(component.breadcrumbItems.length).toBeGreaterThan(0);

    // Fallback to unreadCountSignal when no unread order notifications in list
    notificationServiceMock.notificationsSignal.set([]);
    expect(component.unreadOrderCount).toBe(3);

    notificationServiceMock.unreadCountSignal.set(0);
    expect(component.unreadOrderCount).toBe(0);
  });

  it('should update route on NavigationEnd and close mobile menu if mobile', () => {
    isMobileMatch = true;
    component.onResize();
    component.mobileMenuOpen.set(true);

    (router.events as Subject<any>).next(new NavigationEnd(1, '/admin/dashboard/custom-page', '/admin/dashboard/custom-page'));
    expect(component.currentRoute()).toBe('custom-page');
    expect(component.mobileMenuOpen()).toBeFalse();

    // Non-mobile NavigationEnd and root URL
    isMobileMatch = false;
    component.onResize();
    (router.events as Subject<any>).next(new NavigationEnd(2, '/', '/'));
    expect(component.currentRoute()).toBe('dashboard');

    // Expand section not yet expanded
    component.expandedSections.set(new Set());
    (router.events as Subject<any>).next(new NavigationEnd(3, '/admin/dashboard/inventory', '/admin/dashboard/inventory'));
    expect(component.isSectionExpanded('Main')).toBeTrue();
    // Already expanded section
    component.expandSection('Main');

    // Child without icon & item without section
    component.menuItems.push({
      label: 'Extra',
      icon: 'pi pi-star',
      route: 'extra',
      children: [{ label: 'Sub', route: 'extra/sub' }]
    });
    (router.events as Subject<any>).next(new NavigationEnd(4, '/admin/dashboard/extra/sub', '/admin/dashboard/extra/sub'));
    expect(component.getItemsBySection('Other').length).toBe(1);
  });

  it('should toggle sidebar on desktop and mobile', () => {
    isMobileMatch = false;
    component.onResize();
    component.toggleSidebar();
    expect(component.sidebarCollapsed()).toBeTrue();
    component.toggleSidebar();
    expect(component.sidebarCollapsed()).toBeFalse();

    component.closeMobileMenu(); // no-op on desktop

    isMobileMatch = true;
    component.onResize();
    component.toggleSidebar();
    expect(component.mobileMenuOpen()).toBeTrue();
    component.closeMobileMenu();
    expect(component.mobileMenuOpen()).toBeFalse();
  });

  it('should handle active route checks, submenus, and sections', () => {
    expect(component.isActiveRoute('out-sales')).toBeTrue();
    expect(component.isChildActiveRoute('out-sales/create')).toBeTrue();
    expect(component.isSubmenuExpanded('Out Sales')).toBeTrue();

    const outSalesItem = component.menuItems.find(m => m.label === 'Out Sales')!;
    const ev = { preventDefault: jasmine.createSpy('preventDefault'), stopPropagation: jasmine.createSpy('stopPropagation') } as any;

    component.toggleSubmenu(outSalesItem, ev);
    expect(component.isSubmenuExpanded('Out Sales')).toBeFalse();
    component.toggleSubmenu(outSalesItem);
    expect(component.isSubmenuExpanded('Out Sales')).toBeTrue();

    // Collapsed desktop navigates to first child (or no-op if no children)
    component.sidebarCollapsed.set(true);
    component.isMobile.set(false);
    component.toggleSubmenu(outSalesItem);
    expect(router.navigate).toHaveBeenCalledWith(['/admin/dashboard/out-sales/create']);
    component.toggleSubmenu({ label: 'NoChild', icon: 'pi', route: 'x' });

    expect(component.getMenuSections()).toContain('Main');
    expect(component.getItemsBySection('Settings').length).toBe(2);
    expect(component.getItemsBySection('Other')).toEqual([]);

    component.toggleSection('Settings');
    expect(component.isSectionExpanded('Settings')).toBeFalse();
    component.toggleSection('Settings');
    expect(component.isSectionExpanded('Settings')).toBeTrue();
  });

  it('should compute getBreadcrumb for child, parent, root, and formatted routes', () => {
    currentUrl = '/admin/dashboard/out-sales/create';
    expect(component.getBreadcrumb()).toBe('Create Out Sales');

    currentUrl = '/admin/dashboard/inventory';
    expect(component.getBreadcrumb()).toBe('Inventory');

    currentUrl = '/admin/dashboard/custom-route';
    expect(component.getBreadcrumb()).toBe('Custom Route');

    currentUrl = '/';
    expect(component.getBreadcrumb()).toBe('Dashboard');
  });

  it('should handle logout and PWA install helpers', () => {
    component.logout();
    expect(authServiceSpy.logout).toHaveBeenCalled();

    expect(component.canShowInstallButton()).toBeTrue();
    component.installApp();
    expect(pwaInstallSpy.promptInstall).toHaveBeenCalled();

    pwaInstallSpy.canInstall.and.returnValue(false);
    expect(component.canShowInstallButton()).toBeFalse();

    pwaInstallSpy.isIOS.and.returnValue(true);
    expect(component.canShowInstallButton()).toBeTrue();
    component.installApp();
    expect(component.displayIosInstallDialog).toBeTrue();

    pwaInstallSpy.isStandalone.and.returnValue(true);
    expect(component.canShowInstallButton()).toBeFalse();
  });

  it('should fallback to Other section when a menu item has no section', () => {
    const origMap = Array.prototype.map;
    (spyOn(Array.prototype, 'map') as jasmine.Spy).and.callFake(function (this: any[], cb: any, thisArg?: any) {
      if (Array.isArray(this) && this.some((i: any) => i && i.label === 'Analytics')) {
        return origMap.call([...this, { label: 'NoSec', icon: 'pi', route: 'x' }], cb, thisArg);
      }
      return origMap.call(this, cb, thisArg);
    });
    const f2 = TestBed.createComponent(DashboardComponent);
    expect(f2.componentInstance.getMenuSections()).toContain('Other');
  });
});
