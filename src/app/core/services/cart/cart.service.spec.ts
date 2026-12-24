import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { Subject, of, throwError } from 'rxjs';
import { MessageService } from 'primeng/api';
import { CartService } from './cart.service';
import { ProductService } from '../product/product.service';
import { ComboService } from '../combo/combo.service';
import { JourneyService } from '../tracking/journey.service';
import { Product } from '../../../models/product.model';
import { ComboView } from '../../../models/combo.model';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 1,
    name: 'Clay Pot',
    price: 200,
    stock: 5,
    isInStock: true,
    ...overrides
  } as Product;
}

function makeCombo(overrides: Partial<ComboView> = {}): ComboView {
  return {
    id: 'c1',
    name: 'Gift Set',
    kind: 'fixed',
    slot_count: 2,
    pricing_type: 'fixed_price',
    pricing_value: 300,
    items: [],
    list_total: 400,
    combo_price: 300,
    savings: 100,
    ...overrides
  };
}

describe('CartService (comprehensive)', () => {
  let service: CartService;
  let comboSpy: jasmine.SpyObj<ComboService>;
  let msgSpy: jasmine.SpyObj<MessageService>;
  let journeySpy: jasmine.SpyObj<JourneyService>;

  function createService(platformId = 'browser'): CartService {
    comboSpy = jasmine.createSpyObj('ComboService', ['quoteCart']);
    comboSpy.quoteCart.and.returnValue(of({
      lines: [],
      combos: [],
      subtotal: 200,
      product_discount: 0,
      combo_discount: 0,
      delivery_charge: 60,
      delivery_discount: 0,
      total: 260,
      problems: []
    }));
    msgSpy = jasmine.createSpyObj('MessageService', ['add']);
    journeySpy = jasmine.createSpyObj('JourneyService', ['track']);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        CartService,
        { provide: ComboService, useValue: comboSpy },
        { provide: ProductService, useValue: {} },
        { provide: MessageService, useValue: msgSpy },
        { provide: JourneyService, useValue: journeySpy },
        { provide: PLATFORM_ID, useValue: platformId }
      ]
    });
    return TestBed.inject(CartService);
  }

  beforeEach(() => {
    localStorage.clear();
    service = createService('browser');
  });

  afterEach(() => {
    service.clearAbandonClock();
    localStorage.clear();
  });

  it('loads and normalizes cart and combos from localStorage, handling invalid JSON', () => {
    localStorage.setItem('cart', JSON.stringify([
      { product: { id: 1, name: 'A', price: 10, stock: 3, manualStockStatus: 'in_stock' }, quantity: 1 },
      { product: { id: 2, name: 'B', price: 10, stock: 3, manualStockStatus: 'out_of_stock' }, quantity: 1 },
      { product: { id: 3, name: 'C', price: 10, stock: 2 }, quantity: 1 },
      { product: { id: 4, name: 'D', price: 10, isInStock: true }, quantity: 1 },
      { product: { id: 5, name: 'E', price: 10 }, quantity: 1 },
      { quantity: 1 }
    ]));
    localStorage.setItem('cart_combos', JSON.stringify([
      { combo: makeCombo({ combo_price: '250' as any }), quantity: 99, picks: ['p1'] },
      { combo: makeCombo({ id: 'c2', combo_price: undefined as any }), quantity: 'bad', picks: 'not-array' }
    ]));

    const loaded = createService('browser');
    expect(loaded.cart()[0].product.manualStockStatus).toBe('IN_STOCK');
    expect(loaded.cart()[0].product.isInStock).toBeTrue();
    expect(loaded.cart()[1].product.isInStock).toBeFalse();
    expect(loaded.cart()[2].product.isInStock).toBeTrue();
    expect(loaded.cart()[4].product.isInStock).toBeFalse();
    expect(loaded.combos()[0].quantity).toBe(20);
    expect(loaded.combos()[1].quantity).toBe(1);
    expect(loaded.combos()[1].picks).toBeUndefined();
    // Filter out malformed item without product before computing subTotal
    loaded.cart.update(items => items.filter(i => !!i.product));
    expect(loaded.subTotal()).toBe(50 + 250 * 20);

    // Non-array cart_combos and invalid JSON
    spyOn(console, 'error');
    localStorage.setItem('cart', '{bad');
    localStorage.setItem('cart_combos', '{bad');
    createService('browser');
    expect(console.error).toHaveBeenCalledTimes(2);

    localStorage.setItem('cart', '[]');
    localStorage.setItem('cart_combos', JSON.stringify({ not: 'array' }));
    const nonArr = createService('browser');
    expect(nonArr.combos()).toEqual([]);
  });

  it('computes item price with and without effective_price, and handles getComboKey without picks', () => {
    const p1 = makeProduct({ price: 100, effective_price: 80 });
    const p2 = makeProduct({ price: 100, effective_price: null as any });
    expect(service.getItemPrice(p1)).toBe(80);
    expect(service.getItemPrice(p2)).toBe(100);
    expect(service.getItemSubtotal({ product: p1, quantity: 3 })).toBe(240);
    expect(service.getComboKey('c1')).toBe('c1::');
    expect(service.getComboKey('c1', [])).toBe('c1::');
    service.addToCart(p1, 2);
    service.addComboToCart(makeCombo({ id: 'c-default-qty' }));
    expect(service.totalItems()).toBe(3);
  });

  it('handles addToCart stock checks, clamping, existing items, and forced in-stock', () => {
    const out = makeProduct({ id: '1', isInStock: false });
    expect(service.addToCart(out)).toBe(0);
    expect(msgSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));

    const limited = makeProduct({ id: '2', stock: 3, isInStock: true });
    expect(service.addToCart(limited, 2)).toBe(2);
    expect(service.addToCart(limited, 5)).toBe(1); // clamped to remaining 1
    expect(msgSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn', summary: 'Stock Limit' }));
    expect(service.addToCart(limited, 1)).toBe(0); // maxAddable === 0

    const forced = makeProduct({ id: '3', stock: 0, isInStock: true, manualStockStatus: 'IN_STOCK' });
    expect(service.addToCart(forced, 0)).toBe(1);
    expect(service.cart().find(i => i.product.id === '3')?.quantity).toBe(1);

    // Adding >1 of a product shows plural detail and updates only matching item in multi-item cart
    const bulk = makeProduct({ id: '4', stock: 10, isInStock: true });
    expect(service.addToCart(bulk, 3)).toBe(3);
    expect(service.addToCart(bulk, 1)).toBe(1);
  });

  it('handles updateQuantity for missing item, out-of-stock increase, stock limit, decrement, and removal', () => {
    const p = makeProduct({ id: '1', stock: 2, isInStock: true });
    const other = makeProduct({ id: 'other', stock: undefined as any, isInStock: true });
    service.addToCart(other, 1);
    service.addToCart(p, 1);

    // Non-existent item
    service.updateQuantity({ product: makeProduct({ id: '999' }), quantity: 1 }, 1);

    // Stock limit exceeded
    service.updateQuantity({ product: p, quantity: 1 }, 2);
    expect(msgSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn' }));

    // Valid increment (with another item in cart to cover map non-matching branch, and item with undefined stock)
    service.updateQuantity({ product: p, quantity: 1 }, 1);
    expect(service.cart().find(i => i.product.id === '1')?.quantity).toBe(2);
    service.updateQuantity({ product: other, quantity: 1 }, 1);
    expect(service.cart().find(i => i.product.id === 'other')?.quantity).toBe(2);

    // Product becomes out of stock
    service.cart().find(i => i.product.id === '1')!.product.isInStock = false;
    service.updateQuantity({ product: p, quantity: 2 }, 1);
    expect(msgSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));

    // Decrement to 0 removes item
    service.updateQuantity({ product: p, quantity: 2 }, -2);
    expect(service.cart().find(i => i.product.id === '1')).toBeUndefined();
    expect(journeySpy.track).toHaveBeenCalledWith('remove_from_cart', { product_id: '1' });
  });

  it('handles combo edge cases: default qty, missing entry, >20 cap, non-merging changeComboPicks, and merge >20 failure', () => {
    const c = makeCombo();
    expect(service.addComboToCart(c, 0)).toBe(1);
    // Adding >1 sets shows plural detail and merges into existing entry
    expect(service.addComboToCart(c, 2)).toBe(2);
    expect(service.combos()[0].quantity).toBe(3);
    const entry = service.combos()[0];

    // Add a second combo entry so updateComboQuantity/changeComboPicks map over non-matching entries too
    service.addComboToCart(makeCombo({ id: 'c-other' }), 1);
    service.updateComboQuantity(entry, 1);
    expect(service.combos()[0].quantity).toBe(4);
    service.updateComboQuantity(entry, -1);
    expect(service.combos()[0].quantity).toBe(3);

    // Missing entry
    service.updateComboQuantity({ combo: makeCombo({ id: 'missing' }), quantity: 1 }, 1);

    // >20 cap
    service.updateComboQuantity(entry, 20);
    expect(msgSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn', detail: 'Maximum 20 sets per combo offer' }));

    // Non-merging changeComboPicks
    expect(service.changeComboPicks(entry, ['a', 'b'])).toBeTrue();
    expect(service.combos()[0].picks).toEqual(['a', 'b']);

    // Merge exceeding 20 returns false
    service.addComboToCart(c, 19, ['x', 'y']);
    expect(service.addComboToCart(c, 1, ['x', 'y'])).toBe(1); // clamped to 1 (now 20)
    expect(service.addComboToCart(c, 1, ['x', 'y'])).toBe(0); // maxAddable === 0

    const first = service.combos()[0]; // qty 3
    expect(service.changeComboPicks(first, ['x', 'y'])).toBeFalse(); // 3 + 20 = 23 > 20

    // Successful merge of two combo entries and decrement to 0 removes combo
    const c2 = makeCombo({ id: 'c2' });
    service.addComboToCart(c2, 2, ['p1']);
    service.addComboToCart(c2, 3, ['p2']);
    const e1 = service.combos().find(x => x.combo.id === 'c2' && x.picks?.[0] === 'p1')!;
    expect(service.changeComboPicks(e1, ['p2'])).toBeTrue();
    const merged = service.combos().find(x => x.combo.id === 'c2')!;
    expect(merged.quantity).toBe(5);
    service.updateComboQuantity(merged, -5);
    expect(service.combos().find(x => x.combo.id === 'c2')).toBeUndefined();
  });

  it('manages quote pipeline: owners, empty cart, dedupe, inFlight, stale epoch, errors, and canCheckout', fakeAsync(() => {
    expect(service.canCheckout()).toBeFalse();

    // fetchQuote without owners is a no-op
    service.fetchQuote('Dhaka', '017', 'CODE');
    tick(300);
    expect(comboSpy.quoteCart).not.toHaveBeenCalled();

    // Empty cart with owner resets quote
    service.setQuoteWanted('cart', true);
    tick(300);
    expect(service.quote()).toBeNull();

    // Add item and combos (with and without picks) and fetch quote
    service.addToCart(makeProduct(), 1);
    expect(service.canCheckout()).toBeFalse(); // quote is still null
    service.addComboToCart(makeCombo({ id: 'c-no-picks' }), 1);
    service.addComboToCart(makeCombo({ id: 'c-with-picks' }), 1, ['p1']);
    service.fetchQuote('Dhaka', '017', 'SAVE');
    expect(service.quoteStale()).toBeTrue();
    tick(300);
    expect(comboSpy.quoteCart).toHaveBeenCalledTimes(1);
    expect(service.canCheckout()).toBeTrue();

    // Quote with undefined problems still allows canCheckout
    comboSpy.quoteCart.and.returnValue(of({
      lines: [], combos: [], subtotal: 200, product_discount: 0, combo_discount: 0,
      delivery_charge: 60, delivery_discount: 0, total: 260, problems: undefined as any
    }));
    service.fetchQuote('Dhaka', '017', 'SAVE2');
    tick(300);
    expect(service.canCheckout()).toBeTrue();

    // Same cart & form hits lastQuotedKey cache
    service.fetchQuote();
    tick(300);
    expect(comboSpy.quoteCart).toHaveBeenCalledTimes(2);
    expect(service.quoteStale()).toBeFalse();

    // Quote with problems prevents canCheckout
    comboSpy.quoteCart.and.returnValue(of({
      lines: [], combos: [], subtotal: 0, product_discount: 0, combo_discount: 0,
      delivery_charge: 0, delivery_discount: 0, total: 0, problems: [{ code: 'OOS', message: 'Out' }] as any
    }));
    service.fetchQuote('Sylhet', '018', null);
    tick(300);
    expect(service.canCheckout()).toBeFalse();

    // Quote error branches: err.error.detail, err.message, fallback
    comboSpy.quoteCart.and.returnValue(throwError(() => ({ error: { detail: 'Bad coupon' } })));
    service.fetchQuote('Sylhet', '018', 'BAD');
    tick(300);
    expect(service.quoteError()).toBe('Bad coupon');
    expect(service.canCheckout()).toBeFalse();

    comboSpy.quoteCart.and.returnValue(throwError(() => ({ message: 'Network down' })));
    service.fetchQuote('Sylhet', '018', 'BAD2');
    tick(300);
    expect(service.quoteError()).toBe('Network down');

    comboSpy.quoteCart.and.returnValue(throwError(() => ({})));
    service.fetchQuote('Sylhet', '018', 'BAD3');
    tick(300);
    expect(service.quoteError()).toBe('Failed to price cart');

    // In-flight dedupe & late answer dropped on epoch change
    const pending$ = new Subject<any>();
    comboSpy.quoteCart.and.returnValue(pending$.asObservable());
    service.fetchQuote('Chittagong', '019', null);
    tick(300);
    // Trigger again with same key while inFlight
    service.fetchQuote('Chittagong', '019', null);
    tick(300);
    expect(comboSpy.quoteCart).toHaveBeenCalledTimes(7);

    // Close owner while in flight -> epoch bumps; late next & error are dropped
    service.setQuoteWanted('modal', true);
    service.setQuoteWanted('cart', false);
    service.setQuoteWanted('modal', false);
    pending$.next({ total: 999, problems: [] });
    expect(service.quote()?.total).not.toBe(999);

    // Owner removed before debounce completes -> pipeline returns of(null)
    service.setQuoteWanted('cart', true);
    service.setQuoteWanted('cart', false);
    tick(300);

    // Late error after epoch change
    const pendingErr$ = new Subject<any>();
    comboSpy.quoteCart.and.returnValue(pendingErr$.asObservable());
    service.setQuoteWanted('cart', true);
    tick(300);
    service.setQuoteWanted('cart', false);
    pendingErr$.error({ message: 'late err' });
    expect(service.quoteError()).toBeNull();
  }));

  it('drops late quote answer when cart changed while request was in flight', fakeAsync(() => {
    const pending$ = new Subject<any>();
    comboSpy.quoteCart.and.returnValue(pending$.asObservable());
    service.addToCart(makeProduct({ id: '10', stock: 5 }), 1);
    service.setQuoteWanted('cart', true);
    tick(300);

    // Mutate cart directly so currentQuoteKey() differs from key
    service.cart.set([{ product: makeProduct({ id: '10', stock: 5 }), quantity: 2 }]);
    pending$.next({ total: 123, problems: [] });
    expect(service.quote()).toBeNull();
  }));

  it('handles abandoned cart timer, immediate expiration, invalid timestamp, and clearAbandonClock', fakeAsync(() => {
    service.addToCart(makeProduct(), 1);

    // Invalid timestamp
    localStorage.setItem('cart_abandon_at', 'not-a-number');
    service.handleAbandonedCart();
    expect(localStorage.getItem('cart_abandon_at')).toBeNull();

    // Already expired when cart has items
    localStorage.setItem('cart_abandon_at', String(Date.now() - 700000));
    service.handleAbandonedCart();
    expect(service.isEmpty()).toBeTrue();

    // Already expired when cart is already empty -> does not throw
    localStorage.setItem('cart_abandon_at', String(Date.now() - 700000));
    service.handleAbandonedCart();
    expect(service.isEmpty()).toBeTrue();

    // Active timer expires after ABANDON_MS when cart has items
    service.addToCart(makeProduct(), 1);
    service.markCheckoutLeft();
    service.markCheckoutLeft(); // re-arms timer, clears previous
    expect(service.isEmpty()).toBeFalse();
    tick(600000);
    expect(service.isEmpty()).toBeTrue();

    // Active timer fires when cart is already empty
    service.markCheckoutLeft();
    tick(600000);
    expect(service.isEmpty()).toBeTrue();

    // clearAbandonClock while timer is active clears timer
    service.markCheckoutLeft();
    service.clearAbandonClock();
    expect(localStorage.getItem('cart_abandon_at')).toBeNull();
  }));

  it('skips browser-only operations on server platform (SSR)', () => {
    const ssr = createService('server');
    ssr.addToCart(makeProduct(), 1);
    ssr.addComboToCart(makeCombo(), 1);
    ssr.markCheckoutLeft();
    ssr.handleAbandonedCart();
    ssr.clearAbandonClock();
    ssr.clearCart();
    expect(ssr.isEmpty()).toBeTrue();
  });
});
