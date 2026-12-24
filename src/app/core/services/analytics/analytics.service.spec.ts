import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { AnalyticsService } from './analytics.service';
import { ANALYTICS_API } from './analytics.api';
import { ApiService } from '../api/api.service';

describe('ANALYTICS_API & AnalyticsService', () => {
  let service: AnalyticsService;
  let apiSpy: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get']);
    apiSpy.get.and.returnValue(of({} as any));

    TestBed.configureTestingModule({
      providers: [
        AnalyticsService,
        { provide: ApiService, useValue: apiSpy }
      ]
    });

    service = TestBed.inject(AnalyticsService);
  });

  it('builds ANALYTICS_API endpoints with default and custom arguments', () => {
    expect(ANALYTICS_API.BASE).toBe('admin/analytics');
    expect(ANALYTICS_API.OVERVIEW()).toBe('admin/analytics/overview?period=30d&channel=all');
    expect(ANALYTICS_API.OVERVIEW('7d', 'pos')).toBe('admin/analytics/overview?period=7d&channel=pos');
    expect(ANALYTICS_API.REVENUE_TIMESERIES()).toBe('admin/analytics/revenue-timeseries?period=30d&granularity=day&channel=all');
    expect(ANALYTICS_API.ORDERS_BREAKDOWN()).toBe('admin/analytics/orders-breakdown?period=30d&channel=all');
    expect(ANALYTICS_API.GEOGRAPHY()).toBe('admin/analytics/geography?period=30d&group_by=district&channel=all&limit=50');
    expect(ANALYTICS_API.TOP_PRODUCTS()).toBe('admin/analytics/top-products?period=30d&by=revenue&limit=10&channel=all');
    expect(ANALYTICS_API.TOP_CATEGORIES()).toBe('admin/analytics/top-categories?period=30d&limit=10&channel=all');
    expect(ANALYTICS_API.INVENTORY_HEALTH).toBe('admin/analytics/inventory-health');
    expect(ANALYTICS_API.CUSTOMERS()).toBe('admin/analytics/customers?period=30d&limit=10&channel=all');
    expect(ANALYTICS_API.DISCOUNTS()).toBe('admin/analytics/discounts?period=30d&channel=all');
    expect(ANALYTICS_API.CUSTOMER_SEGMENTS()).toBe('admin/analytics/customers/segments?period=30d&channel=all');
    expect(ANALYTICS_API.CUSTOMER_COHORTS()).toBe('admin/analytics/customers/cohorts?months=6&channel=all');
    expect(ANALYTICS_API.PATTERNS_TIME()).toBe('admin/analytics/patterns/time?period=30d&channel=all');
    expect(ANALYTICS_API.PATTERNS_BASKET()).toBe('admin/analytics/patterns/basket?period=30d&limit=10&channel=all');
    expect(ANALYTICS_API.INVENTORY_SLOW_MOVERS()).toBe('admin/analytics/inventory/slow-movers?period=30d&channel=all');
    expect(ANALYTICS_API.ORDERS_RISK()).toBe('admin/analytics/orders/risk?period=30d&channel=all');
    expect(ANALYTICS_API.PRODUCTS_PROFITABLE()).toBe('admin/analytics/products/profitable?period=30d&limit=10&channel=all');
    expect(ANALYTICS_API.MARKETING_ATTRIBUTION()).toBe('admin/analytics/marketing/attribution?period=30d');
    expect(ANALYTICS_API.TRAFFIC_OVERVIEW()).toBe('admin/analytics/traffic/overview?period=30d');
    expect(ANALYTICS_API.TRAFFIC_SOURCES()).toBe('admin/analytics/traffic/sources?period=30d');
    expect(ANALYTICS_API.TRAFFIC_LANDING()).toBe('admin/analytics/traffic/landing?period=30d');
    expect(ANALYTICS_API.TRAFFIC_GEO()).toBe('admin/analytics/traffic/geo?period=30d');
    expect(ANALYTICS_API.TRAFFIC_CONVERSION()).toBe('admin/analytics/traffic/conversion?period=30d');
    expect(ANALYTICS_API.SALES_BY_SOURCE()).toBe('admin/analytics/sales-by-source?period=30d');
    expect(ANALYTICS_API.JOURNEY_FUNNEL()).toBe('admin/analytics/journey/funnel?period=30d');
    expect(ANALYTICS_API.JOURNEY_PRODUCT_INTEREST()).toBe('admin/analytics/journey/product-interest?period=30d&limit=20');
    expect(ANALYTICS_API.JOURNEY_ABANDONED_CARTS()).toBe('admin/analytics/journey/abandoned-carts?period=30d&limit=50');
    expect(ANALYTICS_API.JOURNEY_ENGAGEMENT()).toBe('admin/analytics/journey/engagement?limit=50');
    expect(ANALYTICS_API.JOURNEY_DEVICE_TIMELINE('dev/1')).toBe('track/journey?device=dev%2F1&limit=200');
  });

  it('calls ApiService.get for all analytics methods with defaults and custom args', () => {
    service.getOverview().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.OVERVIEW('30d', 'all'));
    service.getOverview('7d', 'web').subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.OVERVIEW('7d', 'web'));

    service.getRevenueTimeseries().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.REVENUE_TIMESERIES('30d', 'day', 'all'));
    service.getRevenueTimeseries('7d', 'week', 'pos').subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.REVENUE_TIMESERIES('7d', 'week', 'pos'));

    service.getOrdersBreakdown().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.ORDERS_BREAKDOWN('30d', 'all'));

    service.getGeography().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.GEOGRAPHY('30d', 'district', 'all', 50));

    service.getTopProducts().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.TOP_PRODUCTS('30d', 'revenue', 10, 'all'));

    service.getTopCategories().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.TOP_CATEGORIES('30d', 10, 'all'));

    service.getInventoryHealth().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.INVENTORY_HEALTH);

    service.getCustomers().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.CUSTOMERS('30d', 10, 'all'));

    service.getDiscounts().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.DISCOUNTS('30d', 'all'));

    service.getCustomerSegments().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.CUSTOMER_SEGMENTS('30d', 'all'));

    service.getCustomerCohorts().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.CUSTOMER_COHORTS(6, 'all'));

    service.getPatternsTime().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.PATTERNS_TIME('30d', 'all'));

    service.getPatternsBasket().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.PATTERNS_BASKET('30d', 10, 'all'));

    service.getInventorySlowMovers().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.INVENTORY_SLOW_MOVERS('30d', 'all'));

    service.getOrdersRisk().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.ORDERS_RISK('30d', 'all'));

    service.getProfitableProducts().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.PRODUCTS_PROFITABLE('30d', 10, 'all'));

    service.getSalesBySource().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.SALES_BY_SOURCE('30d'));

    service.getMarketingAttribution().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.MARKETING_ATTRIBUTION('30d'));

    service.getTrafficOverview().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.TRAFFIC_OVERVIEW('30d'));

    service.getTrafficSources().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.TRAFFIC_SOURCES('30d'));

    service.getTrafficLanding().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.TRAFFIC_LANDING('30d'));

    service.getTrafficGeo().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.TRAFFIC_GEO('30d'));

    service.getTrafficConversion().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.TRAFFIC_CONVERSION('30d'));

    service.getJourneyFunnel().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.JOURNEY_FUNNEL('30d'));

    service.getJourneyProductInterest().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.JOURNEY_PRODUCT_INTEREST('30d', 20));

    service.getJourneyAbandonedCarts().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.JOURNEY_ABANDONED_CARTS('30d', 50));

    service.getJourneyEngagement().subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.JOURNEY_ENGAGEMENT(50));

    service.getDeviceJourney('abc').subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.JOURNEY_DEVICE_TIMELINE('abc', 200));
    service.getDeviceJourney('abc', 50).subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith(ANALYTICS_API.JOURNEY_DEVICE_TIMELINE('abc', 50));
  });
});
