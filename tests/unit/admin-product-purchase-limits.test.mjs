import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('purchase limits page loads, validates and saves product limits', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div data-admin-page="purchase-limits"><input name="__RequestVerificationToken" value="token"><form data-admin-filter><select name="productId" multiple><option value="11">اول</option><option value="22">دوم</option></select><select name="salesPlanId" data-purchase-limits-plans><option value="">همهٔ طرح‌ها</option></select><button type="submit">اعمال فیلتر</button></form><div data-admin-status></div><table><tbody data-purchase-limits-rows></tbody></table><div data-admin-pagination></div></div>');
  await page.evaluate(() => {
    window.saved = []; window.requests = [];
    window.AdminUI = {renderNumberedPagination() {}, notify() {}, async getJson(url, options) {
      if (options?.method === 'PUT') { window.saved.push({url, body: JSON.parse(options.body), token: options.headers.RequestVerificationToken}); return {message: 'ok'}; }
      if (url === '/api/admin/store/catalog/purchase-limits/plans') return [{id: 7, name: 'طرح آزمایشی'}];
      window.requests.push(url);
      return {items: [{id: 3, productId: 11, productKey: 'P3', nameFa: 'کالا', variantName: 'آبی', plans: ['عادی', 'ویژه'], minimumRemainingQuantity: 0, maxPurchaseQuantity: 0}, {id: 4, productId: 11, productKey: 'P3', nameFa: 'کالا', variantName: 'قرمز', plans: ['عادی'], minimumRemainingQuantity: 0, maxPurchaseQuantity: 0}, {id: 5, productId: 22, productKey: 'P5', nameFa: 'کالای دوم', variantName: null, plans: [], minimumRemainingQuantity: 0, maxPurchaseQuantity: 0}], total: 2};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => window.AdminPages.initialize(document));
  await page.locator('[data-purchase-limits-save="3"]').waitFor({state: 'attached'});
  const group = page.getByRole('button', {name: /کالا \(کد: P3\)/});
  assert.equal(await group.getAttribute('aria-expanded'), 'false');
  await group.click();
  await page.getByRole('button', {name: /کالای دوم \(کد: P5\)/}).click();
  assert.match(await page.locator('[data-purchase-limits-save="3"]').locator('..').locator('..').innerText(), /عادی، ویژه/);
  await group.click();
  assert.equal(await page.locator('[data-purchase-limits-save="3"]').isVisible(), false);
  assert.equal(await page.locator('[data-purchase-limits-save="4"]').isVisible(), false);
  assert.equal(await page.locator('[data-purchase-limits-save="5"]').isVisible(), true);
  await group.click();
  await page.locator('[name=salesPlanId] option[value="7"]').waitFor({state: 'attached'});
  await page.locator('[name=productId]').selectOption(['11', '22']);
  await page.locator('[name=salesPlanId]').selectOption('7');
  await page.getByRole('button', {name: 'اعمال فیلتر'}).click();
  await page.waitForFunction(() => window.requests.length >= 2);
  const filter = new URL(await page.evaluate(() => window.requests.at(-1)), 'http://localhost').searchParams;
  assert.deepEqual(filter.getAll('productId'), ['11', '22']);
  assert.equal(filter.get('salesPlanId'), '7');
  const row = page.locator('[data-purchase-limits-save="3"]').locator('..').locator('..');
  await row.locator('[name=minimumRemainingQuantity]').fill('5');
  await row.locator('[name=maxPurchaseQuantity]').fill('3');
  await page.locator('[data-purchase-limits-save="3"]').click();
  await page.waitForFunction(() => window.saved.length === 1);
  assert.deepEqual(await page.evaluate(() => window.saved[0]), {url: '/api/admin/store/catalog/purchase-limits/3', body: {minimumRemainingQuantity: 5, maxPurchaseQuantity: 3}, token: 'token'});
});
