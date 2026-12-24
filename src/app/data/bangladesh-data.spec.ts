import { districts } from './bangladesh-data';

describe('bangladesh-data', () => {
  it('exports non-empty list of Bangladesh districts with subDistricts', () => {
    expect(Array.isArray(districts)).toBeTrue();
    expect(districts.length).toBeGreaterThan(0);

    const dhaka = districts.find(d => d.name === 'Dhaka');
    expect(dhaka).toBeDefined();
    expect(dhaka!.subDistricts.length).toBeGreaterThan(0);

    for (const d of districts) {
      expect(typeof d.name).toBe('string');
      expect(d.name.length).toBeGreaterThan(0);
      expect(Array.isArray(d.subDistricts)).toBeTrue();
      expect(d.subDistricts.length).toBeGreaterThan(0);
    }
  });
});
