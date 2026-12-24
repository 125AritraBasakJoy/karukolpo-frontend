import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { SiteConfigService } from './site-config.service';

describe('SiteConfigService', () => {
  afterEach(() => localStorage.clear());

  it('loads saved config in browser, merges defaults, updates config, and handles invalid JSON', () => {
    localStorage.setItem('siteConfig', JSON.stringify({ siteName: 'Custom', isMaintenanceMode: true }));
    TestBed.configureTestingModule({ providers: [SiteConfigService, { provide: PLATFORM_ID, useValue: 'browser' }] });
    const svc = TestBed.inject(SiteConfigService);
    expect(svc.siteConfig().siteName).toBe('Custom');
    expect(svc.siteConfig().isMaintenanceMode).toBeTrue();

    svc.updateConfig({ hasHotDeals: false });
    expect(JSON.parse(localStorage.getItem('siteConfig')!).hasHotDeals).toBeFalse();

    spyOn(console, 'error');
    localStorage.setItem('siteConfig', '{bad');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [SiteConfigService, { provide: PLATFORM_ID, useValue: 'browser' }] });
    TestBed.inject(SiteConfigService);
    expect(console.error).toHaveBeenCalled();
  });

  it('skips localStorage on server platform (SSR)', () => {
    TestBed.configureTestingModule({ providers: [SiteConfigService, { provide: PLATFORM_ID, useValue: 'server' }] });
    const svc = TestBed.inject(SiteConfigService);
    svc.updateConfig({ siteName: 'SSR' });
    expect(svc.siteConfig().siteName).toBe('SSR');
  });
});
