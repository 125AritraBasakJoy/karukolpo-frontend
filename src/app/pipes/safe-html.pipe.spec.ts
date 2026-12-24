import { SecurityContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DomSanitizer } from '@angular/platform-browser';
import DOMPurify from 'dompurify';
import { SafeHtmlPipe } from './safe-html.pipe';

describe('SafeHtmlPipe', () => {
  let sanitizerSpy: jasmine.SpyObj<DomSanitizer>;

  beforeEach(() => {
    sanitizerSpy = jasmine.createSpyObj('DomSanitizer', ['bypassSecurityTrustHtml', 'sanitize']);
    sanitizerSpy.bypassSecurityTrustHtml.and.callFake((v: string) => `SAFE:${v}` as any);
  });

  describe('in browser platform', () => {
    let pipe: SafeHtmlPipe;

    beforeEach(() => {
      TestBed.configureTestingModule({
        providers: [{ provide: DomSanitizer, useValue: sanitizerSpy }]
      });
      pipe = new SafeHtmlPipe(sanitizerSpy, 'browser');
    });

    it('returns empty string for null, undefined, or empty string', () => {
      expect(pipe.transform(null)).toBe('');
      expect(pipe.transform(undefined)).toBe('');
      expect(pipe.transform('')).toBe('');
      expect(sanitizerSpy.bypassSecurityTrustHtml).not.toHaveBeenCalled();
    });

    it('replaces &nbsp; and unicode non-breaking spaces and sanitizes with DOMPurify', () => {
      const sanitizeSpy = spyOn(DOMPurify, 'sanitize').and.returnValue('<p>hello world</p>');
      const result = pipe.transform('<p>hello&nbsp;world\u00A0!</p>');

      expect(sanitizeSpy).toHaveBeenCalledWith(
        '<p>hello world !</p>',
        jasmine.objectContaining({
          USE_PROFILES: { html: true },
          FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form'],
          FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur']
        })
      );
      expect(sanitizerSpy.bypassSecurityTrustHtml).toHaveBeenCalledWith('<p>hello world</p>');
      expect(result).toBe('SAFE:<p>hello world</p>' as any);
    });

    it('strips forbidden tags and attributes via real DOMPurify', () => {
      const result = pipe.transform('<p onclick="alert(1)">ok</p><script>evil()</script>');
      expect(sanitizerSpy.bypassSecurityTrustHtml).toHaveBeenCalled();
      const arg = sanitizerSpy.bypassSecurityTrustHtml.calls.mostRecent().args[0];
      expect(arg).toContain('<p>ok</p>');
      expect(arg).not.toContain('<script>');
      expect(arg).not.toContain('onclick');
      expect(result).toBe(`SAFE:${arg}` as any);
    });

    it('falls back to DOMPurify(window) factory when DOMPurify.sanitize is not a function', () => {
      const origDesc = Object.getOwnPropertyDescriptor(DOMPurify, 'sanitize');
      Object.defineProperty(DOMPurify, 'sanitize', {
        value: undefined,
        configurable: true,
        writable: true
      });
      try {
        const result = pipe.transform('<p>factory&nbsp;test</p><script>bad()</script>');
        expect(sanitizerSpy.bypassSecurityTrustHtml).toHaveBeenCalled();
        const arg = sanitizerSpy.bypassSecurityTrustHtml.calls.mostRecent().args[0];
        expect(arg).toContain('<p>factory test</p>');
        expect(arg).not.toContain('<script>');
        expect(result).toBe(`SAFE:${arg}` as any);
      } finally {
        if (origDesc) {
          Object.defineProperty(DOMPurify, 'sanitize', origDesc);
        }
      }
    });
  });

  describe('in server platform', () => {
    let pipe: SafeHtmlPipe;

    beforeEach(() => {
      pipe = new SafeHtmlPipe(sanitizerSpy, 'server');
    });

    it('uses DomSanitizer.sanitize with SecurityContext.HTML and returns sanitized string', () => {
      sanitizerSpy.sanitize.and.returnValue('<b>clean</b>');
      const result = pipe.transform('<b>clean&nbsp;text\u00A0</b>');

      expect(sanitizerSpy.sanitize).toHaveBeenCalledWith(SecurityContext.HTML, '<b>clean text </b>');
      expect(result).toBe('<b>clean</b>');
    });

    it('returns empty string when DomSanitizer.sanitize returns null', () => {
      sanitizerSpy.sanitize.and.returnValue(null);
      const result = pipe.transform('<script>bad</script>');

      expect(sanitizerSpy.sanitize).toHaveBeenCalledWith(SecurityContext.HTML, '<script>bad</script>');
      expect(result).toBe('');
    });
  });
});
