import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { TrackingService } from './tracking.service';
import { ApiService } from '../api/api.service';

describe('TrackingService', () => {
  let service: TrackingService;
  let apiSpy: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post']);
    TestBed.configureTestingModule({
      providers: [TrackingService, { provide: ApiService, useValue: apiSpy }]
    });
    service = TestBed.inject(TrackingService);
  });

  afterEach(() => {
    sessionStorage.clear();
    localStorage.clear();
  });

  it('fetches visits with default and custom limit', () => {
    apiSpy.get.and.returnValue(of([]));
    service.getVisits().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith('track/visits?limit=200');
    service.getVisits(50).subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith('track/visits?limit=50');
  });

  it('tracks visit once per session, creates visitor_id, and handles API error', () => {
    apiSpy.post.and.returnValue(of({ ok: true }));
    service.trackVisit();
    expect(apiSpy.post).toHaveBeenCalledWith('track/visit', jasmine.objectContaining({
      visitor_id: jasmine.stringMatching(/^v_/)
    }));
    expect(sessionStorage.getItem('tracked_session')).toBe('true');
    expect(localStorage.getItem('visitor_id')).toBeTruthy();

    // Already tracked -> no-op
    service.trackVisit();
    expect(apiSpy.post).toHaveBeenCalledTimes(1);

    // Error path with existing visitor_id, referrer, and UTM query params
    sessionStorage.removeItem('tracked_session');
    spyOn(console, 'error');
    const refSpy = spyOnProperty(document, 'referrer', 'get').and.returnValue('https://google.com');
    const origUrl = window.location.pathname + window.location.search;
    history.pushState({}, '', '/shop?utm_source=fb&utm_medium=cpc&utm_campaign=spring');
    try {
      apiSpy.post.and.returnValue(throwError(() => new Error('fail')));
      service.trackVisit();
      expect(console.error).toHaveBeenCalled();
      expect(apiSpy.post).toHaveBeenCalledWith('track/visit', jasmine.objectContaining({
        referrer: 'https://google.com',
        utm_source: 'fb',
        utm_medium: 'cpc',
        utm_campaign: 'spring',
        landing_query: '?utm_source=fb&utm_medium=cpc&utm_campaign=spring'
      }));

      // Empty referrer falls back to null
      refSpy.and.returnValue('');
      apiSpy.post.and.returnValue(of({ ok: true }));
      service.trackVisit();
      expect(apiSpy.post).toHaveBeenCalledWith('track/visit', jasmine.objectContaining({
        referrer: null
      }));
    } finally {
      history.pushState({}, '', origUrl);
      refSpy.and.returnValue('');
    }
  });
});
