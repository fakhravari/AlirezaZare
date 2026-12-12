import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('warehouse document deletion is available only for drafts', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-vouchers data-api="/vouchers" data-voucher-feature="receipts" data-can-create="true" data-can-edit="true" data-can-delete="true"><button data-voucher-create>ثبت</button><div data-voucher-status></div><form data-voucher-filter><select name="status"><option value="">همهٔ وضعیت‌ها</option></select><select name="warehouseId" data-voucher-warehouses></select></form><button data-voucher-reset></button><table data-admin-datatable><tbody data-voucher-rows></tbody></table><div data-voucher-pagination></div></div><div id="admin-voucher-modal"><form data-voucher-form><select name="status"></select><select name="warehouseId" data-voucher-warehouse></select><select data-voucher-types></select><span data-voucher-types-help></span><select data-voucher-plans></select><select data-voucher-parties></select><label data-reference-label></label><input data-voucher-reference><button data-voucher-line-add type="button"></button></form></div>`);
  await page.evaluate(() => {
    window.deleted = [];
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show(){}, hide(){}})}};
    const items = [
      {id: 1, voucherNumber: 101, voucherDate: '2026-11-01', createdAtUtc: '2026-11-02T10:30:00', voucherType: 'رسید', warehouse: 'انبار', salesPlan: 'طرح', party: 'مرجع', status: 'F', affectsStock: true},
      {id: 2, voucherNumber: 102, voucherDate: '2026-11-02', voucherType: 'رسید', warehouse: 'انبار', salesPlan: 'طرح', party: 'مرجع', status: 'D', affectsStock: true},
      {id: 3, voucherNumber: 103, voucherDate: '2026-11-02', voucherType: 'حواله فروش', warehouse: 'انبار', salesPlan: 'طرح', party: 'مرجع', status: 'F', affectsStock: true, isSystemSalesDispatch: true, canCancelSalesDispatch: true},
      {id: 4, voucherNumber: 104, voucherDate: '2026-11-02', voucherType: 'حواله فروش', warehouse: 'انبار', salesPlan: 'طرح', party: 'مرجع', status: 'F', affectsStock: true, isSystemSalesDispatch: true, canCancelSalesDispatch: false},
      {id: 5, voucherNumber: 105, voucherDate: '2026-11-02', voucherType: 'حواله فروش بدون سفارش', warehouse: 'انبار', salesPlan: 'طرح', party: 'مرجع', status: 'F', affectsStock: true, isSystemSalesDispatch: true, canCancelSalesDispatch: true}
    ];
    window.AdminUI = {destroyDataTable() {}, refreshDataTable() {}, renderNumberedPagination() {}, notify() {}, formatDateTime(value) {return value;}, async getJson(url, options) {
      if (options.method === 'DELETE') { window.deleted.push(url); return {deleted: true}; }
      if (url.endsWith('/lookups')) return {directions: [{code: 'R', stockMultiplier: 1}, {code: 'I', stockMultiplier: -1}], statuses: [{code: "D", nameFa: "موقت"}, {code: "F", nameFa: "قطعی"}], warehouses: [], types: [], parties: [], plans: [], ownerLinks: [], inventoryItems: []};
      return {items: items.filter(item => !window.deleted.includes(`/vouchers/${item.id}`)), total: 2, pageSize: 50};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-vouchers.js'});
  await page.evaluate(() => window.AdminVouchers.initialize(document));
  const rows = page.locator('[data-voucher-rows] tr');
  await rows.nth(1).waitFor();
  assert.match(await rows.nth(0).locator('td').nth(3).innerText(), /2026-11-01.*ساعت ثبت: ۱۴:۰۰/s);
  for (const index of [4, 8, 9]) assert.equal(await rows.nth(0).locator('td').nth(index).evaluate(cell => cell.classList.contains('text-center')), true);
  assert.equal(await rows.nth(0).getByRole('button', {name: 'حذف'}).isDisabled(), true);
  assert.doesNotMatch(await rows.nth(0).innerText(), /ابتدا سند را موقت کنید/);
  assert.equal(await rows.nth(1).getByRole('button', {name: 'حذف'}).isEnabled(), true);
  assert.equal(await rows.nth(2).getByRole('button', {name: 'ویرایش'}).count(), 0);
  assert.equal(await rows.nth(2).getByRole('button', {name: 'حذف'}).isEnabled(), true);
  assert.match(await rows.nth(2).getByRole('button', {name: 'حذف'}).getAttribute('data-admin-confirm'), /پرداخت سفارش‌ها تأییدشده می‌ماند/);
  assert.equal(await rows.nth(3).getByRole('button', {name: 'حذف'}).isDisabled(), true);
  assert.equal(await rows.nth(4).getByRole('button', {name: 'حذف'}).isEnabled(), true);
  await rows.nth(1).getByRole('button', {name: 'حذف'}).click();
  await page.waitForFunction(() => window.deleted.length === 1);
  assert.deepEqual(await page.evaluate(() => window.deleted), ['/vouchers/2']);
});

test('sales dispatch cancellation guards every linked order and reverses stock atomically', () => {
  const source = readFileSync('Data/Infrastructure/Warehouse/WarehouseVouchersAdminData.cs', 'utf8');
  const deletion = source.slice(source.indexOf('private async Task<AdminOperationResult> DeleteCore'), source.indexOf('private static async Task<AdminOperationResult> ExecuteWithDeadlockHandlingAsync'));
  assert.match(deletion, /IsolationLevel\.Serializable/);
  assert.match(deletion, /UPDLOCK, HOLDLOCK/);
  assert.match(source, /order\.StatusReference\.NameEn == StoreOrderStatusNames\.WarehouseConfirmed/);
  assert.match(deletion, /orders\.Any\(order => order\.IdStatus != confirmedStatusId\)/);
  assert.match(deletion, /status\.NameEn == StoreOrderStatusNames\.PaymentConfirmed/);
  assert.doesNotMatch(deletion, /orders\.Count == 0/);
  assert.match(deletion, /payment\.StatusReference\.NameEn == StoreOrderStatusNames\.PaymentConfirmed && payment\.PaidAtUtc != null/);
  assert.match(deletion, /payment\.Amount == order\.TotalAmount/);
  assert.match(deletion, /CaptureAsync\(db, id, cancellationToken, salesDispatch \? orders\.Select/);
  assert.match(deletion, /ReverseMovementsAndClearLinesAsync[\s\S]*order\.IdVoucher = null; order\.IdStatus = paidOrderStatusId!\.Value;[\s\S]*db\.Vouchers\.Remove\(document\)[\s\S]*CommitAsync/);
  assert.doesNotMatch(deletion, /payment\.IdStatus\s*=(?!=)/);
});
