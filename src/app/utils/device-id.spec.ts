import { getDeviceId } from './device-id';

describe('getDeviceId', () => {
  const DEVICE_ID_KEY = 'karukolpo_device_id';

  beforeEach(() => {
    localStorage.removeItem(DEVICE_ID_KEY);
  });

  afterEach(() => {
    localStorage.removeItem(DEVICE_ID_KEY);
  });

  it('generates ephemeral id without localStorage when not in browser', () => {
    const id = getDeviceId(false);
    expect(id).toBeTruthy();
    expect(localStorage.getItem(DEVICE_ID_KEY)).toBeNull();
  });

  it('returns existing device id from localStorage if present', () => {
    localStorage.setItem(DEVICE_ID_KEY, 'existing-device-123');
    const id = getDeviceId();
    expect(id).toBe('existing-device-123');
  });

  it('generates and stores a new device id using crypto.randomUUID when available', () => {
    const uuidSpy = spyOn(crypto, 'randomUUID').and.returnValue('11111111-2222-4333-8444-555555555555');
    const id = getDeviceId();

    expect(uuidSpy).toHaveBeenCalled();
    expect(id).toBe('11111111-2222-4333-8444-555555555555');
    expect(localStorage.getItem(DEVICE_ID_KEY)).toBe('11111111-2222-4333-8444-555555555555');
  });

  it('falls back to Math.random UUID v4 generator when crypto.randomUUID is not a function', () => {
    const originalRandomUUID = crypto.randomUUID;
    Object.defineProperty(crypto, 'randomUUID', {
      value: undefined,
      configurable: true,
      writable: true
    });

    try {
      const id = getDeviceId();
      expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(localStorage.getItem(DEVICE_ID_KEY)).toBe(id);
    } finally {
      Object.defineProperty(crypto, 'randomUUID', {
        value: originalRandomUUID,
        configurable: true,
        writable: true
      });
    }
  });
});
