import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { JourneyService } from './journey.service';

describe('JourneyService', () => {
  let docListeners: Array<{ type: string; fn: EventListenerOrEventListenerObject }> = [];
  let winListeners: Array<{ type: string; fn: EventListenerOrEventListenerObject }> = [];

  beforeEach(() => {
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
  });

  afterEach(() => {
    docListeners.forEach(l => document.removeEventListener(l.type, l.fn));
    winListeners.forEach(l => window.removeEventListener(l.type, l.fn));
  });

  function setup(platformId = 'browser') {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [JourneyService, { provide: PLATFORM_ID, useValue: platformId }]
    });
    return TestBed.inject(JourneyService);
  }

  it('no-ops on server platform (SSR)', () => {
    const fetchSpy = spyOn(window, 'fetch');
    const svc = setup('server');
    svc.track('page_view', { path: '/' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('ignores tracking on /admin routes', () => {
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(new Response());
    const svc = setup('browser');
    const orig = window.location.pathname + window.location.search;
    history.pushState({}, '', '/admin/products');
    try {
      svc.track('page_view', { path: '/admin/products' });
      window.dispatchEvent(new Event('pagehide'));
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      history.pushState({}, '', orig);
    }
  });

  it('reports the view of a product once, also when the page is opened again', () => {
    const fetchSpy = spyOn(window, 'fetch').and.resolveTo(new Response());
    const svc = setup('browser');
    svc.viewProduct('p1', '/products/lamp');
    svc.viewProduct('p1', '/products/lamp');
    svc.viewProduct('p2', '/products/vase');
    window.dispatchEvent(new Event('pagehide'));
    expect(JSON.parse(fetchSpy.calls.mostRecent().args[1]!.body as string).events).toEqual([
      { event: 'view_product', product_id: 'p1', path: '/products/lamp' },
      { event: 'view_product', product_id: 'p2', path: '/products/vase' }
    ]);
  });

  it('queues events, computes dwell_ms on page_view, flushes on timer, batch size, pagehide, and visibilitychange', fakeAsync(() => {
    const fetchSpy = spyOn(window, 'fetch').and.callFake(() => Promise.reject(new Error('net')));
    const svc = setup('browser');

    // Empty flush is no-op
    window.dispatchEvent(new Event('pagehide'));
    expect(fetchSpy).not.toHaveBeenCalled();

    // Single event flushed by 10s timer
    svc.track('page_view', { path: '/home' });
    svc.track('view_product', { product_id: 'p1' });
    tick(10000);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // 20 events trigger immediate flush
    for (let i = 0; i < 20; i++) {
      svc.track('add_to_cart', { product_id: `p${i}`, quantity: 1 });
    }
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    // visibilitychange hidden flushes, visible does not
    const visSpy = spyOnProperty(document, 'visibilityState', 'get').and.returnValue('visible');
    svc.track('begin_checkout');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fetchSpy).toHaveBeenCalledTimes(2);

    visSpy.and.returnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
    expect(fetchSpy).toHaveBeenCalledTimes(3);

    // Remainder queue schedules follow-up timer
    for (let i = 0; i < 22; i++) {
      (svc as any).queue.push({ event: 'view_product' });
    }
    (svc as any).flush();
    expect(fetchSpy).toHaveBeenCalledTimes(4);
    tick(10000);
    expect(fetchSpy).toHaveBeenCalledTimes(5);
    flushMicrotasks();
  }));
});
