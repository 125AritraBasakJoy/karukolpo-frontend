import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import {
  SlugService,
  slugifyLocal,
  isValidBackendSlug,
  validateSlugLocal
} from './slug.service';
import { ApiService } from '../api/api.service';

describe('Slug helpers & SlugService', () => {
  let service: SlugService;
  let apiSpy: jasmine.SpyObj<ApiService>;

  beforeEach(() => {
    apiSpy = jasmine.createSpyObj('ApiService', ['get']);
    apiSpy.get.and.returnValue(of({ suggestion: 'clay-pot', available: true }));

    TestBed.configureTestingModule({
      providers: [SlugService, { provide: ApiService, useValue: apiSpy }]
    });
    service = TestBed.inject(SlugService);
  });

  it('slugifies ASCII names and returns empty for non-ASCII/empty', () => {
    expect(slugifyLocal('  Clay Pot!  ')).toBe('clay-pot');
    expect(slugifyLocal('  Clay_Pot!  ')).toBe('claypot');
    expect(slugifyLocal('মাটির পাত্র')).toBe('');
    expect(slugifyLocal('')).toBe('');
  });

  it('validates slugs locally for empty, invalid pattern, UUID, reserved, and valid', () => {
    expect(validateSlugLocal('')).toBeNull();
    expect(validateSlugLocal('Bad_Slug')).toContain('lowercase letters');
    expect(validateSlugLocal('123e4567-e89b-12d3-a456-426614174000')).toContain('IDs are not allowed');
    expect(validateSlugLocal('hot-deals')).toContain('reserved');
    expect(validateSlugLocal('clay-pot-1')).toBeNull();

    expect(isValidBackendSlug('')).toBeFalse();
    expect(isValidBackendSlug('hot-deals')).toBeFalse();
    expect(isValidBackendSlug('clay-pot-1')).toBeTrue();
  });

  it('calls admin/slug-suggestion with kind and optional name/slug', () => {
    service.getSuggestion('product').subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith('admin/slug-suggestion?kind=product');

    service.getSuggestion('category', { name: ' Clay ', slug: ' clay-1 ' }).subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith('admin/slug-suggestion?kind=category&name=Clay&slug=clay-1');

    service.getSuggestion('product', { name: 'Pot', excludeId: 'p1' }).subscribe();
    expect(apiSpy.get).toHaveBeenCalledWith('admin/slug-suggestion?kind=product&name=Pot&exclude_id=p1');
  });
});
