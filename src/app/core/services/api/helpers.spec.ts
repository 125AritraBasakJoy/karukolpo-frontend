import { API_CONFIG } from './api-config';
import {
  buildListQuery,
  buildFullUrl,
  getSavedPageSize,
  savePageSize,
  getSavedPageOffset,
  savePageOffset
} from './helpers';

describe('api helpers', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  it('buildListQuery builds default and custom pagination query strings', () => {
    expect(buildListQuery()).toBe('?skip=0&limit=100');
    expect(buildListQuery(20, 50)).toBe('?skip=20&limit=50');
  });

  it('buildFullUrl joins BASE_URL and endpoint', () => {
    expect(buildFullUrl('products')).toBe(`${API_CONFIG.BASE_URL}/products`);
  });

  describe('pageSize helpers', () => {
    it('returns saved valid page size for specific key or fallback key', () => {
      localStorage.setItem('orders_page_size', '25');
      expect(getSavedPageSize('orders_page_size')).toBe(25);

      localStorage.removeItem('orders_page_size');
      localStorage.setItem('karukolpo_admin_page_size', '50');
      expect(getSavedPageSize('orders_page_size')).toBe(50);
    });

    it('returns defaultSize when saved value is missing, invalid, or storage throws', () => {
      expect(getSavedPageSize('missing_key')).toBe(10);
      expect(getSavedPageSize('missing_key', 20)).toBe(20);

      localStorage.setItem('bad_key', '999');
      expect(getSavedPageSize('bad_key', 20)).toBe(20);

      spyOn(localStorage, 'getItem').and.throwError('Storage denied');
      expect(getSavedPageSize('any_key', 25)).toBe(25);
    });

    it('savePageSize persists both specific and shared keys and ignores storage errors', () => {
      savePageSize('products_page_size', 50);
      expect(localStorage.getItem('products_page_size')).toBe('50');
      expect(localStorage.getItem('karukolpo_admin_page_size')).toBe('50');

      spyOn(localStorage, 'setItem').and.throwError('QuotaExceeded');
      expect(() => savePageSize('products_page_size', 100)).not.toThrow();
    });

    it('returns defaultSize and skips saving when localStorage is unavailable', () => {
      const origDesc = Object.getOwnPropertyDescriptor(window, 'localStorage');
      Object.defineProperty(window, 'localStorage', {
        get: () => undefined,
        configurable: true
      });
      try {
        expect(getSavedPageSize('orders_page_size', 25)).toBe(25);
        expect(() => savePageSize('orders_page_size', 50)).not.toThrow();
      } finally {
        if (origDesc) {
          Object.defineProperty(window, 'localStorage', origDesc);
        } else {
          delete (window as any).localStorage;
        }
      }
    });
  });

  describe('pageOffset helpers', () => {
    it('returns saved non-negative offset or defaultOffset', () => {
      sessionStorage.setItem('orders_offset', '40');
      expect(getSavedPageOffset('orders_offset')).toBe(40);

      sessionStorage.setItem('orders_offset', '-5');
      expect(getSavedPageOffset('orders_offset', 10)).toBe(10);

      sessionStorage.setItem('orders_offset', 'abc');
      expect(getSavedPageOffset('orders_offset')).toBe(0);

      sessionStorage.removeItem('orders_offset');
      expect(getSavedPageOffset('orders_offset', 5)).toBe(5);
    });

    it('savePageOffset persists offset and ignores sessionStorage errors', () => {
      savePageOffset('orders_offset', 30);
      expect(sessionStorage.getItem('orders_offset')).toBe('30');

      spyOn(sessionStorage, 'setItem').and.throwError('Denied');
      expect(() => savePageOffset('orders_offset', 60)).not.toThrow();
    });

    it('handles sessionStorage errors in getSavedPageOffset', () => {
      spyOn(sessionStorage, 'getItem').and.throwError('Denied');
      expect(getSavedPageOffset('orders_offset', 15)).toBe(15);
    });

    it('returns defaultOffset and skips saving when sessionStorage is unavailable', () => {
      const origDesc = Object.getOwnPropertyDescriptor(window, 'sessionStorage');
      Object.defineProperty(window, 'sessionStorage', {
        get: () => undefined,
        configurable: true
      });
      try {
        expect(getSavedPageOffset('orders_offset', 15)).toBe(15);
        expect(() => savePageOffset('orders_offset', 30)).not.toThrow();
      } finally {
        if (origDesc) {
          Object.defineProperty(window, 'sessionStorage', origDesc);
        } else {
          delete (window as any).sessionStorage;
        }
      }
    });
  });
});
