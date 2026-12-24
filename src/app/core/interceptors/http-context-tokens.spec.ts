import { HttpContext } from '@angular/common/http';
import { SKIP_AUTH_BEARER, SKIP_GLOBAL_LOADER } from './http-context-tokens';

describe('http-context-tokens', () => {
  it('defaults SKIP_GLOBAL_LOADER and SKIP_AUTH_BEARER to false', () => {
    const ctx = new HttpContext();
    expect(ctx.get(SKIP_GLOBAL_LOADER)).toBeFalse();
    expect(ctx.get(SKIP_AUTH_BEARER)).toBeFalse();
  });

  it('allows overriding tokens in HttpContext', () => {
    const ctx = new HttpContext()
      .set(SKIP_GLOBAL_LOADER, true)
      .set(SKIP_AUTH_BEARER, true);
    expect(ctx.get(SKIP_GLOBAL_LOADER)).toBeTrue();
    expect(ctx.get(SKIP_AUTH_BEARER)).toBeTrue();
  });
});
