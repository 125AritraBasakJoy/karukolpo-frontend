import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideRouter } from '@angular/router';
import { FooterComponent } from './footer.component';

describe('FooterComponent', () => {
  let component: FooterComponent;
  let fixture: ComponentFixture<FooterComponent>;

  describe('Browser platform', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [FooterComponent],
        providers: [
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      fixture = TestBed.createComponent(FooterComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should create with currentYear, socialLinks, quickLinks, and contactInfo', () => {
      expect(component).toBeTruthy();
      expect(component.currentYear).toBe(new Date().getFullYear());
      expect(component.socialLinks.length).toBe(3);
      expect(component.quickLinks.length).toBe(4);
      expect(component.contactInfo.email).toBe('contact@karukolpocrafts.com');
    });

    it('should scroll smoothly when prefers-reduced-motion is false', () => {
      spyOn(window, 'matchMedia').and.returnValue({ matches: false } as MediaQueryList);
      const scrollSpy = spyOn(window, 'scrollTo');

      component.navigateAndScroll('/all-products');

      expect(scrollSpy as any).toHaveBeenCalledWith(
        jasmine.objectContaining({ top: 0, behavior: 'smooth' })
      );
    });

    it('should scroll with auto behavior when prefers-reduced-motion is true', () => {
      spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
      const scrollSpy = spyOn(window, 'scrollTo');

      component.navigateAndScroll('/');

      expect(scrollSpy as any).toHaveBeenCalledWith(
        jasmine.objectContaining({ top: 0, behavior: 'auto' })
      );
    });

    it('should call navigateAndScroll when clicking a footer quick link', () => {
      spyOn(component, 'navigateAndScroll');
      const link: HTMLAnchorElement = fixture.nativeElement.querySelector('.footer-link');
      link.click();
      expect(component.navigateAndScroll).toHaveBeenCalledWith('/');
    });
  });

  describe('Server platform', () => {
    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [FooterComponent],
        providers: [
          provideRouter([]),
          { provide: PLATFORM_ID, useValue: 'server' }
        ]
      }).compileComponents();

      fixture = TestBed.createComponent(FooterComponent);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should not call window.scrollTo on server platform', () => {
      const scrollSpy = spyOn(window, 'scrollTo');
      component.navigateAndScroll('/');
      expect(scrollSpy).not.toHaveBeenCalled();
    });
  });
});
