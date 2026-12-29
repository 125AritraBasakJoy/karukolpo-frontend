import { Component, OnInit, Inject, PLATFORM_ID, isDevMode } from '@angular/core';
import { RouterOutlet, Router, NavigationEnd } from '@angular/router';
import { ToastModule } from 'primeng/toast';
import { MessageService } from 'primeng/api';
import { OrderService } from './core/services/order/order.service';
import { NotificationService } from './core/services/notification/notification.service';
import { VersionService } from './core/services/version/version.service';
import { TrackingService } from './core/services/tracking/tracking.service';
import { JourneyService } from './core/services/tracking/journey.service';
import { MaintenanceService } from './core/services/maintenance/maintenance.service';
import { PwaInstallService } from './core/services/pwa/pwa-install.service';
import { FooterComponent } from './components/footer/footer.component';
import { HeaderComponent } from './components/header/header.component';
import { TargetedOfferComponent } from './components/targeted-offer/targeted-offer.component';
import { SiteNoticeComponent } from './components/site-notice/site-notice.component';
import { SiteNoticeModalComponent } from './components/site-notice/site-notice-modal.component';
import { SiteNoticeService } from './core/services/site-notice/site-notice.service';
import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { LoadingComponent } from './components/loading/loading.component';
import { environment } from '../environments/environment';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-root',
  imports: [
    RouterOutlet,
    ToastModule,
    FooterComponent,
    HeaderComponent,
    TargetedOfferComponent,
    SiteNoticeComponent,
    SiteNoticeModalComponent,
    CommonModule,
    LoadingComponent
  ],
  templateUrl: './app.component.html',
  styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
  title = 'karukolpo-frontend';
  isAdminRoute = false;
  readonly showSiteNoticeModal = false;

  constructor(
    private orderService: OrderService,
    private messageService: MessageService,
    private _notificationService: NotificationService,
    private router: Router,
    private versionService: VersionService,
    private trackingService: TrackingService,
    private journeyService: JourneyService,
    private maintenanceService: MaintenanceService,
    private pwaInstallService: PwaInstallService,
    private siteNoticeService: SiteNoticeService,
    @Inject(DOCUMENT) private document: Document,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      this.siteNoticeService.start();

      if (!window.location.pathname.startsWith('/admin')) {
        (window as any).dataLayer = (window as any).dataLayer || [];
        if (typeof (window as any).gtag !== 'function') {
          (window as any).gtag = function (...args: unknown[]) {
            (window as any).dataLayer.push(args);
          };
        }
      }

      // Programmatically unregister any old/leftover service worker in development mode
      if (isDevMode() && 'serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistrations().then(registrations => {
          for (const registration of registrations) {
            registration.unregister().then(() => {
              console.log('Unregistered active service worker in development mode');
            });
          }
        });
      }

      // Defer non-critical background work until the browser is idle,
      // so it doesn't compete with the home page's first paint / initial data.
      const defer = (fn: () => void) => {
        if ('requestIdleCallback' in window) {
          (window as any).requestIdleCallback(() => fn(), { timeout: 6000 });
        } else {
          setTimeout(fn, 5000);
        }
      };
      defer(() => {
        this.versionService.checkForUpdates();
        const isAdmin = window.location.pathname.startsWith('/admin');
        if (!isAdmin) {
          this.trackingService.trackVisit();
          // Keep storefront maintenance state in sync with the backend
          this.maintenanceService.startPolling();
        }
        this.initGoogleAnalyticsOnIdle();
      });
    }

    // Check if current route is admin - using window.location.pathname for initial load robustness
    if (isPlatformBrowser(this.platformId)) {
      this.isAdminRoute = window.location.pathname.startsWith('/admin');
      const html = document.querySelector('html');
      if (html) {
        if (this.isAdminRoute) {
          html.classList.add('dark-mode');
        } else {
          html.classList.remove('dark-mode');
        }
      }
    }

    // Listen to route changes
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: any) => {
      const url = event.urlAfterRedirects || event.url;
      this.checkRoute(url);
      this.updateCanonicalUrl(url);
      this.journeyService.track('page_view', { path: url });
    });

    // Notification logic consolidated in NotificationService
  }

  private gaInitialized = false;

  private updateCanonicalUrl(url: string): void {
    const path = (url || '/').split('?')[0].split('#')[0];
    const normalizedPath = path.startsWith('/') ? path : `/${path}`;
    const canonicalHref = `https://karukolpocrafts.com${normalizedPath}`;
    let link = this.document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = this.document.createElement('link');
      link.setAttribute('rel', 'canonical');
      this.document.head.appendChild(link);
    }
    link.setAttribute('href', canonicalHref);
  }

  private initGoogleAnalyticsOnIdle() {
    if (!isPlatformBrowser(this.platformId) || this.gaInitialized) return;
    if (window.location.pathname.startsWith('/admin')) return;

    // Fire on the first user interaction, or after idle timeout,
    // so gtag never competes with the critical render and initial TBT.
    const fire = () => {
      if (this.gaInitialized) return;
      this.gaInitialized = true;
      window.removeEventListener('pointerdown', fire);
      window.removeEventListener('touchstart', fire);
      window.removeEventListener('keydown', fire);
      window.removeEventListener('scroll', fire);
      this.initGoogleAnalytics();
    };

    window.addEventListener('pointerdown', fire, { passive: true, once: true });
    window.addEventListener('touchstart', fire, { passive: true, once: true });
    window.addEventListener('keydown', fire, { once: true });
    window.addEventListener('scroll', fire, { passive: true, once: true });
    setTimeout(fire, 8000);
  }

  private initGoogleAnalytics() {
    if (isPlatformBrowser(this.platformId) && !window.location.pathname.startsWith('/admin')) {
      const gtmId = (environment as any).gtmId || 'GTM-KRCVFWG2';
      const gaId = (environment as any).gaMeasurementId || 'G-2LZ6GZQF66';
      (window as any).dataLayer = (window as any).dataLayer || [];
      (window as any).dataLayer.push({ 'gtm.start': new Date().getTime(), event: 'gtm.js' });

      const script1 = document.createElement('script');
      script1.async = true;
      script1.src = `https://www.googletagmanager.com/gtm.js?id=${gtmId}`;
      document.head.appendChild(script1);

      if (typeof (window as any).gtag !== 'function') {
        (window as any).gtag = function (...args: unknown[]) {
          (window as any).dataLayer.push(args);
        };
      }
      (window as any).gtag('js', new Date());
      (window as any).gtag('config', gaId);
    }
  }

  private checkRoute(url: string): void {
    // Hide storefront elements on admin routes based on clean path prefix
    const path = url.split('?')[0].split('#')[0];
    this.isAdminRoute = path === '/admin' || path.startsWith('/admin/');
    if (isPlatformBrowser(this.platformId)) {
      const html = document.querySelector('html');
      if (html) {
        if (this.isAdminRoute) {
          html.classList.add('dark-mode');
        } else {
          html.classList.remove('dark-mode');
        }
      }
    }
  }
}
