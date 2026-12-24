import { HttpRequest, HttpResponse } from '@angular/common/http';
import { of } from 'rxjs';
import { baseUrlInterceptor } from './base-url.interceptor';
import { environment } from '../../../environments/environment';

describe('baseUrlInterceptor', () => {
  const cleanBase = environment.baseUrl.endsWith('/')
    ? environment.baseUrl.slice(0, -1)
    : environment.baseUrl;

  it('skips http://, https://, assets/, and /assets/ URLs', () => {
    const urls = [
      'http://other.com/api',
      'https://other.com/api',
      'assets/data.json',
      '/assets/data.json'
    ];

    for (const url of urls) {
      const req = new HttpRequest('GET', url);
      const next = jasmine.createSpy('next').and.returnValue(of(new HttpResponse({ status: 200 })));
      baseUrlInterceptor(req, next).subscribe();
      expect(next).toHaveBeenCalledWith(req);
    }
  });

  it('prepends baseUrl to relative paths with and without leading slash', () => {
    const req1 = new HttpRequest('GET', '/products');
    const next1 = jasmine.createSpy('next').and.callFake((r: HttpRequest<unknown>) => {
      expect(r.url).toBe(`${cleanBase}/products`);
      return of(new HttpResponse({ status: 200 }));
    });
    baseUrlInterceptor(req1, next1).subscribe();

    const req2 = new HttpRequest('GET', 'orders/1');
    const next2 = jasmine.createSpy('next').and.callFake((r: HttpRequest<unknown>) => {
      expect(r.url).toBe(`${cleanBase}/orders/1`);
      return of(new HttpResponse({ status: 200 }));
    });
    baseUrlInterceptor(req2, next2).subscribe();
  });

  it('strips trailing slash from environment.baseUrl when present', () => {
    const origBase = environment.baseUrl;
    (environment as any).baseUrl = 'http://localhost:8000/';

    try {
      const req = new HttpRequest('GET', '/health');
      const next = jasmine.createSpy('next').and.callFake((r: HttpRequest<unknown>) => {
        expect(r.url).toBe('http://localhost:8000/health');
        return of(new HttpResponse({ status: 200 }));
      });
      baseUrlInterceptor(req, next).subscribe();
    } finally {
      (environment as any).baseUrl = origBase;
    }
  });
});
