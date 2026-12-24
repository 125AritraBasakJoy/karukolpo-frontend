import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SiteNoticeService } from './site-notice.service';
import { SITE_NOTICE_API } from './site-notice.api';

describe('SITE_NOTICE_API & SiteNoticeService', () => {
  afterEach(() => localStorage.clear());

  it('exposes SITE_NOTICE_API endpoints', () => {
    expect(SITE_NOTICE_API.BASE).toBe('site-notices');
    expect(SITE_NOTICE_API.ADMIN_BASE).toBe('admin/site-notice');
    expect(SITE_NOTICE_API.PUBLIC).toBe('site-notices');
    expect(SITE_NOTICE_API.ADMIN_READ).toBe('admin/site-notice');
    expect(SITE_NOTICE_API.ADMIN_UPDATE).toBe('admin/site-notice');
  });

  it('handles SSR platform without localStorage or HTTP start', () => {
    TestBed.configureTestingModule({
      providers: [SiteNoticeService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'server' }]
    });
    const svc = TestBed.inject(SiteNoticeService);
    const httpMock = TestBed.inject(HttpTestingController);
    expect(svc.initialized()).toBeTrue();
    expect(svc.notices()).toEqual([]);
    svc.start();
    httpMock.expectNone(SITE_NOTICE_API.PUBLIC);
    httpMock.verify();
  });

  it('seeds from localStorage, filters invalid/expired notices, refreshes, schedules expiry, and handles visibilitychange', fakeAsync(() => {
    const soonEnd = new Date(Date.now() + 2000).toISOString();
    const pastEnd = new Date(Date.now() - 5000).toISOString();
    localStorage.setItem('karukolpo_site_notices', JSON.stringify([
      { message: 'Live', tone: 'info', starts_at: null, ends_at: soonEnd },
      { message: 'Expired', tone: 'info', starts_at: null, ends_at: pastEnd },
      { tone: 'info' } // invalid: no message
    ]));

    TestBed.configureTestingModule({
      providers: [SiteNoticeService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    const svc = TestBed.inject(SiteNoticeService);
    const httpMock = TestBed.inject(HttpTestingController);

    expect(svc.notices().length).toBe(1);
    expect(svc.initialized()).toBeFalse();

    svc.start();
    svc.start(); // second call is no-op

    const req1 = httpMock.expectOne(SITE_NOTICE_API.PUBLIC);
    req1.flush({
      notices: [
        { message: 'New', tone: 'success', starts_at: null, ends_at: new Date(Date.now() + 1000).toISOString() },
        { message: 'NoEnd', tone: 'warning', starts_at: null, ends_at: null }
      ]
    });
    expect(svc.initialized()).toBeTrue();
    expect(svc.notices().length).toBe(2);

    // Expiry timer fires after ~2000ms
    tick(2500);
    expect(svc.notices().length).toBe(1);
    expect(svc.notices()[0].message).toBe('NoEnd');

    // visibilitychange when hidden -> no-op
    const visSpy = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(SITE_NOTICE_API.PUBLIC);

    // visibilitychange when visible and >5m elapsed -> refetches
    visSpy.and.returnValue('visible');
    (svc as any).lastFetch = Date.now() - 6 * 60_000;
    document.dispatchEvent(new Event('visibilitychange'));
    const req2 = httpMock.expectOne(SITE_NOTICE_API.PUBLIC);
    req2.flush('err', { status: 500, statusText: 'Server Error' });
    expect(svc.notices().length).toBe(1);

    // visibilitychange when visible and <=5m elapsed -> does NOT refetch
    (svc as any).lastFetch = Date.now();
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(SITE_NOTICE_API.PUBLIC);

    // Admin endpoints
    svc.getAdmin().subscribe();
    httpMock.expectOne(SITE_NOTICE_API.ADMIN_READ).flush({ enabled: false, message: null, tone: 'info', starts_at: null, ends_at: null, state: 'off', updated_at: null, updated_by: null });

    svc.update({ enabled: true, message: 'Hi' }).subscribe();
    const patchReq = httpMock.expectOne(SITE_NOTICE_API.ADMIN_UPDATE);
    expect(patchReq.request.method).toBe('PATCH');
    patchReq.flush({ enabled: true, message: 'Hi', tone: 'info', starts_at: null, ends_at: null, state: 'live', updated_at: null, updated_by: null });

    httpMock.verify();
  }));

  it('handles invalid stored JSON, non-array storage, invalid ends_at, and localStorage.setItem errors', () => {
    localStorage.setItem('karukolpo_site_notices', '{bad');
    TestBed.configureTestingModule({
      providers: [SiteNoticeService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    const svc = TestBed.inject(SiteNoticeService);
    const httpMock = TestBed.inject(HttpTestingController);
    expect(svc.notices()).toEqual([]);

    // Non-array JSON in localStorage
    localStorage.setItem('karukolpo_site_notices', JSON.stringify({ not: 'an-array' }));
    expect((svc as any).readStored()).toEqual([]);

    // Empty localStorage returns []
    localStorage.removeItem('karukolpo_site_notices');
    expect((svc as any).readStored()).toEqual([]);

    // Invalid ends_at date string stays live and is ignored by scheduleNextExpiry
    spyOn(localStorage, 'setItem').and.throwError('quota');
    svc.refresh();
    httpMock.expectOne(SITE_NOTICE_API.PUBLIC).flush({
      notices: [{ message: 'BadDate', tone: 'info', starts_at: null, ends_at: 'not-a-date' }]
    });
    expect(svc.notices().length).toBe(1);

    svc.refresh();
    httpMock.expectOne(SITE_NOTICE_API.PUBLIC).flush({ notices: undefined as any });
    expect(svc.notices()).toEqual([]);
    httpMock.verify();
  });
});
