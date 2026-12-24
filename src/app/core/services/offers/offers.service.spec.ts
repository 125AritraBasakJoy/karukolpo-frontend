import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OffersService } from './offers.service';
import { ApiService } from '../api/api.service';

describe('OffersService', () => {
  let service: OffersService;
  let apiSpy: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get']);
    TestBed.configureTestingModule({
      providers: [OffersService, { provide: ApiService, useValue: apiSpy }]
    });
    service = TestBed.inject(OffersService);
  });

  it('returns offer from API, null when offer is missing, and null on error', () => {
    const offer = { product_id: '1', slug: 's', name: 'N', original_price: '100', effective_price: '80', ends_at: '', reason: 'returning_visitor' };
    apiSpy.get.and.returnValue(of({ offer }));
    let res: any;
    service.getOffer().subscribe(v => (res = v));
    expect(res).toEqual(offer);

    apiSpy.get.and.returnValue(of({ offer: null }));
    service.getOffer().subscribe(v => (res = v));
    expect(res).toBeNull();

    apiSpy.get.and.returnValue(throwError(() => new Error('err')));
    service.getOffer().subscribe(v => (res = v));
    expect(res).toBeNull();
  });
});
