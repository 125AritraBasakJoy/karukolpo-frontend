import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { OutSalesService } from './out-sales.service';
import { OUT_SALES_API } from './out-sales.api';
import { ApiService } from '../api/api.service';
import { OrderService } from '../order/order.service';

describe('OUT_SALES_API & OutSalesService', () => {
  let service: OutSalesService;
  let apiSpy: jasmine.SpyObj<ApiService>;
  let orderSpy: jasmine.SpyObj<OrderService>;

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post', 'patch', 'delete']);
    orderSpy = jasmine.createSpyObj('OrderService', ['mapBackendOrder']);
    orderSpy.mapBackendOrder.and.callFake((s: any) => ({ id: s.id } as any));

    TestBed.configureTestingModule({
      providers: [
        OutSalesService,
        { provide: ApiService, useValue: apiSpy },
        { provide: OrderService, useValue: orderSpy }
      ]
    });
    service = TestBed.inject(OutSalesService);
  });

  it('exposes OUT_SALES_API endpoints', () => {
    expect(OUT_SALES_API.BASE).toBe('admin/sales');
    expect(OUT_SALES_API.LIST).toBe('admin/sales');
    expect(OUT_SALES_API.CREATE).toBe('admin/sales');
    expect(OUT_SALES_API.UPDATE('s1')).toBe('admin/sales/s1');
    expect(OUT_SALES_API.VOID('s1')).toBe('admin/sales/s1');
    expect(OUT_SALES_API.FULFILLMENT('s1')).toBe('admin/sales/s1/fulfillment');
  });

  it('lists sales with default and optional filters', () => {
    apiSpy.get.and.returnValue(of([{ id: '1' }]));
    service.listSales().subscribe(res => expect(res.length).toBe(1));
    expect(apiSpy.get).toHaveBeenCalledWith('admin/sales?skip=0&limit=100');

    service.listSales(10, 50, 'completed', 'handover').subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith('admin/sales?skip=10&limit=50&status=completed&fulfillment=handover');
  });

  it('pages through all sales in getAllSales until batch < 200', () => {
    const page1 = Array.from({ length: 200 }, (_, i) => ({ id: `s-${i}` }));
    const page2 = [{ id: 's-200' }];
    apiSpy.get.and.returnValues(of(page1), of(page2));

    let all: any[] = [];
    service.getAllSales('completed', 'delivery').subscribe(res => (all = res));
    expect(all.length).toBe(201);
    expect(apiSpy.get).toHaveBeenCalledTimes(2);
  });

  it('creates, updates, sets fulfillment, and voids sales', () => {
    apiSpy.post.and.returnValue(of({ id: 's1' }));
    service.createSale({ items: [{ product_id: 'p1', quantity: 1 }] }).subscribe(o => expect(o.id).toBe('s1'));

    apiSpy.patch.and.returnValue(of({ id: 's1' }));
    service.updateSale('s1', { note: 'fixed' }).subscribe(o => expect(o.id).toBe('s1'));

    service.setFulfillment('s1', { fulfillment: 'handover', delivered: true }).subscribe(o => expect(o.id).toBe('s1'));

    apiSpy.delete.and.returnValue(of({ id: 's1' }));
    service.voidSale('s1').subscribe(o => expect(o.id).toBe('s1'));
  });
});
