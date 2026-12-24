import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of, throwError } from 'rxjs';
import { BundlePickerComponent } from './bundle-picker.component';
import { ComboService } from '../../core/services/combo/combo.service';
import { ComboItem, ComboView } from '../../models/combo.model';

function makeItem(id: string, inStock = true, price = 500): ComboItem {
  return {
    product: {
      id,
      name: `Product ${id}`,
      slug: `product-${id}`,
      price,
      effective_price: price,
      imageUrl: `assets/${id}.webp`,
      isInStock: inStock
    } as any,
    quantity: 1
  };
}

function makeCombo(overrides: Partial<ComboView> = {}): ComboView {
  return {
    id: 'combo-1',
    name: 'Mix & Match',
    slug: 'mix-match',
    kind: 'mix_and_match',
    pricing_type: 'cheapest_free',
    pricing_value: 1,
    combo_price: 1000,
    savings: 200,
    slot_count: 2,
    items: [makeItem('p1', true), makeItem('p2', true), makeItem('p3', false)],
    ...overrides
  } as ComboView;
}

describe('BundlePickerComponent', () => {
  let component: BundlePickerComponent;
  let fixture: ComponentFixture<BundlePickerComponent>;
  let mockComboService: { quoteCart: jasmine.Spy };

  beforeEach(async () => {
    mockComboService = {
      quoteCart: jasmine.createSpy('quoteCart').and.returnValue(
        of({
          total: 900,
          combos: [{ combo_id: 'combo-1', combo_price: 900, savings: 300 }],
          problems: []
        })
      )
    };

    await TestBed.configureTestingModule({
      imports: [BundlePickerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ComboService, useValue: mockComboService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(BundlePickerComponent);
    component = fixture.componentInstance;
    component.combo = makeCombo();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('ngOnChanges & initSlots', () => {
    it('should return early in initSlots when combo is null', () => {
      component.combo = null;
      component.initSlots();
      expect(component.slots).toEqual([]);
    });

    it('should initialize slots when visible changes to true', () => {
      component.combo = makeCombo({ slot_count: undefined });
      component.visible = true;
      component.ngOnChanges({
        visible: new SimpleChange(false, true, false)
      });

      expect(component.slots.length).toBe(4);
      expect(component.activeSlotIndex).toBe(0);
    });

    it('should not initialize slots when visible is false or not in changes', () => {
      spyOn(component, 'initSlots');
      component.visible = false;
      component.ngOnChanges({ visible: new SimpleChange(true, false, false) });
      component.ngOnChanges({ combo: new SimpleChange(null, makeCombo(), false) });
      expect(component.initSlots).not.toHaveBeenCalled();
    });

    it('should populate initialPicks and set activeSlotIndex to 0 when all filled', () => {
      component.combo = makeCombo({ slot_count: 2 });
      component.initialPicks = ['p1', 'unknown', 'p2'];
      component.initSlots();

      expect(component.slots[0]?.product.id).toBe('p1');
      expect(component.slots[1]).toBeNull();
      expect(component.activeSlotIndex).toBe(1);

      component.initialPicks = ['p1', 'p2'];
      component.initSlots();
      expect(component.isAllSlotsFilled).toBeTrue();
      expect(component.activeSlotIndex).toBe(0);
    });
  });

  describe('slot selection, clearing, and picking', () => {
    beforeEach(() => {
      component.combo = makeCombo({ slot_count: 2 });
      component.initSlots();
    });

    it('should selectSlot and clearSlot properly', () => {
      const item1 = component.combo!.items[0];
      component.pickProduct(item1);
      expect(component.pickedCount).toBe(1);
      expect(component.activeSlotIndex).toBe(1);

      component.selectSlot(0);
      expect(component.activeSlotIndex).toBe(0);

      const ev = new MouseEvent('click');
      spyOn(ev, 'stopPropagation');
      component.clearSlot(ev, 0);

      expect(ev.stopPropagation).toHaveBeenCalled();
      expect(component.slots[0]).toBeNull();
      expect(component.activeSlotIndex).toBe(0);
    });

    it('should ignore out-of-stock products in pickProduct', () => {
      const oosItem = component.combo!.items[2];
      component.pickProduct(oosItem);
      expect(component.pickedCount).toBe(0);
    });

    it('should find next empty slot when activeSlotIndex is out of bounds or already filled', () => {
      const item1 = component.combo!.items[0];
      const item2 = component.combo!.items[1];

      component.pickProduct(item1); // fills 0, activeSlotIndex -> 1
      component.activeSlotIndex = 0; // point to already filled slot 0
      component.pickProduct(item2); // should pick next empty slot 1

      expect(component.slots[1]?.product.id).toBe('p2');
      expect(component.isAllSlotsFilled).toBeTrue();
      expect(component.activeSlotIndex).toBe(1);

      // Now all slots are full; picking again replaces activeSlotIndex
      component.activeSlotIndex = 0;
      component.pickProduct(item2);
      expect(component.slots[0]?.product.id).toBe('p2');
    });
  });

  describe('displayPrice, displaySavings, and quote pipeline', () => {
    it('should return combo defaults when not all slots filled or quote is null', () => {
      component.combo = makeCombo({ combo_price: '1250' as any, savings: '250' as any });
      component.initSlots();
      expect(component.totalSlots).toBe(2);
      expect(component.displayPrice).toBe(1250);
      expect(component.displaySavings).toBe(250);

      component.combo = makeCombo({ combo_price: undefined as any, savings: undefined as any, slot_count: undefined });
      component.slots = [];
      expect(component.totalSlots).toBe(0);
      expect(component.displayPrice).toBe(0);
      expect(component.displaySavings).toBe(0);
    });

    it('should fetch quote after debounce when all slots are filled and handle string/number responses', fakeAsync(() => {
      component.combo = makeCombo({ slot_count: 2 });
      component.initialPicks = ['p1', 'p2'];
      component.initSlots();

      tick(250);

      expect(mockComboService.quoteCart).toHaveBeenCalledWith({
        items: [],
        combos: [{ combo_id: 'combo-1', quantity: 1, picks: ['p1', 'p2'] }]
      });
      expect(component.quoteLoading).toBeFalse();
      expect(component.quoteProblem).toBeNull();
      expect(component.displayPrice).toBe(900);
      expect(component.displaySavings).toBe(300);

      // String summary values
      component.quote = {
        total: '850',
        combos: [{ combo_id: 'combo-1', combo_price: '800', savings: '150' }],
        problems: []
      } as any;
      expect(component.displayPrice).toBe(800);
      expect(component.displaySavings).toBe(150);

      // Missing combo summary falls back to quote.total
      component.quote = {
        total: '750',
        combos: [],
        problems: []
      } as any;
      expect(component.displayPrice).toBe(750);
      component.quote = { total: 700, combos: [], problems: [] } as any;
      expect(component.displayPrice).toBe(700);
    }));

    it('should set quoteProblem when quote returns problems', fakeAsync(() => {
      mockComboService.quoteCart.and.returnValue(
        of({ total: 0, combos: [], problems: ['Insufficient stock', 'Invalid'] })
      );
      component.combo = makeCombo({ slot_count: 2 });
      component.initialPicks = ['p1', 'p2'];
      component.initSlots();

      tick(250);

      expect(component.quoteProblem).toBe('Insufficient stock, Invalid');
    }));

    it('should handle quoteCart errors with detail, message, and default fallback', fakeAsync(() => {
      mockComboService.quoteCart.and.returnValue(throwError(() => ({ error: { detail: 'Bad combo' } })));
      component.combo = makeCombo({ slot_count: 2 });
      component.initialPicks = ['p1', 'p2'];
      component.initSlots();
      tick(250);
      expect(component.quoteProblem).toBe('Bad combo');

      mockComboService.quoteCart.and.returnValue(throwError(() => ({ message: 'Network fail' })));
      component.initSlots();
      tick(250);
      expect(component.quoteProblem).toBe('Network fail');

      mockComboService.quoteCart.and.returnValue(throwError(() => ({})));
      component.initSlots();
      tick(250);
      expect(component.quoteProblem).toBe('Pricing error');
    }));

    it('should reset quote if combo becomes null or slot_count mismatches during debounce', fakeAsync(() => {
      component.combo = makeCombo({ slot_count: 2 });
      component.initialPicks = ['p1', 'p2'];
      component.initSlots();
      component.combo = null;
      tick(250);
      expect(component.quote).toBeNull();
      expect(component.quoteLoading).toBeFalse();

      // Also when combo is truthy but slot_count is 0/undefined (falsy)
      component.combo = makeCombo({ slot_count: 2 });
      component.initSlots();
      component.combo = makeCombo({ slot_count: 0 });
      tick(250);
      expect(component.quote).toBeNull();
      expect(component.quoteLoading).toBeFalse();
    }));
  });

  describe('confirm and close', () => {
    it('should not emit picksConfirmed when incomplete, no combo, or quoteProblem exists', () => {
      const emitSpy = spyOn(component.picksConfirmed, 'emit');
      component.combo = makeCombo({ slot_count: 2 });
      component.initSlots();
      component.confirm();
      expect(emitSpy).not.toHaveBeenCalled();

      component.initialPicks = ['p1', 'p2'];
      component.initSlots();
      component.quoteProblem = 'Some problem';
      component.confirm();
      expect(emitSpy).not.toHaveBeenCalled();
    });

    it('should emit picksConfirmed and close when valid', () => {
      const emitSpy = spyOn(component.picksConfirmed, 'emit');
      const visibleSpy = spyOn(component.visibleChange, 'emit');

      component.combo = makeCombo({ slot_count: 2 });
      component.initialPicks = ['p1', 'p2'];
      component.initSlots();
      component.visible = true;
      component.quoteProblem = null;

      component.confirm();

      expect(emitSpy).toHaveBeenCalledWith({
        combo: component.combo,
        picks: ['p1', 'p2']
      });
      expect(component.visible).toBeFalse();
      expect(visibleSpy).toHaveBeenCalledWith(false);
    });
  });
});
