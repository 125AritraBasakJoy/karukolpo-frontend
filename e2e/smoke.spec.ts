import { test, expect } from '@playwright/test';

test.describe('Karukolpo Storefront & Admin Smoke Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.route('https://api.karukolpocrafts.com/**', async (route) => {
      const url = route.request().url();
      if (url.includes('/admin/login') && route.request().method() === 'POST') {
        return route.fulfill({ status: 401, contentType: 'application/json', body: JSON.stringify({ detail: 'Invalid credentials' }) });
      }
      if (url.includes('/products')) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ items: [], total: 0 }) });
      }
      if (url.includes('/maintenance/status')) {
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled: false, message: '' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
  });

  test('home page renders hero and navigation', async ({ page }) => {
    await page.goto('/');
    await expect(page).toHaveTitle(/Karukolpo/i);
    await expect(page.getByText(/Made by Hand/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /Explore Collection/i })).toBeVisible();
  });

  test('navigates to all-products catalog page', async ({ page }) => {
    await page.goto('/all-products');
    await expect(page).toHaveURL(/\/all-products/);
    await expect(page.locator('app-header')).toBeVisible();
    await expect(page.locator('app-footer')).toBeVisible();
  });

  test('navigates to cart page and shows empty/checkout state', async ({ page }) => {
    await page.goto('/cart');
    await expect(page).toHaveURL(/\/cart/);
    await expect(page.locator('app-cart')).toBeVisible();
  });

  test('admin login form validates and handles invalid credentials', async ({ page }) => {
    await page.goto('/admin/login');
    await expect(page.getByText('Admin Login')).toBeVisible();
    await page.locator('input[type="email"], input#email').first().fill('admin@example.com');
    await page.locator('input[type="password"]').first().fill('wrongpass');
    await page.getByRole('button', { name: /Sign In to Dashboard/i }).click();
    await expect(page.getByText(/Invalid credentials/i)).toBeVisible();
  });

  test('unknown route renders 404 not-found page', async ({ page }) => {
    await page.goto('/this-route-does-not-exist');
    await expect(page.locator('app-not-found')).toBeVisible();
  });
});
