import { TestBed } from '@angular/core/testing';
import { GtagService } from './gtag.service';

describe('GtagService', () => {
  let service: GtagService;
  let origGtag: any;

  beforeEach(() => {
    origGtag = window.gtag;
    TestBed.configureTestingModule({ providers: [GtagService] });
    service = TestBed.inject(GtagService);
  });

  afterEach(() => {
    window.gtag = origGtag;
  });

  it('does nothing when window.gtag is not a function', () => {
    window.gtag = undefined;
    expect(() => service.trackEvent('view_item')).not.toThrow();
  });

  it('calls window.gtag with event name and params (or empty object)', () => {
    const gtagSpy = jasmine.createSpy('gtag');
    window.gtag = gtagSpy;

    service.trackEvent('add_to_cart');
    expect(gtagSpy).toHaveBeenCalledWith('event', 'add_to_cart', {});

    service.trackEvent('select_item', { id: 1 });
    expect(gtagSpy).toHaveBeenCalledWith('event', 'select_item', { id: 1 });
  });

  it('tracks purchase event with effective_price fallback and id/code fallback', () => {
    const gtagSpy = jasmine.createSpy('gtag');
    window.gtag = gtagSpy;

    service.trackPurchase('ORD-1', 500, [
      { product: { id: 10, name: 'Pot', price: 200, effective_price: 150 } as any, quantity: 2 },
      { product: { id: '', code: 'C-2', name: 'Lamp', price: 200 } as any, quantity: 1 }
    ]);

    expect(gtagSpy).toHaveBeenCalledWith('event', 'purchase', {
      transaction_id: 'ORD-1',
      value: 500,
      currency: 'BDT',
      items: [
        { item_id: 10, item_name: 'Pot', price: 150, quantity: 2 },
        { item_id: 'C-2', item_name: 'Lamp', price: 200, quantity: 1 }
      ]
    });
  });
});
