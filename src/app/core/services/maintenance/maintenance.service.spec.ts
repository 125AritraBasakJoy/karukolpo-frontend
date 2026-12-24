import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { HttpContext } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { MaintenanceService } from './maintenance.service';
import { MAINTENANCE_API } from './maintenance.api';
import { ApiService } from '../api/api.service';
import { SiteConfigService } from '../site-config/site-config.service';
import { SKIP_GLOBAL_LOADER, SKIP_AUTH_BEARER } from '../../interceptors/http-context-tokens';

describe('MAINTENANCE_API & MaintenanceService', () => {
  let apiSpy: jasmine.SpyObj<ApiService>;
  let siteConfigSpy: jasmine.SpyObj<SiteConfigService>;

  function setup(platformId = 'browser') {
    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'put']);
    siteConfigSpy = jasmine.createSpyObj('SiteConfigService', ['updateConfig']);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        MaintenanceService,
        { provide: ApiService, useValue: apiSpy },
        { provide: SiteConfigService, useValue: siteConfigSpy },
        { provide: PLATFORM_ID, useValue: platformId }
      ]
    });
    return TestBed.inject(MaintenanceService);
  }

  it('exposes MAINTENANCE_API endpoints', () => {
    expect(MAINTENANCE_API.BASE).toBe('maintenance');
    expect(MAINTENANCE_API.ADMIN_BASE).toBe('admin/maintenance');
    expect(MAINTENANCE_API.STATUS).toBe('maintenance');
    expect(MAINTENANCE_API.ADMIN_READ).toBe('admin/maintenance');
    expect(MAINTENANCE_API.ADMIN_UPDATE).toBe('admin/maintenance');
  });

  it('refreshStatus, getAdminState, updateAdminState, and applyBlockedState call expected APIs', () => {
    const svc = setup('browser');
    apiSpy.get.and.returnValue(of({ enabled: false, message: null, ends_at: null }));
    svc.refreshStatus().subscribe();
    const ctx = apiSpy.get.calls.mostRecent().args[1]?.context as HttpContext;
    expect(ctx.get(SKIP_GLOBAL_LOADER)).toBeTrue();
    expect(ctx.get(SKIP_AUTH_BEARER)).toBeTrue();

    apiSpy.get.and.returnValue(of({ enabled: true, message: 'Maint', ends_at: null, updated_at: null, updated_by: null }));
    svc.getAdminState().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(MAINTENANCE_API.ADMIN_READ);

    apiSpy.put.and.returnValue(of({ enabled: true, message: 'Down', ends_at: null, updated_at: null, updated_by: null }));
    svc.updateAdminState({ enabled: true, message: 'Down' }).subscribe();
    expect(apiSpy.put).toHaveBeenCalledWith(MAINTENANCE_API.ADMIN_UPDATE, { enabled: true, message: 'Down' });

    svc.applyBlockedState({ message: 'Updating' });
    expect(svc.status()).toEqual({ enabled: true, message: 'Updating', ends_at: null });
    expect(siteConfigSpy.updateConfig).toHaveBeenCalledWith({ isMaintenanceMode: true });

    svc.applyBlockedState(null);
    expect(svc.status()).toEqual({ enabled: true, message: null, ends_at: null });
  });

  it('skips polling on server platform and on /admin routes', () => {
    const ssr = setup('server');
    ssr.startPolling();
    expect(apiSpy.get).not.toHaveBeenCalled();

    const browserSvc = setup('browser');
    const origHref = window.location.pathname + window.location.search;
    history.pushState({}, '', '/admin/dashboard');
    try {
      browserSvc.startPolling();
      expect(apiSpy.get).not.toHaveBeenCalled();
    } finally {
      history.pushState({}, '', origHref);
    }
  });

  it('polls on browser, respects hidden/disabled/admin guards, and stops cleanly', fakeAsync(() => {
    const svc = setup('browser');
    apiSpy.get.and.returnValue(of({ enabled: true, message: 'Back soon', ends_at: null }));

    svc.startPolling();
    // Second call is a no-op
    svc.startPolling();
    expect(apiSpy.get).toHaveBeenCalledTimes(1);

    // Tick with hidden = true -> skipped
    const hiddenSpy = spyOnProperty(document, 'hidden', 'get').and.returnValue(true);
    tick(60000);
    expect(apiSpy.get).toHaveBeenCalledTimes(1);

    // Tick on /admin route -> skipped
    hiddenSpy.and.returnValue(false);
    const origHref = window.location.pathname + window.location.search;
    history.pushState({}, '', '/admin/orders');
    try {
      tick(60000);
      expect(apiSpy.get).toHaveBeenCalledTimes(1);
    } finally {
      history.pushState({}, '', origHref);
    }

    // Tick when enabled & visible -> refreshes, handles error silently
    apiSpy.get.and.returnValue(throwError(() => new Error('offline')));
    tick(60000);
    expect(apiSpy.get).toHaveBeenCalledTimes(2);

    // Tick when enabled & visible -> refreshes and disables maintenance
    apiSpy.get.and.returnValue(of({ enabled: false, message: null, ends_at: null }));
    tick(60000);
    expect(apiSpy.get).toHaveBeenCalledTimes(3);
    expect(svc.status().enabled).toBeFalse();

    // Tick when disabled -> skipped
    tick(60000);
    expect(apiSpy.get).toHaveBeenCalledTimes(3);

    svc.stopPolling();
    svc.stopPolling(); // idempotent
  }));

  it('handles initial refreshStatus error when starting polling', fakeAsync(() => {
    const svc = setup('browser');
    apiSpy.get.and.returnValue(throwError(() => new Error('down')));
    svc.startPolling();
    expect(apiSpy.get).toHaveBeenCalledTimes(1);
    svc.stopPolling();
  }));
});
