import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('payment institutions can be created and edited with a stable identifier', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  await page.setContent('<div data-admin-page="catalog" data-admin-section="payment-institutions" data-admin-api="/api/admin/store/payment-institutions" data-can-upload-image="true"><button data-payment-institution-create>افزودن</button><form data-admin-filter></form><div data-admin-status></div><div data-admin-count></div><table data-admin-datatable><tbody data-admin-results></tbody></table><div data-admin-empty></div><div data-admin-pagination></div></div><div id="payment-institution-editor-modal"><h2 id="payment-institution-editor-title"></h2><form data-payment-institution-editor><input name="__RequestVerificationToken" value="token"><input name="id"><input name="code" required><input name="nameFa" required><div data-institution-logo-current><img data-institution-logo-preview></div><input name="logoFile" type="file"><input name="isActive" type="checkbox"><button type="submit">ذخیره</button></form></div>');
  await page.evaluate(() => {
    window.saved = []; window.institutions = [{id: 7, code: 'existing-bank', nameFa: 'بانک', isActive: true, logoPath: 'content/payments/existing.svg', logoUrl: '/content/payments/existing.svg'}];
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}}), getInstance: () => ({hide() {}})}};
    window.AdminUI = {destroyDataTable() {}, refreshDataTable() {}, renderNumberedPagination() {}, notify() {}, formatNumber: String, async getJson(url, options) {
      if (options?.method) {
        if (url === '/api/admin/store/media') { window.uploadedKind = options.body.get('kind'); return {path: 'content/payments/new.png'}; }
        const body = JSON.parse(options.body); window.saved.push({url, method: options.method, body, token: options.headers.RequestVerificationToken});
        if (options.method === 'POST') window.institutions.push({id: 8, ...body}); else Object.assign(window.institutions[0], body);
        return {message: 'ok'};
      }
      return {items: window.institutions, total: window.institutions.length, page: 1, pageSize: 50};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => AdminPages.initialize(document));
  await page.locator('[data-payment-institution-edit]').first().waitFor();
  await page.locator('[data-payment-institution-create]').click();
  assert.equal(await page.locator('[name=code]').isEditable(), true);
  await page.locator('[name=code]').fill('new-bank');
  await page.locator('[name=nameFa]').fill('بانک جدید');
  assert.equal(await page.locator('[name=logoFile]').getAttribute('required'), '');
  await page.locator('[name=logoFile]').setInputFiles({name:'logo.png', mimeType:'image/png', buffer:Buffer.from('test')});
  await page.locator('[data-payment-institution-editor] button').click();
  await page.waitForFunction(() => window.saved.length === 1);
  await page.locator('[data-payment-institution-edit]').first().click();
  assert.equal(await page.locator('[name=code]').getAttribute('readonly'), '');
  assert.equal(await page.locator('[name=logoFile]').getAttribute('required'), null);
  await page.locator('[name=nameFa]').fill('بانک ویرایش‌شده');
  await page.locator('[name=isActive]').uncheck();
  await page.locator('[data-payment-institution-editor] button').click();
  await page.waitForFunction(() => window.saved.length === 2);
  assert.deepEqual(await page.evaluate(() => window.saved), [
    {url: '/api/admin/store/payment-institutions', method: 'POST', body: {code: 'new-bank', nameFa: 'بانک جدید', isActive: true, logoPath: 'content/payments/new.png'}, token: 'token'},
    {url: '/api/admin/store/payment-institutions/7', method: 'PUT', body: {code: 'existing-bank', nameFa: 'بانک ویرایش‌شده', isActive: false, logoPath: null}, token: 'token'}
  ]);
  assert.equal(await page.evaluate(() => window.uploadedKind), 'payment');
});
