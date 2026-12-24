import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID, signal } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Subject } from 'rxjs';
import { SiteNoticeModalComponent } from './site-notice-modal.component';
import { SiteNotice, SiteNoticeService } from '../../core/services/site-notice/site-notice.service';

describe('SiteNoticeModalComponent', () => {
  let routerEvents$: Subject<any>;
  let mockRouter: { events: Subject<any>; navigated: boolean; url: string };
  let noticesSignal: ReturnType<typeof signal<SiteNotice[]>>;
  let initializedSignal: ReturnType<typeof signal<boolean>>;

  const notice1: SiteNotice = {
    message: 'Welcome to Karukolpo',
    tone: 'warning',
    starts_at: '2026-01-01',
    ends_at: '2026-12-31'
  };

  function setup(platform: 'browser' | 'server', navigated = true, url = '/home') {
    routerEvents$ = new Subject<any>();
    mockRouter = { events: routerEvents$, navigated, url };
    noticesSignal = signal<SiteNotice[]>([notice1]);
    initializedSignal = signal<boolean>(true);

    TestBed.configureTestingModule({
      imports: [SiteNoticeModalComponent],
      providers: [
        provideNoopAnimations(),
        { provide: Router, useValue: mockRouter },
        {
          provide: SiteNoticeService,
          useValue: { notices: noticesSignal, initialized: initializedSignal }
        },
        { provide: PLATFORM_ID, useValue: platform }
      ]
    });
  }

  beforeEach(() => {
    sessionStorage.clear();
  });

  describe('Browser platform', () => {
    let component: SiteNoticeModalComponent;
    let fixture: ComponentFixture<SiteNoticeModalComponent>;

    beforeEach(async () => {
      setup('browser', true, '/home');
      await TestBed.compileComponents();
      fixture = TestBed.createComponent(SiteNoticeModalComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should create and open modal when initialized and not dismissed', () => {
      expect(component).toBeTruthy();
      expect(component.visible()).toBeTrue();
      expect(component.primaryTone()).toBe('warning');
      expect(component.fingerprint()).toContain('warning:2026-01-01:2026-12-31:Welcome to Karukolpo');
    });

    it('should dismiss modal, persist in sessionStorage, and stay hidden on re-trigger', () => {
      component.onDismiss();
      expect(component.visible()).toBeFalse();

      // Trigger effect again by updating notices with same notice
      noticesSignal.set([{ ...notice1 }]);
      fixture.detectChanges();
      expect(component.visible()).toBeFalse();
    });

    it('should hide modal on /admin and /maintenance routes', () => {
      routerEvents$.next(new NavigationEnd(1, '/admin', '/admin'));
      fixture.detectChanges();
      expect(component.activeNotices()).toEqual([]);
      expect(component.primaryTone()).toBe('info');
      expect(component.fingerprint()).toBe('');
      expect(component.visible()).toBeFalse();

      // Calling onDismiss when fingerprint is empty
      component.onDismiss();
      expect(component.visible()).toBeFalse();
    });

    it('should hide modal when not initialized or notices empty', () => {
      initializedSignal.set(false);
      fixture.detectChanges();
      expect(component.visible()).toBeFalse();

      initializedSignal.set(true);
      noticesSignal.set([{ message: 'No dates', tone: 'info', starts_at: null, ends_at: null }]);
      fixture.detectChanges();
      expect(component.visible()).toBeTrue();
    });

    it('should handle sessionStorage errors gracefully in isDismissed and markDismissed', () => {
      spyOn(sessionStorage, 'getItem').and.throwError('SecurityError');
      spyOn(sessionStorage, 'setItem').and.throwError('QuotaExceededError');

      noticesSignal.set([{ message: 'Storage fail', tone: 'danger', starts_at: null, ends_at: null }]);
      fixture.detectChanges();
      expect(component.visible()).toBeTrue();

      component.onDismiss();
      expect(component.visible()).toBeFalse();

      // Re-evaluate effect: inMemoryDismissed should still mark it dismissed
      noticesSignal.set([{ message: 'Storage fail', tone: 'danger', starts_at: null, ends_at: null }]);
      fixture.detectChanges();
      expect(component.visible()).toBeFalse();
    });
  });

  describe('Server platform and unnavigated router', () => {
    it('should keep visible false on server platform and handle private helpers safely', async () => {
      setup('server', false, '/home');
      await TestBed.compileComponents();
      const fixture = TestBed.createComponent(SiteNoticeModalComponent);
      const component = fixture.componentInstance;
      fixture.detectChanges();

      expect(component.visible()).toBeFalse();
      expect((component as any).isDismissed('abc')).toBeFalse();
      (component as any).markDismissed('abc');
      expect((component as any).inMemoryDismissed.has('abc')).toBeTrue();
    });
  });
});
