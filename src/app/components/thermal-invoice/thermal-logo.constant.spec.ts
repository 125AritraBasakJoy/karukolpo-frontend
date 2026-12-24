import { THERMAL_LOGO_BASE64 } from './thermal-logo.constant';

describe('THERMAL_LOGO_BASE64', () => {
  it('should be a valid base64 JPEG data URI', () => {
    expect(typeof THERMAL_LOGO_BASE64).toBe('string');
    expect(THERMAL_LOGO_BASE64.length).toBeGreaterThan(100);
    expect(THERMAL_LOGO_BASE64.startsWith('data:image/jpeg;base64,')).toBeTrue();
  });
});
