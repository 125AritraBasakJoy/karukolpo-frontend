import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ContactService } from './contact.service';

describe('ContactService', () => {
  afterEach(() => localStorage.clear());

  it('loads saved contact info in browser, merges with defaults, and handles invalid JSON', () => {
    localStorage.setItem('contactConfig', JSON.stringify({ phone: '+880 999' }));
    TestBed.configureTestingModule({
      providers: [ContactService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    const svc = TestBed.inject(ContactService);
    expect(svc.contactInfo().phone).toBe('+880 999');
    expect(svc.contactInfo().email).toBe('contact@karukolpo.com');

    svc.updateContactInfo({ address: 'Dhaka', phone: '017', email: 'a@b.com' });
    expect(JSON.parse(localStorage.getItem('contactConfig')!).address).toBe('Dhaka');

    // Invalid JSON
    spyOn(console, 'error');
    localStorage.setItem('contactConfig', '{bad');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [ContactService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'browser' }]
    });
    TestBed.inject(ContactService);
    expect(console.error).toHaveBeenCalled();
  });

  it('submits contact form as text/plain JSON', () => {
    TestBed.configureTestingModule({
      providers: [ContactService, provideHttpClient(), provideHttpClientTesting()]
    });
    const svc = TestBed.inject(ContactService);
    const httpMock = TestBed.inject(HttpTestingController);

    svc.submitContactForm({ name: 'Joy', contact: '017', message: 'Hi' }).subscribe();
    const req = httpMock.expectOne(r => r.url.includes('script.google.com'));
    expect(req.request.method).toBe('POST');
    expect(req.request.headers.get('Content-Type')).toBe('text/plain;charset=utf-8');
    expect(req.request.body).toBe(JSON.stringify({ name: 'Joy', contact: '017', message: 'Hi' }));
    req.flush({ ok: true });
    httpMock.verify();
  });

  it('skips localStorage on server platform (SSR)', () => {
    TestBed.configureTestingModule({
      providers: [ContactService, provideHttpClient(), provideHttpClientTesting(), { provide: PLATFORM_ID, useValue: 'server' }]
    });
    const svc = TestBed.inject(ContactService);
    svc.updateContactInfo({ address: 'X', phone: 'Y', email: 'Z' });
    expect(svc.contactInfo().address).toBe('X');
  });
});
