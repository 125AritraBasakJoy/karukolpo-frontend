import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { AuthService, SessionExpiredError } from './auth.service';
import { CategoryService } from '../category/category.service';
import { ADMIN_API } from './admin.api';

function makeJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = btoa(JSON.stringify(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return `${header}.${body}.sig`;
}

async function waitForRefreshRequest(httpMock: HttpTestingController, url = ADMIN_API.REFRESH) {
  for (let i = 0; i < 50; i++) {
    const matches = httpMock.match(url);
    if (matches.length > 0) {
      return matches[0];
    }
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  return httpMock.expectOne(url);
}

describe('ADMIN_API', () => {
  it('exposes expected endpoint paths', () => {
    expect(ADMIN_API.BASE).toBe('admin');
    expect(ADMIN_API.LOGIN).toBe('admin/login');
    expect(ADMIN_API.REFRESH).toBe('admin/refresh');
    expect(ADMIN_API.LOGOUT).toBe('admin/logout');
    expect(ADMIN_API.FORGOT_PASSWORD).toBe('admin/forgot-password');
    expect(ADMIN_API.RESET_PASSWORD).toBe('admin/reset-password');
  });
});

describe('AuthService (browser)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let routerSpy: { navigate: jasmine.Spy };
  let categorySpy: { clearCache: jasmine.Spy };
  let docListeners: Array<{ type: string; fn: EventListenerOrEventListenerObject }> = [];
  let winListeners: Array<{ type: string; fn: EventListenerOrEventListenerObject }> = [];

  beforeEach(() => {
    localStorage.clear();
    docListeners = [];
    winListeners = [];
    const origDocAdd = document.addEventListener.bind(document);
    const origWinAdd = window.addEventListener.bind(window);
    spyOn(document, 'addEventListener').and.callFake((type: any, fn: any, opts?: any) => {
      docListeners.push({ type, fn });
      return origDocAdd(type, fn, opts);
    });
    spyOn(window, 'addEventListener').and.callFake((type: any, fn: any, opts?: any) => {
      winListeners.push({ type, fn });
      return origWinAdd(type, fn, opts);
    });

    routerSpy = { navigate: jasmine.createSpy('navigate') };
    categorySpy = { clearCache: jasmine.createSpy('clearCache') };

    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: routerSpy },
        { provide: CategoryService, useValue: categorySpy }
      ]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    docListeners.forEach(l => document.removeEventListener(l.type, l.fn));
    winListeners.forEach(l => window.removeEventListener(l.type, l.fn));
    httpMock.verify();
    localStorage.clear();
  });

  it('initializes authenticated state when adminToken exists in localStorage', () => {
    localStorage.setItem('adminToken', 'existing-token');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Router, useValue: routerSpy },
        { provide: CategoryService, useValue: categorySpy }
      ]
    });
    const freshService = TestBed.inject(AuthService);
    expect(freshService.isAuthenticated()).toBeTrue();
    expect(freshService.getAccessToken()).toBe('existing-token');
    TestBed.inject(HttpTestingController).verify();
  });

  it('gets access and refresh tokens from localStorage', () => {
    expect(service.getAccessToken()).toBeNull();
    expect(service.getRefreshToken()).toBeNull();

    localStorage.setItem('adminToken', 'acc');
    localStorage.setItem('adminRefreshToken', 'ref');

    expect(service.getAccessToken()).toBe('acc');
    expect(service.getRefreshToken()).toBe('ref');
  });

  it('logs in, stores both tokens, updates auth state, and clears category cache', () => {
    let responseBody: any;
    service.login('admin@example.com', 'secret').subscribe(res => (responseBody = res));

    const req = httpMock.expectOne(ADMIN_API.LOGIN);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      email: 'admin@example.com',
      username: 'admin@example.com',
      password: 'secret'
    });
    req.flush({ access_token: 'acc-1', refresh_token: 'ref-1', token_type: 'bearer' });

    expect(responseBody.access_token).toBe('acc-1');
    expect(localStorage.getItem('adminToken')).toBe('acc-1');
    expect(localStorage.getItem('adminRefreshToken')).toBe('ref-1');
    expect(service.isAuthenticated()).toBeTrue();
    expect(categorySpy.clearCache).toHaveBeenCalled();
  });

  it('logs in without refresh_token and handles response without access_token', () => {
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ access_token: 'acc-only', token_type: 'bearer' });
    expect(localStorage.getItem('adminToken')).toBe('acc-only');
    expect(localStorage.getItem('adminRefreshToken')).toBeNull();

    localStorage.clear();
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ token_type: 'bearer' });
    expect(localStorage.getItem('adminToken')).toBeNull();

    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush(null);
    expect(localStorage.getItem('adminToken')).toBeNull();
  });

  it('returns current token without network call if token changed since staleToken', async () => {
    localStorage.setItem('adminToken', 'new-token');
    const token = await service.ensureFreshAccessToken('old-stale-token');
    expect(token).toBe('new-token');
    httpMock.expectNone(ADMIN_API.REFRESH);
  });

  it('refreshes token under lock, deduplicates concurrent calls, and updates localStorage', async () => {
    localStorage.setItem('adminToken', 'stale-token');
    localStorage.setItem('adminRefreshToken', 'valid-refresh');

    const p1 = service.ensureFreshAccessToken('stale-token');
    const p2 = service.ensureFreshAccessToken('stale-token');
    expect(p1).toBe(p2);

    const req = await waitForRefreshRequest(httpMock);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refresh_token: 'valid-refresh' });
    req.flush({ access_token: 'refreshed-token', refresh_token: 'next-refresh' });

    const [r1, r2] = await Promise.all([p1, p2]);
    expect(r1).toBe('refreshed-token');
    expect(r2).toBe('refreshed-token');
    expect(localStorage.getItem('adminToken')).toBe('refreshed-token');
    expect(localStorage.getItem('adminRefreshToken')).toBe('next-refresh');
  });

  it('returns updated token inside lock if another tab refreshed while waiting', async () => {
    localStorage.setItem('adminToken', 'stale-token');
    const locksDesc = Object.getOwnPropertyDescriptor(navigator, 'locks');
    spyOn(service as any, 'withRefreshLock').and.callFake(async (run: () => Promise<string>) => {
      localStorage.setItem('adminToken', 'tab2-token');
      return run();
    });

    const result = await service.ensureFreshAccessToken('stale-token');
    expect(result).toBe('tab2-token');
    httpMock.expectNone(ADMIN_API.REFRESH);
    if (locksDesc) {
      // no-op, just keeping lint clean
    }
  });

  it('works when navigator.locks is unavailable', async () => {
    const origLocks = (navigator as any).locks;
    try {
      Object.defineProperty(navigator, 'locks', { value: undefined, configurable: true });
    } catch {
      // fallback if non-configurable
    }
    localStorage.setItem('adminToken', 'stale-token');
    localStorage.setItem('adminRefreshToken', 'valid-refresh');

    const p = service.ensureFreshAccessToken('stale-token');
    const req = await waitForRefreshRequest(httpMock);
    req.flush({ access_token: 'new-acc', refresh_token: 'new-ref' });
    expect(await p).toBe('new-acc');

    try {
      Object.defineProperty(navigator, 'locks', { value: origLocks, configurable: true });
    } catch {
      // ignore
    }
  });

  it('throws SessionExpiredError when no refresh token exists', async () => {
    localStorage.setItem('adminToken', 'stale-token');
    await expectAsync(service.refreshAccessToken()).toBeRejectedWith(jasmine.any(SessionExpiredError));
    httpMock.expectNone(ADMIN_API.REFRESH);
  });

  it('throws SessionExpiredError when refresh returns 401', async () => {
    localStorage.setItem('adminToken', 'stale-token');
    localStorage.setItem('adminRefreshToken', 'expired-refresh');

    const refreshPromise = service.ensureFreshAccessToken('stale-token');
    const req = await waitForRefreshRequest(httpMock);
    req.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });

    await expectAsync(refreshPromise).toBeRejectedWith(jasmine.any(SessionExpiredError));
  });

  it('rethrows non-401 HTTP errors during refresh', async () => {
    localStorage.setItem('adminToken', 'stale-token');
    localStorage.setItem('adminRefreshToken', 'valid-refresh');

    const refreshPromise = service.ensureFreshAccessToken('stale-token');
    const req = await waitForRefreshRequest(httpMock);
    req.flush('Server Error', { status: 500, statusText: 'Server Error' });

    await expectAsync(refreshPromise).toBeRejected();
  });

  it('rethrows non-HttpErrorResponse errors during refresh (e.g. generic error)', async () => {
    localStorage.setItem('adminToken', 'stale-token');
    localStorage.setItem('adminRefreshToken', 'valid-refresh');

    const refreshPromise = service.ensureFreshAccessToken('stale-token');
    const req = await waitForRefreshRequest(httpMock);
    req.error(new ProgressEvent('error'));

    await expectAsync(refreshPromise).toBeRejected();
  });

  it('notifies backend on logout when refresh token is present and ignores backend error', () => {
    localStorage.setItem('adminToken', 'token-123');
    localStorage.setItem('adminRefreshToken', 'refresh-123');

    service.logout();

    const req = httpMock.expectOne(ADMIN_API.LOGOUT);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ refresh_token: 'refresh-123' });
    req.flush('err', { status: 500, statusText: 'Server Error' });

    expect(localStorage.getItem('adminToken')).toBeNull();
    expect(localStorage.getItem('adminRefreshToken')).toBeNull();
    expect(service.isAuthenticated()).toBeFalse();
    expect(categorySpy.clearCache).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/login']);
  });

  it('logs out without backend call when no refresh token is stored', () => {
    service.logout();
    httpMock.expectNone(ADMIN_API.LOGOUT);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/login']);
  });

  it('handles storage event for cross-tab logout', () => {
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ access_token: 't1', token_type: 'bearer' });
    expect(service.isAuthenticated()).toBeTrue();

    // Token still present -> should not log out
    window.dispatchEvent(new StorageEvent('storage', { key: 'adminToken' }));
    expect(service.isAuthenticated()).toBeTrue();

    // Unrelated key -> should not log out
    localStorage.removeItem('adminToken');
    window.dispatchEvent(new StorageEvent('storage', { key: 'otherKey' }));
    expect(service.isAuthenticated()).toBeTrue();

    // adminToken removed -> logs out
    window.dispatchEvent(new StorageEvent('storage', { key: 'adminToken' }));
    expect(service.isAuthenticated()).toBeFalse();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/login']);

    // key === null when logged in -> logs out
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ access_token: 't2', token_type: 'bearer' });
    localStorage.removeItem('adminToken');
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(service.isAuthenticated()).toBeFalse();

    // Storage event when already logged out -> no-op
    window.dispatchEvent(new StorageEvent('storage', { key: 'adminToken' }));
    expect(service.isAuthenticated()).toBeFalse();
  });

  it('handles visibilitychange to proactively refresh expiring token or logout on SessionExpiredError', async () => {
    const visSpy = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('hidden');

    // Hidden -> no-op
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(ADMIN_API.REFRESH);

    // Visible but not authenticated -> no-op
    visSpy.and.returnValue('visible');
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(ADMIN_API.REFRESH);

    // Authenticated with non-JWT token -> jwtExpiry returns null -> no-op
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ access_token: 'invalid-jwt', token_type: 'bearer' });
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(ADMIN_API.REFRESH);

    // Authenticated with JWT without numeric exp -> jwtExpiry returns null -> no-op
    const noExpJwt = makeJwt({ sub: 'admin' });
    localStorage.setItem('adminToken', noExpJwt);
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(ADMIN_API.REFRESH);

    // Authenticated with JWT far from expiry -> no-op
    const farJwt = makeJwt({ exp: Math.floor(Date.now() / 1000) + 3600 });
    localStorage.setItem('adminToken', farJwt);
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(ADMIN_API.REFRESH);

    // Authenticated with expiring JWT -> triggers refresh; 401 causes logout
    const soonJwt = makeJwt({ exp: Math.floor(Date.now() / 1000) + 10 });
    localStorage.setItem('adminToken', soonJwt);
    localStorage.setItem('adminRefreshToken', 'ref-exp');
    document.dispatchEvent(new Event('visibilitychange'));

    const req = await waitForRefreshRequest(httpMock);
    req.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });
    await new Promise(resolve => setTimeout(resolve, 10));
    // logout triggered, which fires best-effort POST admin/logout
    const logoutReq = httpMock.expectOne(ADMIN_API.LOGOUT);
    logoutReq.flush({});
    expect(service.isAuthenticated()).toBeFalse();

    // Authenticated flag true but token missing from localStorage -> token ? ... : null branch
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ access_token: 't-temp', token_type: 'bearer' });
    localStorage.removeItem('adminToken');
    document.dispatchEvent(new Event('visibilitychange'));
    httpMock.expectNone(ADMIN_API.REFRESH);
  });

  it('visibilitychange ignores non-SessionExpiredError from ensureFreshAccessToken', async () => {
    spyOnProperty(document, 'visibilityState', 'get').and.returnValue('visible');
    const soonJwt = makeJwt({ exp: Math.floor(Date.now() / 1000) + 10 });
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ access_token: soonJwt, refresh_token: 'ref-1', token_type: 'bearer' });

    document.dispatchEvent(new Event('visibilitychange'));
    const req = await waitForRefreshRequest(httpMock);
    req.flush('Server error', { status: 503, statusText: 'Unavailable' });
    await new Promise(resolve => setTimeout(resolve, 10));
    expect(service.isAuthenticated()).toBeTrue();
  });

  it('sends forgotPassword and resetPassword requests', () => {
    service.forgotPassword('admin@example.com').subscribe();
    const forgotReq = httpMock.expectOne(ADMIN_API.FORGOT_PASSWORD);
    expect(forgotReq.request.method).toBe('POST');
    expect(forgotReq.request.body).toEqual({ email: 'admin@example.com' });
    forgotReq.flush({ ok: true });

    service.resetPassword('tok-1', 'newPass123').subscribe();
    const resetReq = httpMock.expectOne(ADMIN_API.RESET_PASSWORD);
    expect(resetReq.request.method).toBe('POST');
    expect(resetReq.request.body).toEqual({ token: 'tok-1', new_password: 'newPass123' });
    resetReq.flush({ ok: true });
  });
});

describe('AuthService (SSR / server platform)', () => {
  let service: AuthService;
  let httpMock: HttpTestingController;
  let routerSpy: { navigate: jasmine.Spy };
  let categorySpy: { clearCache: jasmine.Spy };

  beforeEach(() => {
    routerSpy = { navigate: jasmine.createSpy('navigate') };
    categorySpy = { clearCache: jasmine.createSpy('clearCache') };
    TestBed.configureTestingModule({
      providers: [
        AuthService,
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: PLATFORM_ID, useValue: 'server' },
        { provide: Router, useValue: routerSpy },
        { provide: CategoryService, useValue: categorySpy }
      ]
    });
    service = TestBed.inject(AuthService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('returns null/false for token and auth checks on server', () => {
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.getAccessToken()).toBeNull();
    expect(service.getRefreshToken()).toBeNull();
    expect((service as any).hasToken()).toBeFalse();
  });

  it('does not access localStorage on login or logout on server', () => {
    service.login('a@b.com', 'pw').subscribe();
    httpMock.expectOne(ADMIN_API.LOGIN).flush({ access_token: 't', refresh_token: 'r', token_type: 'bearer' });
    expect(service.isAuthenticated()).toBeFalse();

    service.logout();
    httpMock.expectNone(ADMIN_API.LOGOUT);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/login']);
  });
});
