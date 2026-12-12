import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

for (const [feature, expected, direction] of [['dispatches', 'حواله دستی', 'OUT'], ['receipts', 'رسید دستی', 'IN']]) test(`${feature} selects manual types and lists documents by direction`, {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-vouchers data-api="/vouchers" data-voucher-feature="${feature}" data-can-create="true" data-can-edit="true" data-can-delete="false">
    <button data-voucher-create>ثبت سند</button><div data-voucher-status></div><form data-voucher-filter><select name="status"><option value="">همهٔ وضعیت‌ها</option></select><select name="warehouseId" data-voucher-warehouses></select></form><button data-voucher-reset></button><table data-admin-datatable><tbody data-voucher-rows></tbody></table><div data-voucher-pagination></div></div>
    <div id="admin-voucher-modal"><h2 id="admin-voucher-title"></h2><form data-voucher-form><input name="id"><select name="warehouseId" data-voucher-warehouse></select><select name="voucherTypeId" data-voucher-types></select><span data-voucher-types-help></span><select name="salesPlanId" data-voucher-plans></select><select name="partyId" data-voucher-parties></select><label for="voucher-date">تاریخ سند</label><input id="voucher-date" name="voucherDate" type="date"><select name="status"><option value="D">موقت</option><option value="F">قطعی</option></select><input name="reason"><label data-reference-label></label><input name="externalReference" data-voucher-reference><table><tbody data-voucher-lines></tbody></table><button type="button" data-voucher-line-add>افزودن قلم</button><button type="submit">ذخیره</button></form></div>`);
  await page.addScriptTag({path: 'Admin/wwwroot/lib/bootstrap/bootstrap.bundle.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/lib/persian-datetimepicker/mds.bs.datetimepicker.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-persian-datetime.js'});
  await page.evaluate(() => {
    window.saved = []; window.listRequests = [];
    window.bootstrap.Modal.getOrCreateInstance = () => ({show() {}, hide() {}});
    const detail = {id: 12, warehouseId: 2, voucherTypeId: 3, partyId: 4, salesPlanId: 5, voucherDate: '2026-11-04', status: 'F', reason: 'رسید', externalReference: null, lines: [{inventoryItemId: 6, unitId: 7, salesPlanId: 5, quantity: 2}]};
    const item = {id: 12, voucherNumber: 101, voucherDate: detail.voucherDate, voucherType: 'رسید', warehouse: 'انبار', salesPlan: 'طرح', party: 'مرجع', status: 'F', affectsStock: true};
    window.AdminUI = {destroyDataTable() {}, refreshDataTable() {}, renderNumberedPagination() {}, notify(message) { if (message.includes('ناموفق')) throw Error(message); }, formatDateTime(value) {return value;}, async getJson(url, options) {
      if (options.method === 'PUT') { window.saved.push(JSON.parse(options.body)); return {message: 'ok'}; }
      if (url.endsWith('/lookups')) return {directions: [{code: 'OUT', stockMultiplier: -1}, {code: 'IN', stockMultiplier: 1}], statuses: [{code: "D", nameFa: "موقت"}, {code: "F", nameFa: "قطعی"}], warehouses: [{id: 2, name: 'انبار', companyName: 'شرکت', code: 'A'}], types: [{id: 3, name: 'حواله دستی', direction: 'OUT', stockMultiplier: -1, isSystemSalesDispatch: false}, {id: 8, name: 'رسید دستی', direction: 'IN', stockMultiplier: 1, isSystemSalesDispatch: false}, {id: 9, name: 'حواله فروش', direction: 'OUT', stockMultiplier: -1, isSystemSalesDispatch: true}], parties: [{id: 4, name: 'مرجع', partyType: 'Other'}], plans: [{id: 5, displayName: 'طرح'}], ownerLinks: [{idWarehouse: 2, idSalesPlan: 5}], inventoryItems: [{id: 6, productName: 'کالا', units: [{id: 7, name: 'عدد', conversionFactor: 1}]}]};
      if (url.endsWith('/12')) return detail;
      window.listRequests.push(url); return {items: [item], total: 1, pageSize: 50};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-vouchers.js'});
  await page.evaluate(() => window.AdminVouchers.initialize(document));
  assert.deepEqual(await page.locator('[data-voucher-types] option').allTextContents(), ['انتخاب نوع سند', expected]);
  await page.waitForFunction(() => window.listRequests.length > 0);
  assert.equal(new URL(await page.evaluate(() => window.listRequests[0]), 'http://localhost').searchParams.get('direction'), direction);
});

test('voucher data enforces receipt and dispatch permissions for reads and mutations', () => {
  const data = readFileSync('Data/Infrastructure/Warehouse/WarehouseVouchersAdminData.cs', 'utf8');
  assert.match(data, /directionMultiplier\.HasValue && !CanAccessDirection\(directionMultiplier\.Value\)/);
  assert.match(data, /CanAccessVoucherTypeAsync\(document\.IdVoucherType/);
  assert.match(data, /CanAccessDirection\(selectedType\.StockMultiplier\)/);
  assert.match(data, /1 => "receipts", -1 => "dispatches"/);
});

test('manual voucher mutations return a conflict for SQL deadlocks', () => {
  const data = readFileSync('Data/Infrastructure/Warehouse/WarehouseVouchersAdminData.cs', 'utf8');
  for (const operation of ['CreateCore', 'UpdateCore', 'DeleteCore']) assert.match(data, new RegExp(`ExecuteWithDeadlockHandlingAsync\\(\\(\\) => ${operation}\\(`));
  assert.match(data, /catch \(Exception exception\) when \(IsDeadlock\(exception\)\)/);
  assert.match(data, /SqlException \{ Number: 1205 \}/);
  assert.match(data, /return Conflict\(new \{ detail = .*دوباره تلاش کنید/);
  assert.ok(data.indexOf('stockLedger.LockBalancesAsync(input.WarehouseId') < data.indexOf('var document = new Voucher'));
});

test('warehouse action pages and return classification are removed', () => {
  const catalog = readFileSync('Admin/Areas/Warehouse/Features/WarehouseAdminFeatureCatalog.cs', 'utf8');
  const sidebar = readFileSync('Admin/Views/Shared/_AdminSidebar.cshtml', 'utf8');
  const definitions = readFileSync('Admin/wwwroot/js/admin-definitions.js', 'utf8');
  const vouchers = readFileSync('Data/Infrastructure/Warehouse/WarehouseVouchersAdminData.cs', 'utf8');
  for (const feature of ['transfers', 'returns', 'stocktake', 'adjustments']) {
    assert.doesNotMatch(catalog, new RegExp(`\\["${feature}"\\]`));
    assert.doesNotMatch(sidebar, new RegExp(`asp-route-feature="${feature}"`));
  }
  assert.doesNotMatch(definitions, /isReturn|سند مرجوعی است/);
  assert.doesNotMatch(vouchers, /IsReturn|سند مرجوعی/);
});

test('manual documents reject the sales dispatch type without changing the order dispatch path', () => {
  const api = readFileSync('Data/Infrastructure/Warehouse/WarehouseVouchersAdminData.cs', 'utf8');
  const dispatch = readFileSync('Data/Infrastructure/Warehouse/StorePaidOrderDispatchData.cs', 'utf8');
  assert.ok(api.includes('x.IsActive && !x.IsSystemSalesDispatch'));
  assert.ok(api.includes('if (selectedType.IsSystemSalesDispatch)'));
  assert.ok(dispatch.includes('x.IsSystemSalesDispatch && x.IsActive'));
});
