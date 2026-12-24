import { TestBed } from '@angular/core/testing';
import { LoadingService } from './loading.service';

describe('LoadingService', () => {
  it('tracks activeRequests and updates loading signal', () => {
    TestBed.configureTestingModule({ providers: [LoadingService] });
    const service = TestBed.inject(LoadingService);

    expect(service.loading()).toBeFalse();
    service.setLoading(true);
    expect(service.loading()).toBeTrue();
    service.setLoading(true);
    expect(service.loading()).toBeTrue();
    service.setLoading(false);
    expect(service.loading()).toBeTrue();
    service.setLoading(false);
    expect(service.loading()).toBeFalse();
  });
});
