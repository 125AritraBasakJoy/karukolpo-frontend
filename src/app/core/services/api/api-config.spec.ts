import { API_CONFIG } from './api-config';
import { environment } from '../../../../environments/environment';

describe('API_CONFIG', () => {
  it('exposes BASE_URL matching environment.baseUrl', () => {
    expect(API_CONFIG.BASE_URL).toBe(environment.baseUrl);
  });
});
