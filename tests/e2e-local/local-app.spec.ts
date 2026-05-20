import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createLocalApp } from '../../src/local-app/server';

test('localhost app serves reused dashboard shell', async ({ page }) => {
  const app = createLocalApp();
  await page.route('http://localhost/', async (route) => {
    const response = await app.routeLocalRequest('GET', '/');
    await route.fulfill({
      status: response.statusCode,
      contentType: response.contentType,
      body: response.body,
    });
  });
  await page.route('http://localhost/dist/webview/*', async (route) => {
    const url = new URL(route.request().url());
    const filename = url.pathname.split('/').at(-1);
    if (!filename) {
      await route.fulfill({ status: 404 });
      return;
    }
    const body = await readFile(join(process.cwd(), 'dist', 'webview', filename));
    await route.fulfill({
      status: 200,
      contentType: filename.endsWith('.css') ? 'text/css' : 'application/javascript',
      body,
    });
  });
  await page.route('http://localhost/api/rpc', async (route) => {
    const postData = route.request().postData() ?? '';
    const response = await app.routeLocalRequest('POST', '/api/rpc', postData);
    await route.fulfill({
      status: response.statusCode,
      contentType: response.contentType,
      body: response.body,
    });
  });

  await page.goto('http://localhost/');

  await expect(page.locator('#sidebar')).toBeVisible();
  await expect(page.locator('[data-page="dashboard"]')).toBeVisible();
  await page.waitForFunction(() => {
    const content = document.getElementById('content');
    return content && content.textContent && content.textContent.length > 20;
  });
  await expect(page.locator('#content')).toContainText('Requests');
});
