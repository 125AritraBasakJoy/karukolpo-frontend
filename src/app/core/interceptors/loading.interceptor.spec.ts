import { HttpContext, HttpRequest, HttpResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { loadingInterceptor } from './loading.interceptor';
import { LoadingService } from '../services/loading/loading.service';
import { SKIP_GLOBAL_LOADER } from './http-context-tokens';

describe('loadingInterceptor', () => {
  let loadingSpy: jasmine.SpyObj<LoadingService>;

  const run = (req: HttpRequest<unknown>, next: jasmine.Spy) =>
    TestBed.runInInjectionContext(() => loadingInterceptor(req, next));

  beforeEach(() => {
    loadingSpy = jasmine.createSpyObj('LoadingService', ['setLoading']);
    TestBed.configureTestingModule({
      providers: [{ provide: LoadingService, useValue: loadingSpy }]
    });
  });

  it('skips LoadingService when SKIP_GLOBAL_LOADER is true', (done) => {
    const req = new HttpRequest('GET', '/products', {
      context: new HttpContext().set(SKIP_GLOBAL_LOADER, true)
    });
    const next = jasmine.createSpy('next').and.returnValue(of(new HttpResponse({ status: 200 })));

    run(req, next).subscribe(() => {
      expect(loadingSpy.setLoading).not.toHaveBeenCalled();
      done();
    });
  });

  it('sets loading true then false on successful completion', () => {
    const req = new HttpRequest('GET', '/products');
    const next = jasmine.createSpy('next').and.returnValue(of(new HttpResponse({ status: 200 })));

    run(req, next).subscribe();
    expect(loadingSpy.setLoading.calls.allArgs()).toEqual([[true], [false]]);
  });

  it('sets loading true then false on observable error', () => {
    const req = new HttpRequest('GET', '/products');
    const next = jasmine.createSpy('next').and.returnValue(throwError(() => new Error('fail')));

    run(req, next).subscribe({ error: () => {} });
    expect(loadingSpy.setLoading.calls.allArgs()).toEqual([[true], [false]]);
  });

  it('sets loading false and rethrows if next(req) throws synchronously', () => {
    const req = new HttpRequest('GET', '/products');
    const next = jasmine.createSpy('next').and.throwError('sync error');

    expect(() => run(req, next)).toThrowError('sync error');
    expect(loadingSpy.setLoading.calls.allArgs()).toEqual([[true], [false]]);
  });
});
