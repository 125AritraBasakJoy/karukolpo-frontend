import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { DeliveryService } from './delivery.service';

describe('DeliveryService', () => {
  afterEach(() => localStorage.clear());

  it('loads default and saved charges in browser, saves, and handles invalid JSON', () => {
    TestBed.configureTestingModule({
      providers: [DeliveryService, { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    const svc1 = TestBed.inject(DeliveryService);
    expect(svc1.getCharges()).toEqual({ insideDhaka: 60, outsideDhaka: 120 });

    svc1.saveCharges({ insideDhaka: 70, outsideDhaka: 130 });
    expect(svc1.getCharges()).toEqual({ insideDhaka: 70, outsideDhaka: 130 });
    expect(JSON.parse(localStorage.getItem('delivery_charges')!)).toEqual({ insideDhaka: 70, outsideDhaka: 130 });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [DeliveryService, { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    const svc2 = TestBed.inject(DeliveryService);
    expect(svc2.getCharges()).toEqual({ insideDhaka: 70, outsideDhaka: 130 });

    spyOn(console, 'error');
    localStorage.setItem('delivery_charges', '{invalid');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [DeliveryService, { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    TestBed.inject(DeliveryService);
    expect(console.error).toHaveBeenCalled();
  });

  it('skips localStorage on server platform (SSR)', () => {
    TestBed.configureTestingModule({
      providers: [DeliveryService, { provide: PLATFORM_ID, useValue: 'server' }]
    });
    const svc = TestBed.inject(DeliveryService);
    svc.saveCharges({ insideDhaka: 50, outsideDhaka: 100 });
    expect(svc.getCharges()).toEqual({ insideDhaka: 50, outsideDhaka: 100 });
  });
});
