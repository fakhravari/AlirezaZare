import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('dispatch success displays the voucher number until confirmed', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true}); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/**', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  await page.setContent('<div data-paid-orders-dispatch data-can-dispatch="true"><form data-dispatch-form><input name="__RequestVerificationToken" value="token"><button type="submit" data-dispatch-submit>صدور</button><button type="button" data-dispatch-clear>پاک‌کردن</button><button type="button" data-dispatch-refresh>بازخوانی</button><span data-dispatch-count></span><div data-dispatch-status></div><table data-admin-datatable><thead><tr><th><input type="checkbox" data-dispatch-all></th></tr></thead><tbody data-dispatch-rows></tbody></table><div data-dispatch-pagination></div></form></div>');
  await page.evaluate(() => {
    window.AdminUI = {getDataTable(){return null;}, destroyDataTable(){}, refreshDataTable(){}, renderNumberedPagination(){}, formatDateTime(value){return value;}, async getJson(url, options){return options?.method === 'POST' ? {voucherNumber: 12345} : {items: [{id: 1, orderNumber: '1', customerName: 'مشتری', itemCount: 1, totalAmount: 100, paidAtUtc: '2026-12-01T12:00:00Z'}], total: 1, page: 1};}};
    window.swal = options => { window.dialog = options; return new Promise(resolve => { window.confirmDialog = resolve; }); };
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-paid-orders-dispatch.js'});
  await page.evaluate(() => window.AdminPaidOrdersDispatch.initialize(document));
  await page.getByRole('checkbox', {name: 'انتخاب سفارش 1'}).check();
  await page.getByRole('button', {name: 'صدور'}).click();
  await page.waitForFunction(() => window.dialog);
  const dialog = await page.evaluate(() => window.dialog);
  assert.match(dialog.text, /۱۲٬۳۴۵/);
  assert.equal(dialog.button.text, 'تأیید');
  assert.equal(dialog.closeOnClickOutside, false);
  assert.equal(dialog.closeOnEsc, false);
  assert.equal(await page.getByRole('button', {name: 'صدور'}).isDisabled(), true);
  await page.evaluate(() => window.confirmDialog(true));
});
