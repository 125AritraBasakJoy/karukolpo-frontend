import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TargetedOfferComponent } from './targeted-offer.component';
import { OffersService, Offer } from '../../core/services/offers/offers.service';

describe('TargetedOfferComponent', () => {
  let mockOffersService: { getOffer: jasmine.Spy };

  function makeOffer(offsetMs: number, reason = 'repeat_product_views'): Offer {
    return {
      product_id: 'p1',
      slug: 'jamdani-saree',
      name: 'Jamdani Saree',
      original_price: '3000',
      effective_price: '2400',
      ends_at: new Date(Date.now() + offsetMs).toISOString(),
      reason
    };
  }

  beforeEach(() => {
    sessionStorage.clear();
    mockOffersService = {
      getOffer: jasmine.createSpy('getOffer').and.returnValue(of(null))
    };
  });

  describe('Browser platform', () => {
    let component: TargetedOfferComponent;
    let fixture: ComponentFixture<TargetedOfferComponent>;

    beforeEach(async () => {
      await TestBed.configureTestingModule({
        imports: [TargetedOfferComponent],
        providers: [
          provideRouter([]),
          { provide: OffersService, useValue: mockOffersService },
          { provide: PLATFORM_ID, useValue: 'browser' }
        ]
      }).compileComponents();

      fixture = TestBed.createComponent(TargetedOfferComponent);
      component = fixture.componentInstance;
    });

    it('should not fetch offer if already dismissed in sessionStorage', () => {
      sessionStorage.setItem('offer_dismissed', 'true');
      fixture.detectChanges();
      expect(mockOffersService.getOffer).not.toHaveBeenCalled();
    });

    it('should do nothing when getOffer returns null or expired/invalid date', () => {
      mockOffersService.getOffer.and.returnValue(of(null));
      fixture.detectChanges();
      expect(component.offer()).toBeNull();

      mockOffersService.getOffer.and.returnValue(of({ ...makeOffer(-10000) }));
      component.ngOnInit();
      expect(component.offer()).toBeNull();

      mockOffersService.getOffer.and.returnValue(of({ ...makeOffer(10000), ends_at: 'invalid-date' }));
      component.ngOnInit();
      expect(component.offer()).toBeNull();
    });

    it('should format countdown with days when > 24 hours and tick every second', fakeAsync(() => {
      const offer = makeOffer(30 * 3600_000 - 30_000, 'returning_visitor');
      mockOffersService.getOffer.and.returnValue(of(offer));

      fixture.detectChanges();
      expect(component.offer()).toEqual(offer);
      expect(component.countdown()).toMatch(/^1d 5h \d{2}m$/);

      tick(1000);
      expect(component.isExpired()).toBeFalse();
      component.ngOnDestroy();
    }));

    it('should format HH:MM:SS when <= 24 hours and expire when time runs out', fakeAsync(() => {
      const offer = makeOffer(2500, 'other');
      mockOffersService.getOffer.and.returnValue(of(offer));

      fixture.detectChanges();
      expect(component.countdown()).toMatch(/^00:00:0[12]$/);

      tick(3000);
      expect(component.isExpired()).toBeTrue();
    }));

    it('should dismiss offer, store in sessionStorage, and clear timer', fakeAsync(() => {
      const offer = makeOffer(3600_000);
      mockOffersService.getOffer.and.returnValue(of(offer));

      fixture.detectChanges();
      component.dismiss();

      expect(component.isDismissed()).toBeTrue();
      expect(sessionStorage.getItem('offer_dismissed')).toBe('true');

      // Calling dismiss again when timer is already null
      component.dismiss();
      expect(component.isDismissed()).toBeTrue();
    }));
  });

  describe('Server platform', () => {
    it('should skip ngOnInit and sessionStorage on server platform', async () => {
      await TestBed.configureTestingModule({
        imports: [TargetedOfferComponent],
        providers: [
          provideRouter([]),
          { provide: OffersService, useValue: mockOffersService },
          { provide: PLATFORM_ID, useValue: 'server' }
        ]
      }).compileComponents();

      const fixture = TestBed.createComponent(TargetedOfferComponent);
      const component = fixture.componentInstance;
      fixture.detectChanges();

      expect(mockOffersService.getOffer).not.toHaveBeenCalled();
      component.dismiss();
      expect(component.isDismissed()).toBeTrue();
      expect(sessionStorage.getItem('offer_dismissed')).toBeNull();
    });
  });
});
