import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { ThemeService } from './theme.service';

describe('ThemeService', () => {
  afterEach(() => {
    localStorage.clear();
    document.querySelector('html')?.classList.remove('dark-mode');
  });

  it('sets light theme on non-admin routes and toggles to dark and back', () => {
    TestBed.configureTestingModule({ providers: [ThemeService, { provide: PLATFORM_ID, useValue: 'browser' }] });
    const svc = TestBed.inject(ThemeService);
    expect(svc.currentTheme()).toBe('light');
    expect(document.querySelector('html')?.classList.contains('dark-mode')).toBeFalse();

    svc.toggleTheme();
    expect(svc.currentTheme()).toBe('dark');
    expect(localStorage.getItem('theme')).toBe('dark');
    expect(document.querySelector('html')?.classList.contains('dark-mode')).toBeTrue();

    svc.toggleTheme();
    expect(svc.currentTheme()).toBe('light');
    expect(document.querySelector('html')?.classList.contains('dark-mode')).toBeFalse();
  });

  it('sets dark theme initially when on /admin route', () => {
    const orig = window.location.pathname + window.location.search;
    history.pushState({}, '', '/admin/dashboard');
    try {
      TestBed.configureTestingModule({ providers: [ThemeService, { provide: PLATFORM_ID, useValue: 'browser' }] });
      const svc = TestBed.inject(ThemeService);
      expect(svc.currentTheme()).toBe('dark');
    } finally {
      history.pushState({}, '', orig);
    }
  });

  it('defaults to light theme on server platform (SSR)', () => {
    TestBed.configureTestingModule({ providers: [ThemeService, { provide: PLATFORM_ID, useValue: 'server' }] });
    const svc = TestBed.inject(ThemeService);
    expect(svc.currentTheme()).toBe('light');
    svc.setTheme('dark');
    expect(svc.currentTheme()).toBe('dark');
  });
});
