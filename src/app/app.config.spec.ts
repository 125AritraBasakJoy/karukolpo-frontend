import { appConfig } from './app.config';

describe('appConfig', () => {
  it('defines application providers', () => {
    expect(appConfig).toBeDefined();
    expect(Array.isArray(appConfig.providers)).toBeTrue();
    expect(appConfig.providers.length).toBeGreaterThan(0);
  });
});
