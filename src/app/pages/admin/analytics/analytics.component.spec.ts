import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AnalyticsComponent } from './analytics.component';
import { AnalyticsService, ProductService, TrackingService } from '../../../core/services';

describe('AnalyticsComponent', () => {
  let component: AnalyticsComponent;
  let fixture: ComponentFixture<AnalyticsComponent>;
  let analyticsSpy: jasmine.SpyObj<AnalyticsService>;
  let productSpy: jasmine.SpyObj<ProductService>;
  let trackingSpy: jasmine.SpyObj<TrackingService>;

  beforeEach(async () => {
    analyticsSpy = jasmine.createSpyObj('AnalyticsService', [
      'getOverview',
      'getRevenueTimeseries',
      'getTopProducts',
      'getTopCategories',
      'getSalesBySource',
      'getTrafficConversion',
      'getOrdersBreakdown',
      'getDiscounts',
      'getOrdersRisk',
      'getProfitableProducts',
      'getCustomers',
      'getGeography',
      'getCustomerSegments',
      'getCustomerCohorts',
      'getPatternsTime',
      'getPatternsBasket',
      'getInventoryHealth',
      'getInventorySlowMovers',
      'getTrafficOverview',
      'getTrafficSources',
      'getTrafficLanding',
      'getTrafficGeo',
      'getMarketingAttribution',
      'getJourneyFunnel',
      'getJourneyProductInterest',
      'getJourneyAbandonedCarts',
      'getJourneyEngagement',
      'getDeviceJourney'
    ]);
    productSpy = jasmine.createSpyObj('ProductService', ['getProductsWithCount']);
    trackingSpy = jasmine.createSpyObj('TrackingService', ['getVisits']);

    analyticsSpy.getOverview.and.returnValue(of({
      revenue: { realized: { total: '1500' }, realized_goods_change_pct: 12 },
      orders: { realized: 5, booked_change_pct: 8 },
      aov: { realized_total: '300' },
      customers: { total: 4 },
      action_queue: { pending_orders: 2, payments_to_verify: 1, low_stock: 3, refunds_due: 0 }
    } as any));
    analyticsSpy.getRevenueTimeseries.and.returnValue(of({
      labels: ['D1', 'D2'],
      realized: { total: ['100', '200'], orders: [1, 2] },
      booked: { total: ['120', '220'], orders: [2, 3] },
      period: '30d',
      granularity: 'day'
    } as any));
    analyticsSpy.getTopProducts.and.returnValue(of([
      { product_id: 'p1', name: 'Very Long Handcrafted Clay Pot Name', revenue: '500', units: 5 },
      { product_id: 'p2', name: 'Lamp', revenue: 0, units: 1 }
    ] as any));
    analyticsSpy.getTopCategories.and.returnValue(of([
      { category_id: 'c1', name: 'Clay', revenue: '500', units: 5, share_of_goods_pct: '50' },
      { category_id: 'c2', name: 'Wood', revenue: 0, units: 1 }
    ] as any));
    analyticsSpy.getSalesBySource.and.returnValue(of({
      period: '30d',
      by_source: [
        { key: 'fb', orders: 2, goods_revenue: '250', total_revenue: '300' },
        { key: 'unspecified', orders: 1 }
      ]
    } as any));
    analyticsSpy.getTrafficConversion.and.returnValue(of({
      by_source: [
        { source: 'Direct', orders: 5, conversion_pct: 10, unique_visitors: 50, buyers: 5 },
        { source: '', orders: 0, conversion_pct: 0, unique_visitors: 0, buyers: 0 }
      ]
    } as any));
    analyticsSpy.getOrdersBreakdown.and.returnValue(of({
      by_status: { Confirmed: 5, Pending: 2 },
      by_payment_method: { cod: 5, bkash: 2 },
      revenue_by_payment_method: { cod: '500' }
    } as any));
    analyticsSpy.getDiscounts.and.returnValue(of({
      total_discount_given: '100',
      promo_code_usage: [{ code: 'SAVE10', uses: 2 }],
      discounted_order_pct: 15,
      gift_units: 1,
      gift_cost: '50'
    } as any));
    analyticsSpy.getOrdersRisk.and.returnValue(of({
      cancellation_by_payment: [
        { payment_method: 'cod', cancellation_rate_pct: 25, total: 10 },
        { payment_method: 'bkash', cancellation_rate_pct: 10, total: 5 }
      ],
      aging: { pending_over_24h: 2, cod_processing_over_3d: 1 }
    } as any));
    analyticsSpy.getProfitableProducts.and.returnValue(of([
      { product_id: 'p1', name: 'Pot', cost: '300', revenue: '500', profit: '200', units: '5' },
      { product_id: 'p2', name: 'Cup', cost: '0', revenue: '0', units_sold: '2' },
      { product_id: 'p3', name: 'Bowl', revenue: '100', quantity: '1' }
    ] as any));
    analyticsSpy.getCustomers.and.returnValue(of({
      total: 50,
      new: 10,
      returning: 40,
      top_customers: [
        { name: 'Alice', phone: '017', orders: 3, spend: '1500' },
        { phone: '018', orders: 1 }
      ]
    } as any));
    analyticsSpy.getGeography.and.returnValue(of({
      areas: [
        { area: 'Dhaka', total_revenue: '1000', orders: 5, customers: 4 },
        { area: '', orders: 1, customers: 1 }
      ]
    } as any));
    analyticsSpy.getCustomerSegments.and.returnValue(of({
      segments: { VIP: { customers: 10, revenue: '1000' }, Regular: { customers: 20 } }
    } as any));
    analyticsSpy.getCustomerCohorts.and.returnValue(of({
      cohorts: [{ cohort: '2026-01', size: 10, retention_pct: [100, 50] }]
    } as any));
    analyticsSpy.getPatternsTime.and.returnValue(of({
      cells: [
        { dow: 1, hour: 10, revenue: '300', orders: 3 },
        { dow: 1, hour: 10, revenue: '200', orders: 2 },
        { dow: 9, hour: 12, orders: 1 }
      ]
    } as any));
    analyticsSpy.getPatternsBasket.and.returnValue(of({
      orders: 10,
      frequently_bought_together: [{ product_a: 'Pot', product_b: 'Lamp', count: 3, confidence: 30 }]
    } as any));
    analyticsSpy.getInventoryHealth.and.returnValue(of({
      total_products: 10,
      out_of_stock_count: 1,
      low_stock: ['p2'],
      low_stock_threshold: 5,
      in_stock_count: 9,
      stock_value: '5000',
      stock_value_cost: '2500',
      cost_coverage_pct: '80'
    } as any));
    analyticsSpy.getInventorySlowMovers.and.returnValue(of({
      slow_movers: [{ name: 'Old Vase', sold: 0, on_hand: 5, sell_through_pct: 0, frozen_value: '1000' }]
    } as any));
    analyticsSpy.getTrafficOverview.and.returnValue(of({ total_visits: 100 } as any));
    analyticsSpy.getTrafficSources.and.returnValue(of({
      by_resolved_source: [{ key: 'google', visits: 50 }, { key: '', visits: 10 }]
    } as any));
    analyticsSpy.getTrafficLanding.and.returnValue(of({
      landing_pages: [{ path: '/shop', visits: 40 }, { path: '', visits: 5 }]
    } as any));
    analyticsSpy.getTrafficGeo.and.returnValue(of({
      countries: [
        { country: '??', unique_visitors: 20 },
        { country: 'BD', unique_visitors: 30 },
        { country: 'US', unique_visitors: 10 },
        { country: '', unique_visitors: 5 }
      ]
    } as any));
    analyticsSpy.getMarketingAttribution.and.returnValue(of({
      by_source: [{ key: 'Direct', orders: 3, total_revenue: '300' }, { key: '', orders: 1 }],
      unattributed_orders: 2,
      attribution: 'Last click'
    } as any));
    analyticsSpy.getJourneyFunnel.and.returnValue(of({
      stages: [
        { stage: 'landed', label: 'Landed', devices: 100, pct_of_landed: 100, pct_of_previous: null },
        { stage: 'viewed_product', label: 'Viewed', devices: 60, pct_of_landed: 60, pct_of_previous: 60 },
        { stage: 'added_to_cart', label: 'Cart', devices: 20, pct_of_landed: 20, pct_of_previous: 33.3 },
        { stage: 'began_checkout', label: 'Checkout', devices: 10, pct_of_landed: 10, pct_of_previous: 50 },
        { stage: 'purchased', label: 'Purchased', devices: 5, pct_of_landed: 5, pct_of_previous: 50 },
        { stage: 'custom_stage', label: 'Custom', devices: 1, pct_of_landed: 1, pct_of_previous: 20 }
      ]
    } as any));
    analyticsSpy.getJourneyProductInterest.and.returnValue(of({ products: [{ product_id: 'p1', views: 20 }] } as any));
    analyticsSpy.getJourneyAbandonedCarts.and.returnValue(of({ carts: [] } as any));
    analyticsSpy.getJourneyEngagement.and.returnValue(of({ rows: [] } as any));
    analyticsSpy.getDeviceJourney.and.returnValue(of([{ event: 'page_view', timestamp: '2026-01-01' }] as any));

    productSpy.getProductsWithCount.and.returnValue(of({
      items: [{ id: 'p1', code: 'C1', stock: 10 }],
      total: 10
    } as any));

    trackingSpy.getVisits.and.returnValue(of([
      { visitor_id: 'v1', landing_path: '/', referrer: 'google', user_agent: 'Android Mobile', country: null },
      { visitor_id: 'v2', landing_path: '/about', referrer: 'fb', user_agent: 'iPad Tablet', country: 'US' },
      { visitor_id: 'v3', landing_path: '/contact', referrer: '', user_agent: 'Mozilla Desktop', country: null }
    ]));

    await TestBed.configureTestingModule({
      imports: [AnalyticsComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: AnalyticsService, useValue: analyticsSpy },
        { provide: ProductService, useValue: productSpy },
        { provide: TrackingService, useValue: trackingSpy },
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AnalyticsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should load overview tab on init and handle period/channel changes', () => {
    expect(analyticsSpy.getOverview).toHaveBeenCalled();
    expect(component.charts['overviewRevenue']).toBeDefined();
    expect(component.charts['overviewFunnel']).toBeDefined();
    expect(component.overviewData()?.conversion_rate).toBe(10);

    component.setPeriod('12m');
    expect(component.salesGranularity()).toBe('week');
    component.salesGranularity.set('day');
    TestBed.flushEffects();
    component.setChannel('online');
    expect(component.selectedChannel()).toBe('online');
    TestBed.flushEffects();
  });

  it('should load all tabs and invoke chart tooltip callbacks', () => {
    for (const tab of ['sales', 'customers', 'inventory', 'traffic', 'journey', 'engagement'] as const) {
      component.setTab(tab);
      TestBed.flushEffects();
    }

    expect(analyticsSpy.getOrdersBreakdown).toHaveBeenCalled();
    expect(analyticsSpy.getCustomers).toHaveBeenCalled();
    expect(analyticsSpy.getInventoryHealth).toHaveBeenCalled();
    expect(analyticsSpy.getTrafficOverview).toHaveBeenCalled();
    expect(analyticsSpy.getJourneyFunnel).toHaveBeenCalled();
    expect(analyticsSpy.getJourneyEngagement).toHaveBeenCalled();
    expect(component.cartCloseRate()).toBe(25);
    expect(component.funnelDropoffRate()).toBe(95);

    // Tooltip callbacks
    const payLabel = component.charts['salesPayment'].options.plugins.tooltip.callbacks.label({
      dataIndex: 0, parsed: 500, label: 'cod'
    });
    expect(payLabel).toContain('500');
    const payLabelMissing = component.charts['salesPayment'].options.plugins.tooltip.callbacks.label({
      dataIndex: 99, parsed: 0, label: 'none'
    });
    expect(payLabelMissing).toContain('0 orders');

    const profLabel = component.charts['salesProfitable'].options.plugins.tooltip.callbacks.label({
      parsed: { x: 200 }
    });
    expect(profLabel).toContain('200');

    const catLabel = component.charts['topCategoriesChart'].options.plugins.tooltip.callbacks.label({
      dataIndex: 0, parsed: { y: 5 }
    });
    expect(catLabel).toContain('50% of goods');
    const catLabelNoExtra = component.charts['topCategoriesChart'].options.plugins.tooltip.callbacks.label({
      dataIndex: 1, parsed: 1
    });
    expect(catLabelNoExtra).toContain('Units: 1');

    const funnelTooltip = component.charts['journeyFunnelChart'].options.plugins.tooltip.callbacks.label;
    expect(funnelTooltip({ dataIndex: 0, parsed: { x: 100 } }).length).toBe(2);
    expect(funnelTooltip({ dataIndex: 1, parsed: { x: 60 } }).length).toBe(3);
    expect(funnelTooltip({ dataIndex: 99, parsed: { x: 0 } })).toBe('0 devices');

    component.setEngagementLimit(25);
    expect(component.engagementLimit()).toBe(25);
  });

  it('should cover fallback branches in overview, sales, customers, inventory, traffic, journey, and engagement', () => {
    // Subdistrict geo + single-point timeseries + fallback shapes
    analyticsSpy.getOverview.and.returnValue(of({
      total_revenue: 500,
      total_orders: 3,
      average_order_value: 150,
      active_customers: 2,
      action_queue: { pending_orders: 'bad', payments_to_verify: 'bad', low_stock: 'bad', refunds_due: 'bad' }
    } as any));
    analyticsSpy.getRevenueTimeseries.and.returnValue(of({
      labels: ['D1'],
      realized: {},
      booked: {}
    } as any));
    analyticsSpy.getTrafficOverview.and.returnValue(of({ total_sessions: 42 } as any));
    analyticsSpy.getTrafficConversion.and.returnValue(of({ steps: [{ step_name: 'Visit', count: 10, drop_off_percentage: 0 }] } as any));
    component.setTab('overview');
    TestBed.flushEffects();

    // Overview with alternative orders shapes & null timeseries/conversion elements
    analyticsSpy.getOverview.and.returnValue(of({
      orders: { completed: 3 },
      action_queue: {}
    } as any));
    analyticsSpy.getRevenueTimeseries.and.returnValue(of({
      labels: ['D1'],
      realized: { total: [null], orders: [null] },
      booked: { total: [null], orders: [null] }
    } as any));
    analyticsSpy.getTrafficConversion.and.returnValue(of({
      by_source: [{ source: '', orders: 0, conversion_pct: 0, unique_visitors: 0, buyers: 0 }]
    } as any));
    component.setTab('overview');
    TestBed.flushEffects();
    (component as any).fetchOverviewTab('30d');

    analyticsSpy.getOverview.and.returnValue(of({
      orders: { total: 4 }
    } as any));
    (component as any).fetchOverviewTab('30d');

    // Sales fallback shapes (empty data, array/object fallbacks)
    analyticsSpy.getRevenueTimeseries.and.returnValue(of({ data: [{ date: 'D1', revenue: 100, orders: 1 }] } as any));
    analyticsSpy.getOrdersBreakdown.and.returnValue(of({ by_status: [], by_payment_method: [] } as any));
    analyticsSpy.getProfitableProducts.and.returnValue(of({ products: [{ name: 'X', revenue: '100' }] } as any));
    analyticsSpy.getDiscounts.and.returnValue(of({ total_discount_amount: 10, discount_impact: 5 } as any));
    analyticsSpy.getOrdersRisk.and.returnValue(of({ orders: [{ order_id: 'o1', risk_reasons: ['COD'] }] } as any));
    analyticsSpy.getSalesBySource.and.returnValue(of({ by_source: [{ key: '', orders: 0 }] } as any));
    component.setTab('sales');
    TestBed.flushEffects();

    // Customers subdistrict & fallback shapes
    component.geoGroupBy.set('subdistrict');
    analyticsSpy.getCustomers.and.returnValue(of({ total_customers: 5, new_customers: 2, returning_customers: 3, top_customers: [{ name: '', phone: '', orders: 0 }] } as any));
    analyticsSpy.getCustomerSegments.and.returnValue(of({ segments: { X: { customers: 0 } } } as any));
    analyticsSpy.getCustomerCohorts.and.returnValue(of({ cohorts: [{}] } as any));
    analyticsSpy.getPatternsTime.and.returnValue(of({ cells: [{ dow: 0, hour: 10 }] } as any));
    analyticsSpy.getGeography.and.returnValue(of({ areas: [{}] } as any));
    component.setTab('customers');
    TestBed.flushEffects();

    analyticsSpy.getCustomerSegments.and.returnValue(of({} as any));
    analyticsSpy.getCustomerCohorts.and.returnValue(of({} as any));
    analyticsSpy.getPatternsTime.and.returnValue(of({
      by_day_of_week: [{ day: 'Mon', orders: 2, revenue: 100 }],
      by_hour: [{ hour: 9, orders: 1, revenue: 50 }]
    } as any));
    analyticsSpy.getGeography.and.returnValue(of({ data: [] } as any));
    (component as any).fetchCustomersTab('30d', 'district');

    // Inventory fallback shapes
    productSpy.getProductsWithCount.and.returnValue(of({ items: [], total: 0 } as any));
    analyticsSpy.getTopProducts.and.returnValue(of([{ product_id: null, name: 'X' }] as any));
    analyticsSpy.getTopCategories.and.returnValue(of([{}] as any));
    analyticsSpy.getInventoryHealth.and.returnValue(of({ total_products: 5, out_of_stock: 1, low_stock: 2 } as any));
    analyticsSpy.getInventorySlowMovers.and.returnValue(of({ slow_movers: [{}] } as any));
    analyticsSpy.getPatternsBasket.and.returnValue(of({ orders: 0, frequently_bought_together: [{}] } as any));
    component.setTab('inventory');
    TestBed.flushEffects();

    // Traffic fallback shapes
    analyticsSpy.getTrafficSources.and.returnValue(of({ by_source: [{}] } as any));
    analyticsSpy.getTrafficLanding.and.returnValue(of({ landing_pages: [{}] } as any));
    analyticsSpy.getTrafficGeo.and.returnValue(of({ countries: [{}] } as any));
    analyticsSpy.getMarketingAttribution.and.returnValue(of({ by_source: [{}] } as any));
    trackingSpy.getVisits.and.returnValue(of(null as any));
    component.setTab('traffic');
    TestBed.flushEffects();

    analyticsSpy.getTrafficLanding.and.returnValue(of({ pages: [] } as any));
    analyticsSpy.getTrafficGeo.and.returnValue(of({ regions: [{ region: 'BD', sessions: 10 }, { region: '', sessions: 2 }] } as any));
    analyticsSpy.getMarketingAttribution.and.returnValue(of({ channels: [] } as any));
    (component as any).fetchTrafficTab('30d');

    // Journey null/empty branches & chart options defaults
    analyticsSpy.getJourneyFunnel.and.returnValue(of(null as any));
    analyticsSpy.getJourneyProductInterest.and.returnValue(of(null as any));
    analyticsSpy.getJourneyAbandonedCarts.and.returnValue(of(null as any));
    component.setTab('journey');
    TestBed.flushEffects();
    expect(component.cartCloseRate()).toBe(0);
    expect(component.funnelDropoffRate()).toBe(0);
    (component as any).buildJourneyFunnelChart(null);
    (component as any).buildJourneyFunnelChart({ stages: [] });
    (component as any).getLineChartOptions();
    (component as any).getBarChartOptions();
  });

  it('should handle error responses across all tabs', () => {
    analyticsSpy.getOverview.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getRevenueTimeseries.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getTrafficOverview.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getTrafficConversion.and.returnValue(throwError(() => new Error('err')));

    analyticsSpy.getOrdersBreakdown.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getProfitableProducts.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getDiscounts.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getOrdersRisk.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getSalesBySource.and.returnValue(throwError(() => new Error('err')));

    analyticsSpy.getCustomers.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getCustomerSegments.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getCustomerCohorts.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getPatternsTime.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getGeography.and.returnValue(throwError(() => new Error('err')));

    analyticsSpy.getTopProducts.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getTopCategories.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getInventoryHealth.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getInventorySlowMovers.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getPatternsBasket.and.returnValue(throwError(() => new Error('err')));
    productSpy.getProductsWithCount.and.returnValue(throwError(() => new Error('err')));

    analyticsSpy.getTrafficSources.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getTrafficLanding.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getTrafficGeo.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getMarketingAttribution.and.returnValue(throwError(() => new Error('err')));
    trackingSpy.getVisits.and.returnValue(throwError(() => new Error('err')));

    analyticsSpy.getJourneyFunnel.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getJourneyProductInterest.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getJourneyAbandonedCarts.and.returnValue(throwError(() => new Error('err')));
    analyticsSpy.getJourneyEngagement.and.returnValue(throwError(() => new Error('err')));

    component.setTab('engagement');
    TestBed.flushEffects();
    for (const tab of ['overview', 'sales', 'customers', 'inventory', 'traffic'] as const) {
      component.setTab(tab);
      TestBed.flushEffects();
      expect(component.errorStates[tab]()).toBeTrue();
    }

    component.setTab('journey');
    TestBed.flushEffects();
    expect(component.journeyFunnel()).toBeNull();

    component.setTab('engagement');
    TestBed.flushEffects();
    expect(component.journeyEngagement()).toBeNull();
  });

  it('should filter visit events and detect devices', () => {
    component.loadVisits();
    expect(component.filteredVisitEvents().length).toBe(3);

    component.visitorSearchQuery.set('google');
    component.visitorDeviceFilter.set('mobile');
    component.visitorLocationFilter.set('local');
    expect(component.filteredVisitEvents().length).toBe(1);

    component.visitorSearchQuery.set('/about');
    component.visitorDeviceFilter.set('tablet');
    component.visitorLocationFilter.set('intl');
    expect(component.filteredVisitEvents().length).toBe(1);

    component.visitorSearchQuery.set('v3');
    component.visitorDeviceFilter.set('desktop');
    component.visitorLocationFilter.set('all');
    expect(component.filteredVisitEvents().length).toBe(1);

    expect(component.getDeviceIcon('')).toBe('pi pi-desktop');
    expect(component.getDeviceIcon('iPhone')).toBe('pi pi-phone');
    expect(component.getDeviceIcon('iPad')).toBe('pi pi-tablet');
    expect(component.getDeviceIcon('Windows')).toBe('pi pi-desktop');
    expect(component.getDeviceName('')).toBe('Desktop');
    expect(component.getDeviceName('Android')).toBe('Mobile');
    expect(component.getDeviceName('iPad')).toBe('Tablet');
    expect(component.getDeviceName('Windows')).toBe('Desktop');

    trackingSpy.getVisits.and.returnValue(of(null as any));
    component.loadVisits();
    expect(component.visitEvents()).toEqual([]);

    trackingSpy.getVisits.and.returnValue(throwError(() => new Error('err')));
    component.loadVisits();
  });

  it('should format dwell seconds and engagement severity', () => {
    expect(component.formatDwellSeconds(0)).toBe('0s');
    expect(component.formatDwellSeconds(45)).toBe('45s');
    expect(component.formatDwellSeconds(125)).toBe('2m 5s');

    expect(component.getEngagementSeverity(60)).toBe('success');
    expect(component.getEngagementSeverity(25)).toBe('info');
    expect(component.getEngagementSeverity(10)).toBe('warn');
    expect(component.getEngagementSeverity(1)).toBe('secondary');
  });

  it('should inspect device journey, validate hash, handle errors, and copy hash', fakeAsync(() => {
    component.inspectDeviceJourney('');
    component.loadDeviceTimeline('');
    component.loadDeviceTimeline('short');
    expect(component.timelineError()).toContain('64-character');

    const validHash = 'a'.repeat(64);
    component.inspectDeviceJourney(validHash);
    expect(component.selectedDeviceJourney().length).toBe(1);

    analyticsSpy.getDeviceJourney.and.returnValue(of(null as any));
    component.loadDeviceTimeline(validHash);
    expect(component.timelineError()).toContain('No journey events');

    analyticsSpy.getDeviceJourney.and.returnValue(throwError(() => ({ error: { detail: 'Failed' } })));
    component.loadDeviceTimeline(validHash);
    expect(component.timelineError()).toBe('Failed');

    analyticsSpy.getDeviceJourney.and.returnValue(throwError(() => ({})));
    component.loadDeviceTimeline(validHash);
    expect(component.timelineError()).toBe('Failed to load device journey trail.');

    const writeText = jasmine.createSpy('writeText').and.returnValue(Promise.resolve());
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    component.copyToClipboard(validHash);
    tick();
    expect(component.deviceCopied()).toBeTrue();
    tick(2000);
    expect(component.deviceCopied()).toBeFalse();
  }));

  it('should map all journey event and stage helpers', () => {
    const events = ['page_view', 'view_product', 'add_to_cart', 'remove_from_cart', 'begin_checkout', 'purchase', 'custom_evt', ''];
    for (const e of events) {
      expect(component.getJourneyEventIcon(e)).toBeTruthy();
      expect(component.getJourneyEventBadgeClass(e)).toBeTruthy();
      expect(component.getJourneyEventMarkerClass(e)).toBeTruthy();
      expect(component.getJourneyEventBorderClass(e)).toBeDefined();
      expect(component.getJourneyEventLabel(e)).toBeDefined();
    }

    const stages = ['landed', 'viewed_product', 'added_to_cart', 'began_checkout', 'purchased', 'other'];
    for (const s of stages) {
      expect(component.getJourneyStageIcon(s)).toBeTruthy();
      expect(component.getJourneyStageColor(s)).toBeTruthy();
    }
  });

  it('should cover remaining defensive branches across tab fetchers and chart builders', () => {
    analyticsSpy.getOverview.and.returnValue(of({ orders: {} } as any));
    analyticsSpy.getRevenueTimeseries.and.returnValue(of({
      labels: ['2026-01-01'],
      realized: {},
      booked: {},
      data: [{ date: '2026-01-01', revenue: 100 }]
    } as any));
    analyticsSpy.getTrafficOverview.and.returnValue(of({} as any));
    analyticsSpy.getTrafficConversion.and.returnValue(of({ steps: [{ step_name: 'S', count: 1, drop_off_percentage: 0 }] } as any));
    (component as any).fetchOverviewTab('30d');

    // Also test buildOverviewCharts when points lack realized_revenue / booked_revenue
    component.revenueTimeseries.set({
      data: [{ date: '2026-01-01', revenue: 100 } as any],
      period: '30d',
      granularity: 'day'
    });
    (component as any).buildOverviewCharts();

    analyticsSpy.getProfitableProducts.and.returnValue(of({ products: [{ product_id: 'p1', name: 'P', cost: 0, revenue: 0 }] } as any));
    analyticsSpy.getOrdersRisk.and.returnValue(of({} as any));
    analyticsSpy.getSalesBySource.and.returnValue(of({} as any));
    (component as any).fetchSalesTab('30d', 'day');

    analyticsSpy.getPatternsTime.and.returnValue(of({
      by_hour: [{ hour: 0, orders: 1, revenue: 10 }, { hour: 0, orders: 2, revenue: 20 }]
    } as any));
    analyticsSpy.getGeography.and.returnValue(of({} as any));
    (component as any).fetchCustomersTab('30d');

    analyticsSpy.getTopProducts.and.returnValue(of(null as any));
    analyticsSpy.getTopCategories.and.returnValue(of(null as any));
    productSpy.getProductsWithCount.and.returnValue(of({} as any));
    (component as any).fetchInventoryTab('30d');

    analyticsSpy.getTrafficSources.and.returnValue(of({} as any));
    analyticsSpy.getTrafficLanding.and.returnValue(of({} as any));
    analyticsSpy.getTrafficGeo.and.returnValue(of({} as any));
    analyticsSpy.getMarketingAttribution.and.returnValue(of({} as any));
    (component as any).fetchTrafficTab('30d');

    // Cover profitable fallback when response is {} and patternsTime by_hour sort with falsy hours
    analyticsSpy.getProfitableProducts.and.returnValue(of({} as any));
    (component as any).fetchSalesTab('30d', 'day');

    analyticsSpy.getPatternsTime.and.returnValue(of({
      cells: [
        { dow: 0, hour: 0, orders: 1, revenue: '10' },
        { dow: 1, hour: null, orders: 2, revenue: '20' },
        { dow: 2, hour: 5, orders: 3, revenue: '30' }
      ]
    } as any));
    (component as any).fetchCustomersTab('30d');

    expect(component.topProducts()).toEqual([]);
  });
});

describe('AnalyticsComponent (Server Platform)', () => {
  it('should skip loadTabData on non-browser platform', async () => {
    const analyticsSpy = jasmine.createSpyObj('AnalyticsService', ['getOverview']);
    await TestBed.configureTestingModule({
      imports: [AnalyticsComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: AnalyticsService, useValue: analyticsSpy },
        { provide: ProductService, useValue: {} },
        { provide: TrackingService, useValue: {} },
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(AnalyticsComponent);
    fixture.detectChanges();
    expect(analyticsSpy.getOverview).not.toHaveBeenCalled();
  });
});
