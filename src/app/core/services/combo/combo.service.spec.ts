import { TestBed } from '@angular/core/testing';
import { HttpContext } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { ComboService } from './combo.service';
import { COMBOS_API } from './combo.api';
import { ApiService } from '../api/api.service';
import { ProductService } from '../product/product.service';
import { SKIP_GLOBAL_LOADER } from '../../interceptors/http-context-tokens';

describe('COMBOS_API & ComboService', () => {
  let service: ComboService;
  let apiSpy: jasmine.SpyObj<ApiService>;
  let productSpy: jasmine.SpyObj<ProductService>;

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post', 'patch', 'delete']);
    productSpy = jasmine.createSpyObj('ProductService', ['mapBackendToFrontend']);
    productSpy.mapBackendToFrontend.and.callFake((p: any) => ({ id: p.id, name: p.name || 'P' } as any));

    TestBed.configureTestingModule({
      providers: [
        ComboService,
        { provide: ApiService, useValue: apiSpy },
        { provide: ProductService, useValue: productSpy }
      ]
    });

    service = TestBed.inject(ComboService);
  });

  it('exposes COMBOS_API endpoints', () => {
    expect(COMBOS_API.BASE).toBe('combos');
    expect(COMBOS_API.ADMIN_BASE).toBe('admin/combos');
    expect(COMBOS_API.LIST()).toBe('combos?limit=20');
    expect(COMBOS_API.LIST(5)).toBe('combos?limit=5');
    expect(COMBOS_API.PRODUCT_COMBOS('a/b')).toBe('products/a%2Fb/combos');
    expect(COMBOS_API.CART_QUOTE).toBe('cart/quote');
    expect(COMBOS_API.ADMIN_GET_BY_ID('c1')).toBe('admin/combos/c1');
    expect(COMBOS_API.ADMIN_UPDATE('c1')).toBe('admin/combos/c1');
    expect(COMBOS_API.ADMIN_DELETE('c1')).toBe('admin/combos/c1');
    expect(COMBOS_API.ADMIN_SUGGESTIONS()).toBe('admin/combos/suggestions?limit=10');
    expect(COMBOS_API.ADMIN_SUGGESTIONS(3)).toBe('admin/combos/suggestions?limit=3');
  });

  it('maps backend and admin combos with defaults and explicit values', () => {
    const mapped = service.mapBackendCombo({
      id: 'c1',
      name: 'Set 1',
      slot_count: 2,
      pricing_value: 100,
      items: [{ product: { id: 1 }, quantity: 2 }, { id: 2 }]
    });
    expect(mapped.kind).toBe('mix_and_match');
    expect(mapped.pricing_type).toBe('fixed_price');
    expect(mapped.items.length).toBe(2);
    expect(mapped.items[1].quantity).toBe(1);
    expect(mapped.price_is_from).toBeFalse();

    const admin1 = service.mapAdminCombo({
      id: 'c2',
      name: 'Fixed',
      kind: 'fixed',
      pricing_type: 'percent_off',
      pricing_value: 10,
      is_active: true,
      price_is_from: true
    });
    expect(admin1.status).toBe('active');
    expect(admin1.is_active).toBeTrue();
    expect(admin1.price_is_from).toBeTrue();

    const admin2 = service.mapAdminCombo({
      id: 'c3',
      name: 'Inactive',
      is_active: false,
      status_reason: 'expired'
    });
    expect(admin2.status).toBe('inactive');
    expect(admin2.is_active).toBeFalse();
    expect(admin2.status_reason).toBe('expired');
  });

  it('getCombos and getProductCombos map results and return [] on error', () => {
    apiSpy.get.and.returnValue(of([{ id: '1', name: 'C1' }]));
    let res: any[] = [];
    service.getCombos().subscribe(v => (res = v));
    expect(res.length).toBe(1);

    apiSpy.get.and.returnValue(of(null as any));
    service.getCombos(5).subscribe(v => (res = v));
    expect(res).toEqual([]);

    spyOn(console, 'error');
    apiSpy.get.and.returnValue(throwError(() => new Error('err')));
    service.getCombos().subscribe(v => (res = v));
    expect(res).toEqual([]);

    apiSpy.get.and.returnValue(of([{ id: '2', name: 'C2' }]));
    service.getProductCombos('slug-1').subscribe(v => (res = v));
    expect(res.length).toBe(1);

    apiSpy.get.and.returnValue(of(null as any));
    service.getProductCombos('slug-1').subscribe(v => (res = v));
    expect(res).toEqual([]);

    apiSpy.get.and.returnValue(throwError(() => new Error('err')));
    service.getProductCombos('slug-1').subscribe(v => (res = v));
    expect(res).toEqual([]);
  });

  it('quoteCart passes HttpContext when skipLoader=true and undefined when false', () => {
    apiSpy.post.and.returnValue(of({ total: 100 } as any));
    service.quoteCart({ items: [], combos: [] }).subscribe();
    const ctx = apiSpy.post.calls.mostRecent().args[2]?.context as HttpContext;
    expect(ctx.get(SKIP_GLOBAL_LOADER)).toBeTrue();

    service.quoteCart({ items: [], combos: [] }, false).subscribe();
    expect(apiSpy.post.calls.mostRecent().args[2]?.context).toBeUndefined();
  });

  it('handles admin CRUD and suggestions', () => {
    apiSpy.get.and.returnValue(of([{ id: 'a1', name: 'A1' }]));
    let list: any[] = [];
    service.getAdminCombos().subscribe(v => (list = v));
    expect(list.length).toBe(1);

    apiSpy.get.and.returnValue(of(null as any));
    service.getAdminCombos().subscribe(v => (list = v));
    expect(list).toEqual([]);

    apiSpy.get.and.returnValue(of({ id: 'a1', name: 'A1' }));
    service.getAdminComboById('a1').subscribe(v => expect(v.id).toBe('a1'));

    apiSpy.post.and.returnValue(of({ id: 'a2', name: 'A2' }));
    service.createAdminCombo({} as any).subscribe(v => expect(v.id).toBe('a2'));

    apiSpy.patch.and.returnValue(of({ id: 'a1', name: 'A1-upd' }));
    service.updateAdminCombo('a1', { name: 'A1-upd' }).subscribe(v => expect(v.name).toBe('A1-upd'));

    apiSpy.delete.and.returnValue(of({ deleted: true }));
    service.deleteAdminCombo('a1').subscribe(v => expect(v.deleted).toBeTrue());

    apiSpy.get.and.returnValue(of([{ products: [{ id: 1 }], orders_together: 4, list_total: 500 }, {}]));
    let suggs: any[] = [];
    service.getAdminSuggestions().subscribe(v => (suggs = v));
    expect(suggs.length).toBe(2);
    expect(suggs[1].orders_together).toBe(0);

    apiSpy.get.and.returnValue(of(null as any));
    service.getAdminSuggestions(5).subscribe(v => (suggs = v));
    expect(suggs).toEqual([]);

    spyOn(console, 'error');
    apiSpy.get.and.returnValue(throwError(() => new Error('sugg err')));
    service.getAdminSuggestions().subscribe(v => (suggs = v));
    expect(suggs).toEqual([]);
  });
});
