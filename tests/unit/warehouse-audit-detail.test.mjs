import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('warehouse audit opens readable event and before-after details', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true}); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/**', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  await page.setContent('<div data-admin-movements data-mode="audit" data-api="/api/movements"><form data-movement-filter><select name="productId"></select><select name="warehouseId"></select><select name="salesPlan"></select></form><div data-movement-status></div><table data-admin-datatable><thead data-movement-head></thead><tbody data-movement-rows></tbody></table><div data-movement-pagination></div></div>');
  await page.evaluate(() => {
    const snapshot = {VoucherNumber: 123, Status: 'F', Lines: [{ProductNameSnapshot: 'کالای آزمون', Quantity: 12, UnitNameSnapshot: 'عدد'}], orderIds: [345]};
    const events = ['Created', 'Updated', 'Deleted'].map(action => ({action, voucherNumber: 123, occurredAtUtc: '2026-12-01T12:00:00Z', warehouse: 'انبار اصلی', actorUserKey: 'مدیر', reason: 'توضیح', beforeJson: action === 'Created' ? null : JSON.stringify(snapshot), afterJson: action === 'Deleted' ? null : JSON.stringify(action === 'Updated' ? {...snapshot, Lines: [{...snapshot.Lines[0], Quantity: 15}]} : snapshot)}));
    window.AdminUI = {destroyDataTable(){}, refreshDataTable(){}, renderNumberedPagination(){}, formatDateTime(value){return value;}, showRecord(title, record, options){window.auditDialog = {title, record, options};}, async getJson(url){if (url.endsWith('/warehouses') || url.endsWith('/movements/plans')) return []; return {items: events, total: events.length, pageSize: 50};}};
  });
  await page.addScriptTag({path:'Admin/wwwroot/js/admin-movements.js'});
  await page.evaluate(() => window.AdminMovements.initialize(document));
  const buttons = page.getByRole('button', {name:'نمایش تغییرات'});
  await buttons.nth(0).click();
  let dialog = await page.evaluate(() => window.auditDialog);
  assert.equal(dialog.title, 'تاریخچهٔ سند ۱۲۳');
  assert.equal(dialog.record['انبار'], 'انبار اصلی');
  assert.ok(dialog.record['جزئیات تغییرات'].some(change => change['فیلد'].includes('نام کالا') && change['بعد'] === 'کالای آزمون'));
  assert.ok(dialog.record['جزئیات تغییرات'].some(change => change['فیلد'].includes('سفارش‌های مرتبط') && change['بعد'] === '۳۴۵'));
  await buttons.nth(1).click();
  dialog = await page.evaluate(() => window.auditDialog);
  assert.deepEqual(dialog.record['جزئیات تغییرات'], [{'فیلد':'اقلام / ردیف ۱ / مقدار', 'قبل':'۱۲', 'بعد':'۱۵'}]);
  await buttons.nth(2).click();
  dialog = await page.evaluate(() => window.auditDialog);
  assert.ok(dialog.record['جزئیات تغییرات'].some(change => change['فیلد'].includes('نام کالا') && change['قبل'] === 'کالای آزمون' && change['بعد'] === '—'));
  assert.equal(dialog.options.layout, 'order');
});

test('warehouse audit uses the shared record modal without rendering snapshot text as HTML', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true}); t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 375, height: 800}});
  await page.route('https://example.test/**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/warehouses') || path.endsWith('/movements/plans')) return route.fulfill({json: []});
    if (path === '/api/movements') return route.fulfill({json: {items: [{action:'Created', voucherNumber:123, occurredAtUtc:'2026-12-01T12:00:00Z', warehouse:'انبار', actorUserKey:'مدیر', afterJson: JSON.stringify({Lines:[{ProductNameSnapshot:'<img src=x onerror=alert(1)>', Quantity:2}]})}], total:1, pageSize:50}});
    return route.fulfill({contentType:'text/html', body:''});
  });
  await page.goto('https://example.test/');
  await page.setContent('<div data-admin-movements data-mode="audit" data-api="/api/movements"><form data-movement-filter><select name="productId"></select><select name="warehouseId"></select><select name="salesPlan"></select></form><div data-movement-status></div><table data-admin-datatable><thead data-movement-head></thead><tbody data-movement-rows></tbody></table><div data-movement-pagination></div></div><div id="admin-record-modal"><h2 id="admin-record-title"></h2><div data-admin-record-body></div></div>');
  await page.evaluate(() => { window.bootstrap = {Modal: {getOrCreateInstance: () => ({show(){document.querySelector('#admin-record-modal').dataset.open = 'true';}})}}; });
  await page.addStyleTag({path:'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path:'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path:'Admin/wwwroot/js/admin-movements.js'});
  await page.evaluate(() => window.AdminMovements.initialize(document));
  await page.getByRole('button', {name:'نمایش تغییرات'}).click();
  assert.equal(await page.locator('#admin-record-modal').getAttribute('data-open'), 'true');
  assert.match(await page.locator('[data-admin-record-body]').innerText(), /مقایسهٔ قبل و بعد/);
  assert.match(await page.locator('[data-admin-record-body]').innerText(), /<img src=x onerror=alert\(1\)>/);
  assert.equal(await page.locator('[data-admin-record-body] img').count(), 0);
});
