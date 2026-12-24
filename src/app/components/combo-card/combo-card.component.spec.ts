import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ComboCardComponent } from './combo-card.component';
import { ComboView } from '../../models/combo.model';

function makeCombo(overrides: Partial<ComboView> = {}): ComboView {
  return {
    id: 'combo-1',
    name: 'Festive Bundle',
    slug: 'festive-bundle',
    description: 'Handcrafted set',
    kind: 'fixed',
    pricing_type: 'fixed_price',
    pricing_value: 1500,
    combo_price: 1500,
    list_total: 2000,
    savings: 500,
    savings_percent: 25,
    price_is_from: false,
    slot_count: 2,
    items: [
      {
        product: {
          id: 'p1',
          name: 'Item 1',
          slug: 'item-1',
          price: 1000,
          effective_price: 900,
          imageUrl: 'assets/1.webp',
          isInStock: true
        } as any,
        quantity: 1
      },
      {
        product: {
          id: 'p2',
          name: 'Item 2',
          slug: 'item-2',
          price: 1000,
          effective_price: 1000,
          imageUrl: 'assets/2.webp',
          isInStock: true
        } as any,
        quantity: 1
      }
    ],
    ...overrides
  } as ComboView;
}

describe('ComboCardComponent', () => {
  let component: ComboCardComponent;
  let fixture: ComponentFixture<ComboCardComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ComboCardComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(ComboCardComponent);
    component = fixture.componentInstance;
    component.combo = makeCombo();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('combo type & multipack getters', () => {
    it('should identify fixed set (not multipack, not mix_and_match)', () => {
      component.combo = makeCombo();
      expect(component.isMultipack).toBeFalse();
      expect(component.isMixAndMatch).toBeFalse();
      expect(component.kickerText).toBe('SAVE MORE TOGETHER');
    });

    it('should identify multipack and compute per-unit price from string or number combo_price', () => {
      component.combo = makeCombo({
        kind: 'fixed',
        combo_price: '1000' as any,
        items: [
          {
            product: { id: 'p1', name: 'Soap', price: 400, imageUrl: 'a.webp', isInStock: true } as any,
            quantity: 3
          }
        ]
      });
      expect(component.isMultipack).toBeTrue();
      expect(component.multipackItem.product.name).toBe('Soap');
      expect(component.multipackPerUnitPrice).toBe(333.33);
      expect(component.kickerText).toBe('VALUE MULTIPACK');

      component.combo = makeCombo({
        kind: 'fixed',
        combo_price: undefined as any,
        items: [{ product: { id: 'p1', name: 'Soap', price: 400, imageUrl: 'a.webp' } as any, quantity: undefined as any }]
      });
      expect(component.isMultipack).toBeFalse();
      expect(component.multipackPerUnitPrice).toBe(0);
    });

    it('should identify mix_and_match and format kickerText with and without slot_count', () => {
      component.combo = makeCombo({ kind: 'mix_and_match', slot_count: 3 });
      expect(component.isMixAndMatch).toBeTrue();
      expect(component.kickerText).toBe('PICK ANY 3');

      component.combo = makeCombo({ kind: 'mix_and_match', slot_count: undefined });
      expect(component.kickerText).toBe('PICK ANY ');
    });

    it('should format cheapest_free kickerText with slot_count or summed item quantities', () => {
      component.combo = makeCombo({
        pricing_type: 'cheapest_free',
        pricing_value: 1,
        slot_count: 4
      });
      expect(component.kickerText).toBe('BUY 3 GET 1 FREE');

      component.combo = makeCombo({
        pricing_type: 'cheapest_free',
        pricing_value: undefined as any,
        slot_count: undefined,
        items: [
          { product: { id: 'p1' } as any, quantity: 2 },
          { product: { id: 'p2' } as any, quantity: undefined as any }
        ]
      });
      expect(component.kickerText).toBe('BUY 2 GET 1 FREE');
    });
  });

  describe('endsRelativeText and hasSavings', () => {
    it('should return null when ends_at is missing, past, or more than 7 days away', () => {
      component.combo = makeCombo({ ends_at: undefined });
      expect(component.endsRelativeText).toBeNull();

      const past = new Date(Date.now() - 3600_000).toISOString();
      component.combo = makeCombo({ ends_at: past });
      expect(component.endsRelativeText).toBeNull();

      const far = new Date(Date.now() + 10 * 24 * 3600_000).toISOString();
      component.combo = makeCombo({ ends_at: far });
      expect(component.endsRelativeText).toBeNull();
    });

    it('should return "Ends today" when <= 1 day remaining and "Ends in X days" when 2-7 days', () => {
      const today = new Date(Date.now() + 12 * 3600_000).toISOString();
      component.combo = makeCombo({ ends_at: today });
      expect(component.endsRelativeText).toBe('Ends today');

      const threeDays = new Date(Date.now() + 3 * 24 * 3600_000).toISOString();
      component.combo = makeCombo({ ends_at: threeDays });
      expect(component.endsRelativeText).toBe('Ends in 3 days');
    });

    it('should evaluate hasSavings accurately', () => {
      component.combo = makeCombo({ savings: 150 });
      expect(component.hasSavings).toBeTrue();

      component.combo = makeCombo({ savings: 0 });
      expect(component.hasSavings).toBeFalse();

      component.combo = makeCombo({ savings: 'invalid' as any });
      expect(component.hasSavings).toBeFalse();
    });
  });

  describe('onActionClick', () => {
    it('should emit addCombo for non-mix-and-match combos and stop propagation', () => {
      const addSpy = spyOn(component.addCombo, 'emit');
      const configSpy = spyOn(component.configure, 'emit');
      const event = new MouseEvent('click');
      spyOn(event, 'stopPropagation');

      component.combo = makeCombo({ kind: 'fixed' });
      component.onActionClick(event);

      expect(event.stopPropagation).toHaveBeenCalled();
      expect(addSpy).toHaveBeenCalledWith({ combo: component.combo });
      expect(configSpy).not.toHaveBeenCalled();
    });

    it('should emit configure for mix_and_match combos', () => {
      const addSpy = spyOn(component.addCombo, 'emit');
      const configSpy = spyOn(component.configure, 'emit');
      const event = new MouseEvent('click');

      component.combo = makeCombo({ kind: 'mix_and_match' });
      fixture.detectChanges();

      const btn: HTMLButtonElement = fixture.nativeElement.querySelector('.btn-combo-action');
      btn.click();

      expect(configSpy).toHaveBeenCalledWith(component.combo);
      expect(addSpy).not.toHaveBeenCalled();
    });

    it('should render pool overflow note when mix_and_match has > 3 items', () => {
      const item = (id: string) => ({
        product: { id, name: `P ${id}`, price: 100, imageUrl: 'a.webp', isInStock: true } as any,
        quantity: 1
      });
      component.combo = makeCombo({
        kind: 'mix_and_match',
        slot_count: 2,
        items: [item('1'), item('2'), item('3'), item('4')]
      });
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('+ 1 more products in pool');
    });
  });
});
