import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { SiteNoticeComponent } from './site-notice.component';
import { SiteNotice, SiteNoticeService } from '../../core/services/site-notice/site-notice.service';

describe('SiteNoticeComponent', () => {
  let routerEvents$: Subject<any>;
  let mockRouter: {
    events: Subject<any>;
    navigated: boolean;
    url: string;
  };
  let noticesSignal: ReturnType<typeof signal<SiteNotice[]>>;

  const sampleNotice: SiteNotice = {
    message: 'Eid Sale is live now!',
    tone: 'info',
    starts_at: null,
    ends_at: null
  };

  function setup(platform: 'browser' | 'server', navigated = true, initialUrl = '/home') {
    routerEvents$ = new Subject<any>();
    mockRouter = {
      events: routerEvents$,
      navigated,
      url: initialUrl
    };
    noticesSignal = signal<SiteNotice[]>([sampleNotice]);

    TestBed.configureTestingModule({
      imports: [SiteNoticeComponent],
      providers: [
        { provide: Router, useValue: mockRouter },
        { provide: SiteNoticeService, useValue: { notices: noticesSignal } },
        { provide: PLATFORM_ID, useValue: platform }
      ]
    });
  }

  afterEach(() => {
    document.documentElement.style.removeProperty('--site-notice-h');
  });

  describe('Browser platform', () => {
    let component: SiteNoticeComponent;
    let fixture: ComponentFixture<SiteNoticeComponent>;

    beforeEach(async () => {
      setup('browser', true, '/home');
      await TestBed.compileComponents();
      fixture = TestBed.createComponent(SiteNoticeComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should create and show notice on storefront route', () => {
      expect(component).toBeTruthy();
      expect(component.notice()).toEqual(sampleNotice);
      expect(document.documentElement.style.getPropertyValue('--site-notice-h')).toBe('40px');
      expect(component.duration()).toBe(12);
    });

    it('should compute longer duration for long messages', () => {
      noticesSignal.set([{ ...sampleNotice, message: 'A'.repeat(100) }]);
      fixture.detectChanges();
      expect(component.duration()).toBe(22);
    });

    it('should hide notice on /admin and /maintenance routes and reset CSS var', () => {
      routerEvents$.next(new NavigationEnd(1, '/admin/orders', '/admin/orders'));
      fixture.detectChanges();
      expect(component.notice()).toBeNull();
      expect(document.documentElement.style.getPropertyValue('--site-notice-h')).toBe('0px');
      expect(component.duration()).toBe(12);

      routerEvents$.next(new NavigationEnd(2, '/maintenance', '/maintenance'));
      fixture.detectChanges();
      expect(component.notice()).toBeNull();
    });

    it('should return null when notices array is empty on storefront route', () => {
      noticesSignal.set([]);
      fixture.detectChanges();
      expect(component.notice()).toBeNull();
      expect(document.documentElement.style.getPropertyValue('--site-notice-h')).toBe('0px');
    });

    it('should render preview input without modifying --site-notice-h', () => {
      const previewNotice: SiteNotice = { ...sampleNotice, message: 'Admin Preview' };
      fixture.componentRef.setInput('preview', previewNotice);
      fixture.detectChanges();

      expect(component.notice()).toEqual(previewNotice);
      // Destroy should not reset when preview is set
      document.documentElement.style.setProperty('--site-notice-h', '99px');
      component.ngOnDestroy();
      expect(document.documentElement.style.getPropertyValue('--site-notice-h')).toBe('99px');
    });

    it('should reset --site-notice-h to 0px on destroy when no preview', () => {
      component.ngOnDestroy();
      expect(document.documentElement.style.getPropertyValue('--site-notice-h')).toBe('0px');
    });
  });

  describe('Initial unnavigated router and Server platform', () => {
    it('should handle router.navigated = false', async () => {
      setup('browser', false, '/home');
      await TestBed.compileComponents();
      const fixture = TestBed.createComponent(SiteNoticeComponent);
      fixture.detectChanges();
      expect(fixture.componentInstance.notice()).toBeNull();
    });

    it('should not touch documentElement style on server platform', async () => {
      setup('server', true, '/home');
      await TestBed.compileComponents();
      document.documentElement.style.setProperty('--site-notice-h', '15px');

      const fixture = TestBed.createComponent(SiteNoticeComponent);
      fixture.detectChanges();
      fixture.componentInstance.ngOnDestroy();

      expect(document.documentElement.style.getPropertyValue('--site-notice-h')).toBe('15px');
    });
  });
});
