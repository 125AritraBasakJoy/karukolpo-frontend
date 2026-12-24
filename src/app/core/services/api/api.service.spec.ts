import { HttpContext, HttpHeaders, HttpParams } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ApiService } from './api.service';
import { SKIP_GLOBAL_LOADER } from '../../interceptors/http-context-tokens';

describe('ApiService', () => {
  let service: ApiService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [ApiService, provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ApiService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('performs GET request with optional options', () => {
    const params = new HttpParams().set('q', 'art');
    const context = new HttpContext().set(SKIP_GLOBAL_LOADER, true);
    service.get<{ ok: boolean }>('/products', { params, context }).subscribe(res => {
      expect(res).toEqual({ ok: true });
    });

    const req = httpMock.expectOne(r => r.url === '/products' && r.params.get('q') === 'art');
    expect(req.request.method).toBe('GET');
    expect(req.request.context.get(SKIP_GLOBAL_LOADER)).toBeTrue();
    req.flush({ ok: true });
  });

  it('performs getResponse observing full HttpResponse', () => {
    service.getResponse<string[]>('/orders').subscribe(res => {
      expect(res.body).toEqual(['o1']);
      expect(res.headers.get('X-Total-Count')).toBe('1');
    });

    const req = httpMock.expectOne('/orders');
    expect(req.request.method).toBe('GET');
    req.flush(['o1'], { headers: { 'X-Total-Count': '1' } });
  });

  it('performs getBlob with responseType blob and observe response', () => {
    const blob = new Blob(['pdf-content'], { type: 'application/pdf' });
    service.getBlob('/invoice/1').subscribe(res => {
      expect(res.body).toEqual(blob);
    });

    const req = httpMock.expectOne('/invoice/1');
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(blob);
  });

  it('performs POST request', () => {
    service.post<{ id: number }>('/orders', { item: 1 }, { headers: new HttpHeaders({ 'X-Test': '1' }) }).subscribe(res => {
      expect(res).toEqual({ id: 10 });
    });

    const req = httpMock.expectOne('/orders');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ item: 1 });
    expect(req.request.headers.get('X-Test')).toBe('1');
    req.flush({ id: 10 });
  });

  it('performs PUT request', () => {
    service.put<{ updated: boolean }>('/orders/1', { status: 'done' }).subscribe(res => {
      expect(res).toEqual({ updated: true });
    });

    const req = httpMock.expectOne('/orders/1');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ status: 'done' });
    req.flush({ updated: true });
  });

  it('performs PATCH request', () => {
    service.patch<{ patched: boolean }>('/orders/1', { status: 'shipped' }).subscribe(res => {
      expect(res).toEqual({ patched: true });
    });

    const req = httpMock.expectOne('/orders/1');
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ status: 'shipped' });
    req.flush({ patched: true });
  });

  it('performs DELETE request with default and custom options', () => {
    service.delete<{ deleted: boolean }>('/orders/1').subscribe(res => {
      expect(res).toEqual({ deleted: true });
    });
    const req1 = httpMock.expectOne('/orders/1');
    expect(req1.request.method).toBe('DELETE');
    req1.flush({ deleted: true });

    service.delete<{ deleted: boolean }>('/orders/2', { body: { reason: 'dup' } }).subscribe(res => {
      expect(res).toEqual({ deleted: true });
    });
    const req2 = httpMock.expectOne('/orders/2');
    expect(req2.request.method).toBe('DELETE');
    expect(req2.request.body).toEqual({ reason: 'dup' });
    req2.flush({ deleted: true });
  });
});
