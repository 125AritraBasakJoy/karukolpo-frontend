import { routes } from './app.routes';

describe('app routes', () => {
  it('defines all expected routes and resolves lazy-loaded components and children', async () => {
    expect(routes.length).toBe(11);

    for (const route of routes) {
      if (route.loadComponent) {
        const comp = await route.loadComponent();
        expect(comp).toBeDefined();
      }
      if (route.loadChildren) {
        const children = await route.loadChildren();
        expect(children).toBeDefined();
      }
    }
  });
});
