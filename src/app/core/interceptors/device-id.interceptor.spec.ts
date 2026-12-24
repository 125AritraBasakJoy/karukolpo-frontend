import { HttpHeaders, HttpRequest, HttpResponse } from '@angular/common/http';
import { of } from 'rxjs';
import { deviceIdInterceptor } from './device-id.interceptor';
import { environment } from '../../../environments/environment';

describe('deviceIdInterceptor', () => {
  beforeEach(() => {
    localStorage.setItem('karukolpo_device_id', 'test-device-id');
  });

  afterEach(() => {
    localStorage.removeItem('karukolpo_device_id');
  });

  const run = (req: HttpRequest<unknown>): HttpRequest<unknown> => {
    let forwarded!: HttpRequest<unknown>;
    const next = jasmine.createSpy('next').and.callFake((r: HttpRequest<unknown>) => {
      forwarded = r;
      return of(new HttpResponse({ status: 200 }));
    });
    deviceIdInterceptor(req, next).subscribe();
    return forwarded;
  };

  it('skips non-API URLs', () => {
    const req = new HttpRequest('POST', 'https://external.example.com/hook', {});
    const forwarded = run(req);
    expect(forwarded.headers.has('X-Device-Id')).toBeFalse();
  });

  it('adds X-Device-Id for write methods (POST, PUT, PATCH, DELETE)', () => {
    const req = new HttpRequest('POST', `${environment.baseUrl}/orders`, {});
    const forwarded = run(req);
    expect(forwarded.headers.get('X-Device-Id')).toBe('test-device-id');
  });

  it('adds X-Device-Id for GET/HEAD when Authorization header is present', () => {
    const req = new HttpRequest('GET', '/api/orders', {
      headers: new HttpHeaders({ Authorization: 'Bearer abc' })
    });
    const forwarded = run(req);
    expect(forwarded.headers.get('X-Device-Id')).toBe('test-device-id');
  });

  it('adds X-Device-Id for GET /admin routes', () => {
    const req = new HttpRequest('GET', `${environment.baseUrl}/admin/dashboard`);
    const forwarded = run(req);
    expect(forwarded.headers.get('X-Device-Id')).toBe('test-device-id');
  });

  it('adds X-Device-Id for GET /products/:id and /track/offers', () => {
    expect(run(new HttpRequest('GET', `${environment.baseUrl}/products/my-product?ref=1`)).headers.get('X-Device-Id')).toBe('test-device-id');
    const prevBase = environment.baseUrl;
    (environment as any).baseUrl = 'https://api.example.com';
    try {
      expect(run(new HttpRequest('GET', '/api/track/offers')).headers.get('X-Device-Id')).toBe('test-device-id');
    } finally {
      (environment as any).baseUrl = prevBase;
    }
  });

  it('does NOT add X-Device-Id for GET /products/hot-deals, /products/best-sellers, /products, HEAD, or root', () => {
    expect(run(new HttpRequest('GET', `${environment.baseUrl}/products/hot-deals`)).headers.has('X-Device-Id')).toBeFalse();
    expect(run(new HttpRequest('GET', `${environment.baseUrl}/products/best-sellers`)).headers.has('X-Device-Id')).toBeFalse();
    expect(run(new HttpRequest('GET', `${environment.baseUrl}/products`)).headers.has('X-Device-Id')).toBeFalse();
    expect(run(new HttpRequest('HEAD', `${environment.baseUrl}/products`)).headers.has('X-Device-Id')).toBeFalse();
    expect(run(new HttpRequest('GET', `${environment.baseUrl}`)).headers.has('X-Device-Id')).toBeFalse();
  });
});
