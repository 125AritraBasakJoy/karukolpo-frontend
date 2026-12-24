import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { VersionService } from './version.service';

describe('VersionService', () => {
  afterEach(() => localStorage.clear());

  it('skips update check on server platform (SSR)', () => {
    TestBed.configureTestingModule({
      providers: [VersionService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'server' }]
    });
    const svc = TestBed.inject(VersionService);
    const httpMock = TestBed.inject(HttpTestingController);
    svc.checkForUpdates();
    httpMock.expectNone(r => r.url.includes('version.json'));
    expect(() => httpMock.verify()).not.toThrow();
  });

  it('stores version on first visit, reloads on mismatch, and handles errors', fakeAsync(() => {
    TestBed.configureTestingModule({
      providers: [VersionService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    const svc = TestBed.inject(VersionService);
    const httpMock = TestBed.inject(HttpTestingController);

    // First visit: no app_version in storage
    svc.checkForUpdates();
    const req1 = httpMock.expectOne(r => r.url.includes('version.json'));
    req1.flush({ version: '1.0.0' });
    expect(localStorage.getItem('app_version')).toBe('1.0.0');

    // Same version: no reload
    svc.checkForUpdates();
    httpMock.expectOne(r => r.url.includes('version.json')).flush({ version: '1.0.0' });

    // New version detected: updates storage and schedules reload
    const reloadSpy = jasmine.createSpy('reload');
    svc.reloadFn = reloadSpy;
    svc.checkForUpdates();
    httpMock.expectOne(r => r.url.includes('version.json')).flush({ version: '2.0.0' });
    expect(localStorage.getItem('app_version')).toBe('2.0.0');
    tick(500);
    expect(reloadSpy).toHaveBeenCalled();

    // Error path
    spyOn(console, 'error');
    svc.checkForUpdates();
    httpMock.expectOne(r => r.url.includes('version.json')).flush('err', { status: 500, statusText: 'Server Error' });
    expect(console.error).toHaveBeenCalled();

    httpMock.verify();
  }));
});
