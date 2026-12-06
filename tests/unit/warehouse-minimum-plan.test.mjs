import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('stock minimum editor submits the selected nonregular plan', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  await page.setContent('<main><section data-admin-page="stock" data-admin-api="/stock" data-can-minimum="true"><form data-admin-filter></form><div data-admin-status></div><table data-admin-datatable><tbody data-admin-results></tbody></table></section><div id="admin-minimum-modal"><form data-minimum-form><input name="warehouseId"><input name="inventoryItemId"><input name="salesPlanId"><input name="minimumQuantity"><p data-minimum-product></p><button type="submit">ذخیره</button></form></div></main>');
  await page.evaluate(() => {
    window.saved = [];
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}}), getInstance: () => ({hide() {}})}};
    window.AdminUI = {formatNumber: String, destroyDataTable() {}, refreshDataTable() {}, withIcon() {}, notify() {}, async getJson(url, options) {
      if (options?.method === 'PUT') { window.saved.push(JSON.parse(options.body)); return {message: 'ok'}; }
      return {items: [{idWarehouse: 2, idInventoryItem: 6, idSalesPlanReference: 9, companyName: 'شرکت', warehouseName: 'مرکزی', warehouseCode: 'A', productName: 'کالا', storeProductKey: 'SKU', salesPlanName: 'ویژه', unitName: 'عدد', quantity: 3, minimumQuantity: 4, maxPurchaseQuantity: 0, isLowStock: true, isRegularSalesPlan: false}], hasNext: false};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => window.AdminPages.initialize());
  await page.getByRole('button', {name: 'تنظیم حداقل'}).click();
  assert.match(await page.locator('[data-minimum-product]').textContent(), /ویژه/);
  assert.equal(await page.locator('[name="minimumQuantity"]').inputValue(), '4');
  await page.locator('[name="minimumQuantity"]').fill('5');
  await page.getByRole('button', {name: 'ذخیره'}).click();
  await page.waitForFunction(() => window.saved.length === 1);
  assert.deepEqual(await page.evaluate(() => window.saved[0]), {warehouseId: 2, inventoryItemId: 6, salesPlanId: 9, minimumQuantity: 5});
});
