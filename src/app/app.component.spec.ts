import { PLATFORM_ID, NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { NavigationEnd, NavigationStart, Router, RouterOutlet } from '@angular/router';
import { Subject } from 'rxjs';
import { MessageService } from 'primeng/api';
import { AppComponent } from './app.component';
import { OrderService } from './core/services/order/order.service';
import { environment } from '../environments/environment';
import { NotificationService } from './core/services/notification/notification.service';
import { VersionService } from './core/services/version/version.service';
import { TrackingService } from './core/services/tracking/tracking.service';
import { JourneyService } from './core/services/tracking/journey.service';
import { MaintenanceService } from './core/services/maintenance/maintenance.service';
import { PwaInstallService } from './core/services/pwa/pwa-install.service';
import { SiteNoticeService } from './core/services/site-notice/site-notice.service';

describe('AppComponent', () => {
  let routerEvents$: Subject<any>;
  let siteNoticeSpy: jasmine.SpyObj<SiteNoticeService>;
  let versionSpy: jasmine.SpyObj<VersionService>;
  let trackingSpy: jasmine.SpyObj<TrackingService>;
  let journeySpy: jasmine.SpyObj<JourneyService>;
  let maintenanceSpy: jasmine.SpyObj<MaintenanceService>;

  const createComponent = (platformId: string): ComponentFixture<AppComponent> => {
    routerEvents$ = new Subject<any>();
    siteNoticeSpy = jasmine.createSpyObj('SiteNoticeService', ['start']);
    versionSpy = jasmine.createSpyObj('VersionService', ['checkForUpdates']);
    trackingSpy = jasmine.createSpyObj('TrackingService', ['trackVisit']);
    journeySpy = jasmine.createSpyObj('JourneyService', ['track']);
    maintenanceSpy = jasmine.createSpyObj('MaintenanceService', ['startPolling']);

    TestBed.configureTestingModule({
      imports: [AppComponent],
      providers: [
        { provide: OrderService, useValue: {} },
        { provide: MessageService, useValue: {} },
        { provide: NotificationService, useValue: {} },
        { provide: Router, useValue: { events: routerEvents$.asObservable() } },
        { provide: VersionService, useValue: versionSpy },
        { provide: TrackingService, useValue: trackingSpy },
        { provide: JourneyService, useValue: journeySpy },
        { provide: MaintenanceService, useValue: maintenanceSpy },
        { provide: PwaInstallService, useValue: {} },
        { provide: SiteNoticeService, useValue: siteNoticeSpy },
        { provide: PLATFORM_ID, useValue: platformId }
      ]
    }).overrideComponent(AppComponent, {
      set: {
        imports: [RouterOutlet],
        template: '<router-outlet></router-outlet>',
        schemas: [NO_ERRORS_SCHEMA]
      }
    });

    return TestBed.createComponent(AppComponent);
  };

  afterEach(() => {
    document.querySelector('html')?.classList.remove('dark-mode');
    TestBed.resetTestingModule();
  });

  it('creates app and initializes storefront on browser with requestIdleCallback and GA fire', async () => {
    const origRIC = (window as any).requestIdleCallback;
    const origGtag = (window as any).gtag;
    const origDataLayer = (window as any).dataLayer;
    (window as any).gtag = undefined;
    (window as any).dataLayer = undefined;

    let idleCb: (() => void) | null = null;
    (window as any).requestIdleCallback = (cb: () => void) => {
      idleCb = cb;
      return 1;
    };

    const unregisterSpy = jasmine.createSpy('unregister').and.resolveTo(true);
    const swMock = navigator.serviceWorker
      ? spyOn(navigator.serviceWorker, 'getRegistrations').and.resolveTo([{ unregister: unregisterSpy } as any])
      : null;

    const appendSpy = spyOn(document.head, 'appendChild').and.callFake((node: any) => {
      if (node?.tagName === 'SCRIPT') return node;
      return HTMLElement.prototype.appendChild.call(document.head, node);
    });

    try {
      const fixture = createComponent('browser');
      const comp = fixture.componentInstance;
      expect(comp.title).toBe('karukolpo-frontend');

      comp.ngOnInit();
      expect(siteNoticeSpy.start).toHaveBeenCalled();
      expect(typeof (window as any).gtag).toBe('function');
      (window as any).gtag('test_event');
      expect((window as any).dataLayer.length).toBe(1);

      if (swMock) {
        await Promise.resolve();
        await Promise.resolve();
        expect(unregisterSpy).toHaveBeenCalled();
      }

      expect(idleCb).not.toBeNull();
      idleCb!();
      expect(versionSpy.checkForUpdates).toHaveBeenCalled();
      expect(trackingSpy.trackVisit).toHaveBeenCalled();
      expect(maintenanceSpy.startPolling).toHaveBeenCalled();

      // Trigger GA fire via pointerdown, and second trigger via keydown to test guard
      window.dispatchEvent(new Event('pointerdown'));
      expect(appendSpy).toHaveBeenCalled();
      const script = appendSpy.calls.mostRecent().args[0] as HTMLScriptElement;
      expect(script.src).toBe(`https://www.googletagmanager.com/gtag/js?id=${environment.gaMeasurementId}`);
      expect(script.async).toBeTrue();
      expect((window as any).dataLayer).toEqual([
        ['test_event'],
        ['js', jasmine.any(Date)],
        ['config', environment.gaMeasurementId]
      ]);
      const appendCount = appendSpy.calls.count();
      window.dispatchEvent(new Event('keydown'));
      expect(appendSpy.calls.count()).toBe(appendCount);

      // Call initGoogleAnalyticsOnIdle again when already initialized
      (comp as any).initGoogleAnalyticsOnIdle();

      // Route events: non-NavigationEnd ignored, NavigationEnd handled
      routerEvents$.next(new NavigationStart(1, '/ignored'));
      routerEvents$.next(new NavigationEnd(2, '/admin/orders?tab=1#top', '/admin/orders?tab=1#top'));
      expect(comp.isAdminRoute).toBeTrue();
      expect(document.querySelector('html')?.classList.contains('dark-mode')).toBeTrue();
      expect(journeySpy.track).toHaveBeenCalledWith('page_view', { path: '/admin/orders?tab=1#top' });
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://karukolpocrafts.com/admin/orders');

      routerEvents$.next(new NavigationEnd(3, '/products', ''));
      expect(comp.isAdminRoute).toBeFalse();
      expect(document.querySelector('html')?.classList.contains('dark-mode')).toBeFalse();
      expect(journeySpy.track).toHaveBeenCalledWith('page_view', { path: '/products' });
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://karukolpocrafts.com/products');

      (comp as any).updateCanonicalUrl('about');
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://karukolpocrafts.com/about');
      (comp as any).updateCanonicalUrl('');
      expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://karukolpocrafts.com/');
    } finally {
      document.querySelector('link[rel="canonical"]')?.remove();
      (window as any).requestIdleCallback = origRIC;
      (window as any).gtag = origGtag;
      (window as any).dataLayer = origDataLayer;
    }
  });

  it('uses setTimeout fallback when requestIdleCallback is unavailable and covers initGoogleAnalytics gtag init', () => {
    const origRIC = (window as any).requestIdleCallback;
    const origGtag = (window as any).gtag;
    const origDataLayer = (window as any).dataLayer;
    delete (window as any).requestIdleCallback;
    jasmine.clock().install();

    const appendSpy = spyOn(document.head, 'appendChild').and.callFake((node: any) => {
      if (node?.tagName === 'SCRIPT') return node;
      return HTMLElement.prototype.appendChild.call(document.head, node);
    });

    try {
      const fixture = createComponent('browser');
      const comp = fixture.componentInstance;
      comp.ngOnInit();

      jasmine.clock().tick(5000);
      expect(versionSpy.checkForUpdates).toHaveBeenCalled();

      // Reset gtag to non-function so initGoogleAnalytics creates it too
      (window as any).gtag = undefined;
      (window as any).dataLayer = undefined;
      jasmine.clock().tick(8000);
      expect(appendSpy).toHaveBeenCalled();
      expect(typeof (window as any).gtag).toBe('function');

      // Calling fire again when gaInitialized is already true hits early return
      (comp as any).gaInitialized = false;
      (comp as any).initGoogleAnalyticsOnIdle();
      window.dispatchEvent(new Event('pointerdown'));
      jasmine.clock().tick(8000);
    } finally {
      jasmine.clock().uninstall();
      (window as any).requestIdleCallback = origRIC;
      (window as any).gtag = origGtag;
      (window as any).dataLayer = origDataLayer;
    }
  });

  it('sets dark-mode and skips storefront tracking/GA when initial pathname is /admin', () => {
    const origPath = window.location.pathname + window.location.search + window.location.hash;
    const origRIC = (window as any).requestIdleCallback;
    let idleCb: (() => void) | null = null;
    (window as any).requestIdleCallback = (cb: () => void) => {
      idleCb = cb;
      return 1;
    };
    window.history.pushState({}, '', '/admin/dashboard');

    try {
      const fixture = createComponent('browser');
      const comp = fixture.componentInstance;
      comp.ngOnInit();

      expect(comp.isAdminRoute).toBeTrue();
      expect(document.querySelector('html')?.classList.contains('dark-mode')).toBeTrue();

      expect(idleCb).not.toBeNull();
      idleCb!();
      expect(versionSpy.checkForUpdates).toHaveBeenCalled();
      expect(trackingSpy.trackVisit).not.toHaveBeenCalled();
      expect(maintenanceSpy.startPolling).not.toHaveBeenCalled();

      (comp as any).initGoogleAnalytics();
    } finally {
      window.history.pushState({}, '', origPath);
      (window as any).requestIdleCallback = origRIC;
    }
  });

  it('skips browser-only initialization on server platform', () => {
    const fixture = createComponent('server');
    const comp = fixture.componentInstance;
    comp.ngOnInit();

    expect(siteNoticeSpy.start).not.toHaveBeenCalled();

    routerEvents$.next(new NavigationEnd(1, '/admin', '/admin'));
    expect(comp.isAdminRoute).toBeTrue();
    expect(journeySpy.track).toHaveBeenCalledWith('page_view', { path: '/admin' });

    // Private GA methods early-return on server
    (comp as any).initGoogleAnalyticsOnIdle();
    (comp as any).initGoogleAnalytics();
  });

  it('falls back to the default GA measurement ID when the environment value is empty', () => {
    const origGaId = (environment as any).gaMeasurementId;
    const origGtag = (window as any).gtag;
    const origDataLayer = (window as any).dataLayer;
    (environment as any).gaMeasurementId = '';
    const appendSpy = spyOn(document.head, 'appendChild').and.callFake((node: any) => {
      if (node?.tagName === 'SCRIPT') return node;
      return HTMLElement.prototype.appendChild.call(document.head, node);
    });

    try {
      const fixture = createComponent('browser');
      (fixture.componentInstance as any).initGoogleAnalytics();
      expect(appendSpy).toHaveBeenCalled();
      const script = appendSpy.calls.mostRecent().args[0] as HTMLScriptElement;
      expect(script.src).toBe('https://www.googletagmanager.com/gtag/js?id=G-2LZ6GZQF66');
    } finally {
      (environment as any).gaMeasurementId = origGaId;
      (window as any).gtag = origGtag;
      (window as any).dataLayer = origDataLayer;
    }
  });
});
