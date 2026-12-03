import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('purchase limits page loads, validates and saves product limits', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div data-admin-page="purchase-limits"><input name="__RequestVerificationToken" value="token"><form data-admin-filter><input name="q"></form><div data-admin-status></div><table><tbody data-purchase-limits-rows></tbody></table><div data-admin-pagination></div></div>');
  await page.evaluate(() => {
    window.saved = [];
    window.AdminUI = {renderNumberedPagination() {}, notify() {}, async getJson(url, options) {
      if (options?.method === 'PUT') { window.saved.push({url, body: JSON.parse(options.body), token: options.headers.RequestVerificationToken}); return {message: 'ok'}; }
      return {items: [{id: 3, productKey: 'P3', nameFa: 'کالا', variantName: 'آبی', minimumRemainingQuantity: 0, maxPurchaseQuantity: 0}], total: 1};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => window.AdminPages.initialize(document));
  await page.getByRole('button', {name: 'ذخیره'}).waitFor();
  await page.locator('[name=minimumRemainingQuantity]').fill('5');
  await page.locator('[name=maxPurchaseQuantity]').fill('3');
  await page.getByRole('button', {name: 'ذخیره'}).click();
  await page.waitForFunction(() => window.saved.length === 1);
  assert.deepEqual(await page.evaluate(() => window.saved[0]), {url: '/api/admin/store/catalog/purchase-limits/3', body: {minimumRemainingQuantity: 5, maxPurchaseQuantity: 3}, token: 'token'});
});
