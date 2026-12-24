import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { maintenanceGuard } from './maintenance.guard';
import { MaintenanceService } from '../services/maintenance/maintenance.service';

describe('maintenanceGuard', () => {
  let statusSignal = signal({ enabled: false, message: null, ends_at: null });
  let routerSpy: jasmine.SpyObj<Router>;
  const dummyRoute = {} as ActivatedRouteSnapshot;

  const runGuard = (url: string) =>
    TestBed.runInInjectionContext(() =>
      maintenanceGuard(dummyRoute, { url } as RouterStateSnapshot)
    );

  beforeEach(() => {
    statusSignal = signal({ enabled: false, message: null, ends_at: null });
    routerSpy = jasmine.createSpyObj('Router', ['parseUrl']);
    routerSpy.parseUrl.and.callFake((u: string) => ({ toString: () => u } as unknown as UrlTree));

    TestBed.configureTestingModule({
      providers: [
        { provide: MaintenanceService, useValue: { status: statusSignal } },
        { provide: Router, useValue: routerSpy }
      ]
    });
  });

  it('redirects storefront routes to /maintenance when maintenance is enabled', () => {
    statusSignal.set({ enabled: true, message: null, ends_at: null });
    const res = runGuard('/products/123');
    expect(routerSpy.parseUrl).toHaveBeenCalledWith('/maintenance');
    expect((res as UrlTree).toString()).toBe('/maintenance');
  });

  it('allows /maintenance when maintenance is enabled', () => {
    statusSignal.set({ enabled: true, message: null, ends_at: null });
    expect(runGuard('/maintenance')).toBeTrue();
    expect(routerSpy.parseUrl).not.toHaveBeenCalled();
  });

  it('allows /admin routes when maintenance is enabled', () => {
    statusSignal.set({ enabled: true, message: null, ends_at: null });
    expect(runGuard('/admin/orders')).toBeTrue();
    expect(routerSpy.parseUrl).not.toHaveBeenCalled();
  });

  it('redirects /maintenance to / when maintenance is disabled', () => {
    statusSignal.set({ enabled: false, message: null, ends_at: null });
    const res = runGuard('/maintenance');
    expect(routerSpy.parseUrl).toHaveBeenCalledWith('/');
    expect((res as UrlTree).toString()).toBe('/');
  });

  it('allows normal storefront routes when maintenance is disabled', () => {
    statusSignal.set({ enabled: false, message: null, ends_at: null });
    expect(runGuard('/cart')).toBeTrue();
    expect(routerSpy.parseUrl).not.toHaveBeenCalled();
  });
});
