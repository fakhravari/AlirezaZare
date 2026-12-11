import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('manual payment displays the order amount and submits its numeric value', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  const view = readFileSync('Admin/Areas/Store/Views/Features/Orders.cshtml', 'utf8');
  const form = view.match(/<form data-manual-payment-form[\s\S]*?<\/form>/)[0];
  await page.setContent(`<div data-admin-page="orders" data-admin-api="/api/admin/store/orders"><input name="__RequestVerificationToken" value="token"><form data-admin-filter><select name="status"><option value="">همه</option></select></form><div data-admin-status></div><div data-admin-count></div><table data-admin-datatable><tbody data-admin-results></tbody></table><div data-admin-empty></div><div data-admin-pagination></div></div><div id="manual-payment-modal">${form}</div>`);
  await page.evaluate(() => {
    window.requests = []; window.confirmPayment = false;
    window.swal = () => new Promise(resolve => setTimeout(() => resolve(window.confirmPayment), 10));
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}}), getInstance: () => ({hide() {}})}};
    window.fetch = async (url, options = {}) => {
      const path = String(url);
      if (options.method === 'POST') { window.requests.push({path, body: JSON.parse(options.body)}); return new Response(JSON.stringify({message: 'ok'}), {status: 200, headers: {'Content-Type': 'application/json'}}); }
      const data = path.endsWith('/statuses') ? [] : path.endsWith('/payment-banks') ? [{id: 1, nameFa: 'بانک'}] : {items: [{id: 10, orderNumber: '10', status: 'pending-payment', statusName: 'در انتظار', customerName: 'کاربر', itemCount: 1, totalAmount: 12345678, createdAtUtc: '2026-12-09T00:00:00Z'}], total: 1, page: 1, pageSize: 50};
      return new Response(JSON.stringify(data), {status: 200, headers: {'Content-Type': 'application/json'}});
    };
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => AdminPages.initialize(document));
  await page.locator('[data-manual-payment]').click();
  await page.waitForFunction(() => !document.querySelector('[data-manual-payment-form] button[type="submit"]').disabled);
  assert.equal(await page.locator('#manual-payment-amount').isDisabled(), true);
  assert.equal(await page.locator('#manual-payment-amount').inputValue(), new Intl.NumberFormat('fa-IR').format(12345678));
  await page.selectOption('#manual-payment-bank', '1');
  await page.fill('#manual-payment-reference', 'REF-123');
  await page.fill('#manual-payment-transaction', 'TX-456');
  await page.fill('#manual-payment-date', '2026-12-11T12:00');
  assert.deepEqual(await page.evaluate(() => [...document.querySelector('[data-manual-payment-form]').elements].filter(element => !element.checkValidity()).map(element => [element.name, element.validationMessage])), []);
  await page.locator('[data-manual-payment-form] button[type="submit"]').click();
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.requests.length), 0);
  await page.evaluate(() => { window.confirmPayment = true; });
  await page.locator('[data-manual-payment-form] button[type="submit"]').click();
  await page.waitForFunction(() => window.requests.length === 1);
  const request = await page.evaluate(() => window.requests[0]);
  assert.equal(request.path, '/api/admin/store/orders/10/manual-payment');
  assert.equal(request.body.amount, 12345678);
});

test('payment rejection requires confirmation and updates the order list', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  await page.setContent('<div data-admin-page="orders" data-admin-api="/api/admin/store/orders"><input name="__RequestVerificationToken" value="token"><form data-admin-filter><select name="status"><option value="payment-confirmed" selected>پرداخت‌شده</option></select></form><div data-admin-status></div><div data-admin-count></div><table data-admin-datatable><tbody data-admin-results></tbody></table><div data-admin-empty></div><div data-admin-pagination></div></div>');
  await page.evaluate(() => {
    window.confirmPayment = false;
    window.requests = [];
    window.swal = async () => window.confirmPayment;
    window.fetch = async (url, options = {}) => {
      const path = String(url);
      if (options.method === 'POST') { window.requests.push({path, token: options.headers.RequestVerificationToken}); return new Response(JSON.stringify({message: 'ok'}), {status: 200, headers: {'Content-Type': 'application/json'}}); }
      const data = path.endsWith('/statuses') ? [{code: 'payment-confirmed', nameFa: 'پرداخت‌شده'}] : {items: [{id: 10, orderNumber: '10', status: 'payment-confirmed', statusName: 'پرداخت‌شده', customerName: 'کاربر', itemCount: 1, totalAmount: 100, createdAtUtc: '2026-12-09T00:00:00Z'}], total: 1, page: 1, pageSize: 50};
      return new Response(JSON.stringify(data), {status: 200, headers: {'Content-Type': 'application/json'}});
    };
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => AdminPages.initialize(document));
  const reject = page.locator('[data-reject-payment]');
  await reject.waitFor();
  await reject.click();
  await page.waitForTimeout(100);
  assert.equal(await page.evaluate(() => window.requests.length), 0);
  await page.evaluate(() => { window.confirmPayment = true; });
  await reject.click();
  await page.waitForFunction(() => window.requests.length === 1);
  assert.deepEqual(await page.evaluate(() => window.requests), [{path: '/api/admin/store/orders/10/reject-payment', token: 'token'}]);
});

test('order details show the recorded payment receipt separately from the order state', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 375, height: 812}});
  await page.route('https://example.test/', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  await page.setContent('<div dir="rtl" data-admin-page="orders" data-admin-api="/api/admin/store/orders"><form data-admin-filter><select name="status"><option value="" selected>همه</option></select></form><div data-admin-status></div><div data-admin-count></div><table data-admin-datatable><tbody data-admin-results></tbody></table><div data-admin-empty></div><div data-admin-pagination></div></div><div class="modal" id="admin-record-modal"><div class="modal-dialog"><div class="modal-content"><h2 id="admin-record-title"></h2><div class="modal-body" data-admin-record-body></div></div></div></div>');
  await page.evaluate(() => {
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}})}};
    window.fetch = async url => {
      const path = String(url);
      const detail = {id: 10, idStatus: 5, statusName: 'در انتظار پرداخت', orderNumber: '10', customerName: 'کاربر', itemCount: 1, totalAmount: 100, subtotalAmount: 100, couponDiscountAmount: 0, calculatedItemSubtotal: 100, paymentStatusId: 4, payment: {bankName: 'بانک نمونه', amount: 90, idRef: 'REF-123', idTransaction: 'TX-456', paidAtUtc: '2026-12-09T10:00:00Z', createdAtUtc: '2026-12-09T09:00:00Z'}, addressJson: '{}', componentsJson: '[]', itemsJson: '[]'};
      const data = path.endsWith('/statuses') ? [] : path.endsWith('/10') ? detail : {items: [{...detail, status: 'pending-payment', createdAtUtc: '2026-12-09T00:00:00Z'}], total: 1, page: 1, pageSize: 50};
      return new Response(JSON.stringify(data), {status: 200, headers: {'Content-Type': 'application/json'}});
    };
  });
  await page.addStyleTag({content: 'body { margin: 0; } .modal { position: fixed; inset: 0; pointer-events: none; }'});
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => AdminPages.initialize(document));
  await page.locator('[data-admin-record]').click();
  const receipt = page.locator('.admin-record-section').filter({has: page.getByRole('heading', {name: 'رسید پرداخت ثبت‌شده'})});
  await receipt.waitFor();
  const receiptText = await receipt.innerText();
  for (const value of ['بانک نمونه', '۹۰', 'REF-123', 'TX-456', 'زمان واریز', 'زمان ثبت پرداخت']) assert.ok(receiptText.includes(value), value);
  assert.match(await page.locator('[data-admin-record-body]').innerText(), /رسید پرداخت ثبت شده است؛ سفارش همچنان در انتظار پرداخت و بررسی است/);
  for (const width of [375, 1440]) {
    await page.setViewportSize({width, height: 900});
    assert.ok((await page.locator('.modal-dialog').boundingBox()).width <= width);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  }
});
