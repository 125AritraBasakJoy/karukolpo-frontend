import { HttpContext, HttpErrorResponse, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { authInterceptor } from './auth.interceptor';
import { AuthService, SessionExpiredError } from '../services/auth/auth.service';
import { SKIP_AUTH_BEARER } from './http-context-tokens';
import { environment } from '../../../environments/environment';

describe('authInterceptor', () => {
  let authSpy: jasmine.SpyObj<AuthService>;

  const run = (req: HttpRequest<unknown>, next: jasmine.Spy) =>
    TestBed.runInInjectionContext(() => authInterceptor(req, next));

  beforeEach(() => {
    authSpy = jasmine.createSpyObj('AuthService', ['getAccessToken', 'ensureFreshAccessToken', 'logout']);
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: authSpy }]
    });
  });

  it('skips when SKIP_AUTH_BEARER context token is true', (done) => {
    const req = new HttpRequest('GET', `${environment.baseUrl}/admin/orders`, {
      context: new HttpContext().set(SKIP_AUTH_BEARER, true)
    });
    const next = jasmine.createSpy('next').and.returnValue(of(new HttpResponse({ status: 200 })));

    run(req, next).subscribe(() => {
      expect(next).toHaveBeenCalledWith(req);
      expect(authSpy.getAccessToken).not.toHaveBeenCalled();
      done();
    });
  });

  it('skips external URLs not matching baseUrl or /api', (done) => {
    const req = new HttpRequest('GET', 'https://example.com/data');
    const next = jasmine.createSpy('next').and.returnValue(of(new HttpResponse({ status: 200 })));

    run(req, next).subscribe(() => {
      expect(next).toHaveBeenCalledWith(req);
      expect(authSpy.getAccessToken).not.toHaveBeenCalled();
      done();
    });
  });

  it('attaches Bearer token when access token exists for /api requests', (done) => {
    authSpy.getAccessToken.and.returnValue('token-123');
    const req = new HttpRequest('GET', '/api/admin/orders');
    const next = jasmine.createSpy('next').and.callFake((r: HttpRequest<unknown>) => {
      expect(r.headers.get('Authorization')).toBe('Bearer token-123');
      return of(new HttpResponse({ status: 200 }));
    });

    run(req, next).subscribe(() => done());
  });

  it('sends request without Authorization header when access token is null', (done) => {
    authSpy.getAccessToken.and.returnValue(null);
    const req = new HttpRequest('GET', `${environment.baseUrl}/products`);
    const next = jasmine.createSpy('next').and.callFake((r: HttpRequest<unknown>) => {
      expect(r.headers.has('Authorization')).toBeFalse();
      return of(new HttpResponse({ status: 200 }));
    });

    run(req, next).subscribe(() => done());
  });

  it('passes through non-401 errors without refreshing', (done) => {
    authSpy.getAccessToken.and.returnValue('token-123');
    const err = new HttpErrorResponse({ status: 500, statusText: 'Server Error' });
    const req = new HttpRequest('GET', `${environment.baseUrl}/admin/orders`);
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => err));

    run(req, next).subscribe({
      error: (e) => {
        expect(e).toBe(err);
        expect(authSpy.ensureFreshAccessToken).not.toHaveBeenCalled();
        done();
      }
    });
  });

  it('passes through 401 when no token was sent', (done) => {
    authSpy.getAccessToken.and.returnValue(null);
    const err = new HttpErrorResponse({ status: 401 });
    const req = new HttpRequest('GET', `${environment.baseUrl}/admin/orders`);
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => err));

    run(req, next).subscribe({
      error: (e) => {
        expect(e).toBe(err);
        expect(authSpy.ensureFreshAccessToken).not.toHaveBeenCalled();
        done();
      }
    });
  });

  it('passes through 401 on auth endpoints (/admin/login, /admin/refresh, /admin/logout)', (done) => {
    authSpy.getAccessToken.and.returnValue('token-123');
    const err = new HttpErrorResponse({ status: 401 });
    const req = new HttpRequest('POST', `${environment.baseUrl}/admin/refresh?x=1`, {});
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => err));

    run(req, next).subscribe({
      error: (e) => {
        expect(e).toBe(err);
        expect(authSpy.ensureFreshAccessToken).not.toHaveBeenCalled();
        done();
      }
    });
  });

  it('refreshes token on 401 and retries request with new token', (done) => {
    authSpy.getAccessToken.and.returnValue('old-token');
    authSpy.ensureFreshAccessToken.and.resolveTo('new-token');
    const err = new HttpErrorResponse({ status: 401 });
    const req = new HttpRequest('GET', `${environment.baseUrl}/admin/orders`);

    let callCount = 0;
    const next = jasmine.createSpy('next').and.callFake((r: HttpRequest<unknown>) => {
      callCount++;
      if (callCount === 1) {
        expect(r.headers.get('Authorization')).toBe('Bearer old-token');
        return throwError(() => err);
      }
      expect(r.headers.get('Authorization')).toBe('Bearer new-token');
      return of(new HttpResponse({ status: 200 }));
    });

    run(req, next).subscribe(() => {
      expect(authSpy.ensureFreshAccessToken).toHaveBeenCalledWith('old-token');
      expect(callCount).toBe(2);
      done();
    });
  });

  it('calls logout and rethrows original 401 when refresh rejects with SessionExpiredError', (done) => {
    authSpy.getAccessToken.and.returnValue('old-token');
    authSpy.ensureFreshAccessToken.and.rejectWith(new SessionExpiredError());
    const err = new HttpErrorResponse({ status: 401 });
    const req = new HttpRequest('GET', `${environment.baseUrl}/admin/orders`);
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => err));

    run(req, next).subscribe({
      error: (e) => {
        expect(authSpy.logout).toHaveBeenCalled();
        expect(e).toBe(err);
        done();
      }
    });
  });

  it('does not call logout and rethrows original 401 when refresh rejects with non-SessionExpiredError', (done) => {
    authSpy.getAccessToken.and.returnValue('old-token');
    authSpy.ensureFreshAccessToken.and.rejectWith(new Error('Network down'));
    const err = new HttpErrorResponse({ status: 401 });
    const req = new HttpRequest('GET', `${environment.baseUrl}/admin/orders`);
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => err));

    run(req, next).subscribe({
      error: (e) => {
        expect(authSpy.logout).not.toHaveBeenCalled();
        expect(e).toBe(err);
        done();
      }
    });
  });
});
