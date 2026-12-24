import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { PwaInstallService } from './pwa-install.service';

describe('PwaInstallService', () => {
  function createService(platformId = 'browser') {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [PwaInstallService, { provide: PLATFORM_ID, useValue: platformId }]
    });
    return TestBed.inject(PwaInstallService);
  }

  afterEach(() => {
    localStorage.clear();
    delete (window as any).deferredPrompt;
  });

  it('handles SSR platform safely', async () => {
    const svc = createService('server');
    expect(svc.isStandalone()).toBeFalse();
    expect(svc.shouldShow()).toBeFalse();
    svc.markDismissed();
    await expectAsync(svc.promptInstall()).toBeResolvedTo(false);
  });

  it('picks up early window.deferredPrompt, handles custom & native install events, and promptInstall outcomes', async () => {
    const mockPrompt = {
      prompt: jasmine.createSpy('prompt').and.resolveTo(),
      userChoice: Promise.resolve({ outcome: 'accepted' })
    };
    (window as any).deferredPrompt = mockPrompt;
    const svc = createService('browser');
    expect(svc.canInstall()).toBeTrue();
    expect(svc.shouldShow()).toBeTrue();

    // Accepted prompt
    expect(await svc.promptInstall()).toBeTrue();
    expect(svc.installed()).toBeTrue();
    expect(svc.shouldShow()).toBeFalse();

    // No deferredPrompt -> returns false
    expect(await svc.promptInstall()).toBeFalse();

    // Dismissed outcome
    const dismissedPrompt = {
      prompt: jasmine.createSpy('prompt').and.resolveTo(),
      userChoice: Promise.resolve({ outcome: 'dismissed' })
    };
    window.dispatchEvent(new CustomEvent('pwa-beforeinstallprompt', { detail: dismissedPrompt }));
    expect(svc.canInstall()).toBeTrue();
    expect(await svc.promptInstall()).toBeFalse();

    // Prompt throws error
    spyOn(console, 'error');
    const errPrompt = {
      prompt: jasmine.createSpy('prompt').and.rejectWith(new Error('failed'))
    };
    const beforeEvt = new Event('beforeinstallprompt') as any;
    beforeEvt.prompt = errPrompt.prompt;
    window.dispatchEvent(beforeEvt);
    expect(await svc.promptInstall()).toBeFalse();
    expect(console.error).toHaveBeenCalled();

    // appinstalled event
    window.dispatchEvent(new Event('appinstalled'));
    expect(svc.installed()).toBeTrue();
    expect(svc.canInstall()).toBeFalse();
  });

  it('handles markDismissed, recent dismissal, standalone mode, iOS detection, and load event', () => {
    const svc = createService('browser');
    svc.canInstall.set(true);
    svc.markDismissed();
    expect(svc.shouldShow()).toBeFalse();

    // Expired dismissal (>7 days ago)
    localStorage.setItem('karukolpo.pwa.installDismissedAt', String(Date.now() - 8 * 24 * 60 * 60 * 1000));
    expect(svc.shouldShow()).toBeTrue();

    // Standalone via matchMedia (use fresh service so computed isn't memoized as false)
    const origMatchMedia = window.matchMedia;
    spyOn(window, 'matchMedia').and.returnValue({ matches: true } as any);
    const standaloneSvc = createService('browser');
    expect(standaloneSvc.isStandalone()).toBeTrue();
    expect(standaloneSvc.shouldShow()).toBeFalse();

    // load event sets installed when standalone
    window.dispatchEvent(new Event('load'));
    expect(standaloneSvc.installed()).toBeTrue();

    // load event when navigator.standalone === true
    (window.matchMedia as jasmine.Spy).and.returnValue({ matches: false } as any);
    Object.defineProperty(window.navigator, 'standalone', { value: true, configurable: true });
    const iosStandaloneSvc = createService('browser');
    expect(iosStandaloneSvc.isStandalone()).toBeTrue();
    window.dispatchEvent(new Event('load'));
    expect(iosStandaloneSvc.installed()).toBeTrue();
    delete (window.navigator as any).standalone;

    // load event when neither standalone nor matchMedia matches
    window.dispatchEvent(new Event('load'));

    // load event catches matchMedia error
    (window.matchMedia as jasmine.Spy).and.throwError('mm err');
    expect(() => window.dispatchEvent(new Event('load'))).not.toThrow();
    window.matchMedia = origMatchMedia;

    // iOS detection via userAgent and shouldShow when canInstall=false
    const origUaDesc = Object.getOwnPropertyDescriptor(window.navigator, 'userAgent');
    const origPlatDesc = Object.getOwnPropertyDescriptor(window.navigator, 'platform');
    const origTpDesc = Object.getOwnPropertyDescriptor(window.navigator, 'maxTouchPoints');
    try {
      Object.defineProperty(window.navigator, 'userAgent', { value: 'iPhone', configurable: true });
      const iosSvc = createService('browser');
      expect(iosSvc.isIOS()).toBeTrue();
      expect(iosSvc.shouldShow()).toBeTrue();

      // iPadOS detection via MacIntel + maxTouchPoints > 1, and empty userAgent fallback
      Object.defineProperty(window.navigator, 'userAgent', { value: '', configurable: true });
      Object.defineProperty(window.navigator, 'platform', { value: 'MacIntel', configurable: true });
      Object.defineProperty(window.navigator, 'maxTouchPoints', { value: 2, configurable: true });
      const ipadSvc = createService('browser');
      expect(ipadSvc.isIOS()).toBeTrue();

      // MacIntel with maxTouchPoints <= 1 -> not iOS, and shouldShow() false when canInstall=false & isIOS=false
      Object.defineProperty(window.navigator, 'maxTouchPoints', { value: 0, configurable: true });
      const macSvc = createService('browser');
      expect(macSvc.isIOS()).toBeFalse();
      expect(macSvc.shouldShow()).toBeFalse();
    } finally {
      if (origUaDesc) {
        Object.defineProperty(window.navigator, 'userAgent', origUaDesc);
      } else {
        delete (window.navigator as any).userAgent;
      }
      if (origPlatDesc) {
        Object.defineProperty(window.navigator, 'platform', origPlatDesc);
      } else {
        delete (window.navigator as any).platform;
      }
      if (origTpDesc) {
        Object.defineProperty(window.navigator, 'maxTouchPoints', origTpDesc);
      } else {
        delete (window.navigator as any).maxTouchPoints;
      }
    }
  });
});
