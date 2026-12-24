import { HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { maintenanceInterceptor } from './maintenance.interceptor';
import { MaintenanceService } from '../services/maintenance/maintenance.service';
import { environment } from '../../../environments/environment';

describe('maintenanceInterceptor', () => {
  let maintenanceSpy: jasmine.SpyObj<MaintenanceService>;
  let routerMock: { url: string; navigate: jasmine.Spy };

  const run = (req: HttpRequest<unknown>, next: jasmine.Spy) =>
    TestBed.runInInjectionContext(() => maintenanceInterceptor(req, next));

  beforeEach(() => {
    maintenanceSpy = jasmine.createSpyObj('MaintenanceService', ['applyBlockedState']);
    routerMock = {
      url: '/products',
      navigate: jasmine.createSpy('navigate')
    };

    TestBed.configureTestingModule({
      providers: [
        { provide: MaintenanceService, useValue: maintenanceSpy },
        { provide: Router, useValue: routerMock }
      ]
    });
  });

  it('skips non-API URLs', (done) => {
    const req = new HttpRequest('GET', 'https://external.com/test');
    const next = jasmine.createSpy('next').and.returnValue(of(new HttpResponse({ status: 200 })));
    run(req, next).subscribe(() => {
      expect(maintenanceSpy.applyBlockedState).not.toHaveBeenCalled();
      done();
    });
  });

  it('skips /admin and /maintenance API traffic', (done) => {
    const req1 = new HttpRequest('GET', `${environment.baseUrl}/admin/orders`);
    const req2 = new HttpRequest('GET', `${environment.baseUrl}/maintenance`);
    const next = jasmine.createSpy('next').and.returnValue(of(new HttpResponse({ status: 200 })));

    run(req1, next).subscribe(() => {
      run(req2, next).subscribe(() => {
        expect(maintenanceSpy.applyBlockedState).not.toHaveBeenCalled();
        done();
      });
    });
  });

  it('applies blocked state and navigates to /maintenance on 503 with maintenance: true', (done) => {
    const req = new HttpRequest('GET', `${environment.baseUrl}/products`);
    const err = new HttpErrorResponse({
      status: 503,
      error: { maintenance: true, message: 'Down for upgrade', ends_at: '2026-12-31T00:00:00Z' }
    });
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => err));

    run(req, next).subscribe({
      error: (e) => {
        expect(e).toBe(err);
        expect(maintenanceSpy.applyBlockedState).toHaveBeenCalledWith({
          message: 'Down for upgrade',
          ends_at: '2026-12-31T00:00:00Z'
        });
        expect(routerMock.navigate).toHaveBeenCalledWith(['/maintenance']);
        done();
      }
    });
  });

  it('defaults message and ends_at to null and skips navigate when already on /maintenance', (done) => {
    routerMock.url = '/maintenance';
    const req = new HttpRequest('GET', '/api/products');
    const err = new HttpErrorResponse({
      status: 503,
      error: { maintenance: true }
    });
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => err));

    run(req, next).subscribe({
      error: (e) => {
        expect(e).toBe(err);
        expect(maintenanceSpy.applyBlockedState).toHaveBeenCalledWith({
          message: null,
          ends_at: null
        });
        expect(routerMock.navigate).not.toHaveBeenCalled();
        done();
      }
    });
  });

  it('does not apply blocked state for non-maintenance 503 or other HTTP errors', (done) => {
    const req = new HttpRequest('GET', `${environment.baseUrl}/products`);
    const err1 = new HttpErrorResponse({ status: 503, error: { maintenance: false } });
    const err2 = new HttpErrorResponse({ status: 500, error: null });
    const next = jasmine.createSpy('next').and.returnValues(
      throwError(() => err1),
      throwError(() => err2)
    );

    run(req, next).subscribe({
      error: () => {
        run(req, next).subscribe({
          error: () => {
            expect(maintenanceSpy.applyBlockedState).not.toHaveBeenCalled();
            expect(routerMock.navigate).not.toHaveBeenCalled();
            done();
          }
        });
      }
    });
  });
});
