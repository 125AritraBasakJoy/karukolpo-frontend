import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Route, Router, RouterStateSnapshot, UrlTree } from '@angular/router';
import { ADMIN_ROUTES } from './admin.routes';
import { AuthService } from '../../core/services';

describe('ADMIN_ROUTES', () => {
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(() => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['isAuthenticated']);
    routerSpy = jasmine.createSpyObj('Router', ['parseUrl']);

    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: authServiceSpy },
        { provide: Router, useValue: routerSpy }
      ]
    });
  });

  it('should allow dashboard activation when authenticated', () => {
    authServiceSpy.isAuthenticated.and.returnValue(true);
    const dashboardRoute = ADMIN_ROUTES.find(r => r.path === 'dashboard')!;
    const guard = dashboardRoute.canActivate![0] as any;

    const result = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );

    expect(result).toBeTrue();
  });

  it('should redirect to /admin/login when not authenticated', () => {
    const loginTree = {} as UrlTree;
    authServiceSpy.isAuthenticated.and.returnValue(false);
    routerSpy.parseUrl.and.returnValue(loginTree);

    const dashboardRoute = ADMIN_ROUTES.find(r => r.path === 'dashboard')!;
    const guard = dashboardRoute.canActivate![0] as any;

    const result = TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot)
    );

    expect(routerSpy.parseUrl).toHaveBeenCalledWith('/admin/login');
    expect(result).toBe(loginTree);
  });

  it('should resolve all lazy-loaded components in ADMIN_ROUTES', async () => {
    const collectLoaders = (routes: Route[]): Array<() => Promise<unknown>> => {
      const loaders: Array<() => Promise<unknown>> = [];
      for (const route of routes) {
        if (route.loadComponent) {
          loaders.push(route.loadComponent as () => Promise<unknown>);
        }
        if (route.children) {
          loaders.push(...collectLoaders(route.children));
        }
      }
      return loaders;
    };

    const loaders = collectLoaders(ADMIN_ROUTES);
    expect(loaders.length).toBeGreaterThan(0);

    for (const loader of loaders) {
      const comp = await loader();
      expect(comp).toBeTruthy();
    }
  });
});
