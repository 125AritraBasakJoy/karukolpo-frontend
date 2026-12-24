import { API_ENDPOINTS, ApiService, API_CONFIG } from './index';

describe('core/services index barrel', () => {
  it('exports API_ENDPOINTS with all expected endpoint groups and core symbols', () => {
    expect(API_ENDPOINTS).toBeDefined();
    expect(API_ENDPOINTS.PRODUCTS).toBeDefined();
    expect(API_ENDPOINTS.CATEGORIES).toBeDefined();
    expect(API_ENDPOINTS.ORDERS).toBeDefined();
    expect(API_ENDPOINTS.PAYMENTS).toBeDefined();
    expect(API_ENDPOINTS.ADMIN).toBeDefined();
    expect(API_ENDPOINTS.NOTIFICATIONS).toBeDefined();
    expect(API_ENDPOINTS.ANALYTICS).toBeDefined();
    expect(API_ENDPOINTS.MAINTENANCE).toBeDefined();
    expect(API_ENDPOINTS.OUT_SALES).toBeDefined();
    expect(API_ENDPOINTS.SITE_NOTICE).toBeDefined();
    expect(API_ENDPOINTS.COMBOS).toBeDefined();
    expect(ApiService).toBeDefined();
    expect(API_CONFIG).toBeDefined();
  });
});
