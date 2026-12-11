import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('variant creation sends checked tree names in one request', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-definitions data-api="/api" data-definition-section="variants" data-can-create="true" data-can-edit="true"><div data-definition-status></div><button data-definition-create></button><table data-admin-datatable><thead data-definition-head></thead><tbody data-definition-rows></tbody></table></div><div id="variant-name-modal"></div><div id="admin-definition-modal"><h2 id="admin-definition-title"></h2><form data-definition-form><input name="id"><div data-definition-fields></div><button type="submit">ذخیره</button></form></div>`);
  await page.evaluate(() => {
    window.requests = [];
    window.AdminUI = {destroyDataTable() {}, refreshDataTable() {}, notify() {}, initStatusSwitch() {}, getJson: async (url, options = {}) => {
      const method = options.method || 'GET'; window.requests.push({url, method, body: options.body ? JSON.parse(options.body) : null});
      if (method !== 'GET') return {message: 'ذخیره شد'};
      if (url.endsWith('/variant-names')) return [{id: 1, idParent: null, name: 'رنگ', isActive: true}, {id: 2, idParent: 1, name: 'آبی', isActive: true}, {id: 3, idParent: 1, name: 'قرمز', isActive: true}, {id: 4, idParent: 1, name: 'قدیمی', isActive: false}];
      if (url.endsWith('/lookups')) return {variantProducts: [{id: 33, name: 'تست'}]};
      return [];
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  await page.locator('[data-definition-create]').click();
  await page.locator('select[name="productId"]').selectOption('33');
  assert.equal(await page.getByRole('button', {name: 'بازکردن رنگ'}).getAttribute('aria-expanded'), 'false');
  await page.getByLabel('رنگ', {exact: true}).check();
  assert.equal(await page.locator('#variant-name-choice-2').isChecked(), true);
  assert.equal(await page.locator('#variant-name-choice-3').isChecked(), true);
  await page.getByLabel('رنگ', {exact: true}).uncheck();
  await page.getByRole('button', {name: 'بازکردن رنگ'}).click();
  await page.getByLabel('آبی', {exact: true}).check();
  await page.getByLabel('قرمز', {exact: true}).check();
  assert.equal(await page.getByLabel('رنگ', {exact: true}).evaluate(input => input.indeterminate), true);
  assert.equal(await page.getByLabel('قدیمی', {exact: true}).count(), 0);
  await page.locator('[data-definition-form] button[type="submit"]').click();
  await page.waitForFunction(() => window.requests.some(request => request.method === 'POST'));
  const saved = await page.evaluate(() => window.requests.find(request => request.method === 'POST'));
  assert.equal(saved.url, '/api/variants');
  assert.equal(saved.body.productId, 33);
  assert.deepEqual(saved.body.variantNameIds, [2, 3]);
  assert.equal('variantNameId' in saved.body, false);
  assert.deepEqual(saved.body.attributes, []);
});

test('variant editor fixes the product and saves attributes selected from its tree', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-definitions data-api="/api" data-definition-section="variants" data-can-create="true" data-can-edit="true" data-can-deactivate="false"><div data-definition-status></div><button data-definition-create></button><table data-admin-datatable><thead data-definition-head></thead><tbody data-definition-rows></tbody></table></div><div id="variant-name-modal"><h2 data-variant-name-modal-title></h2></div><div id="admin-definition-modal"><h2 id="admin-definition-title"></h2><form data-definition-form><input name="id"><div data-definition-fields></div><button type="submit">ذخیره</button></form></div>`);
  await page.evaluate(() => {
    window.requests = [];
    window.AdminUI = {
      destroyDataTable() {}, refreshDataTable() {}, notify() {}, initStatusSwitch() {},
      getJson: async (url, options = {}) => {
        window.requests.push({url, method: options.method || 'GET', body: options.body ? JSON.parse(options.body) : null});
        if (url.endsWith('/variant-names')) return [{id:1,idParent:null,name:'رنگ',isActive:true},{id:11,idParent:1,name:'آبی',isActive:true}];
        if (url.endsWith('/variants')) return [{id: 21, idProduct: 10, productName: 'کالای نمونه', productCode: 'az-123', name: 'آبی', idVariantName: 11, isDefault: true, isActive: true, attributes: [{attributeId: 5, valueId: 8, key: 'color', label: 'رنگ', value: 'black', display: 'مشکی'}]}];
        if (url.endsWith('/lookups')) return {warehouses: [], products: [{id: 10, name: 'کالای نمونه'}], variantProducts: [{id: 10, name: 'کالای نمونه'}, {id: 20, name: 'کالای بدون واحد اصلی'}]};
        if (url.includes('/variant-options/10')) return [{id: 5, key: 'color', label: 'رنگ', values: [{id: 8, key: 'black', label: 'مشکی'}, {id: 9, key: 'white', label: 'سفید'}]}];
        return {id: 21, message: 'ذخیره شد'};
      }
    };
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  const row = page.locator('[data-definition-rows] tr').first();
  assert.equal(await row.locator('td').first().getByRole('button', {name: 'ویرایش'}).count(), 1);
  assert.equal(await page.locator('[data-admin-datatable]').getAttribute('data-admin-group-column'), '1');
  const productCell = row.locator('td').nth(1);
  assert.equal(await productCell.locator('span').textContent(), 'کالای نمونه');
  assert.equal(await productCell.locator('small').textContent(), 'کد: az-123');
  await page.locator('[data-definition-create]').click();
  assert.equal(await page.locator('select[name="productId"] option[value="20"]').textContent(), 'کالای بدون واحد اصلی');
  await page.getByRole('button', {name: 'ویرایش'}).click();

  const product = page.locator('[data-definition-fields] input[readonly]');
  assert.equal(await product.inputValue(), 'کالای نمونه');
  assert.equal(await page.locator('[data-definition-fields] select[name="productId"]').count(), 0);
  const selects = page.locator('[data-variant-attribute] select');
  assert.equal(await selects.count(), 2);
  assert.equal(await selects.nth(0).inputValue(), '5');
  assert.equal(await selects.nth(1).inputValue(), '8');

  await selects.nth(1).selectOption('9');
  await page.locator('[data-definition-form] button[type="submit"]').click();
  const saved = await page.evaluate(() => window.requests.find(request => request.method === 'PUT'));
  assert.equal(saved.body.productId, 10);
  assert.equal(saved.body.variantNameId, 11);
  assert.equal(await page.locator('select[name=variantNameId] option:checked').textContent(), 'رنگ / آبی');
  assert.equal('code' in saved.body, false);
  assert.deepEqual(saved.body.attributes, [{attributeId: 5, valueId: 9}]);
});

test('shared variant name tree creates children and edits existing nodes', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-definitions data-api="/api" data-definition-section="variant-names" data-can-create="true" data-can-edit="true" data-can-deactivate="true" data-can-delete="true"><button data-variant-name-create></button><form data-variant-name-form><input name="id"><select name="idParent"></select><input name="name"><button type="submit">ثبت نام</button><button type="button" data-variant-name-cancel hidden>انصراف</button></form><div class="admin-permission-tree" data-variant-name-tree></div><div data-definition-status></div></div><div id="variant-name-modal"><h2 data-variant-name-modal-title></h2></div><div id="admin-definition-modal"><h2 id="admin-definition-title"></h2><form data-definition-form><input name="id"><div data-definition-fields></div><button type="submit">ذخیره</button></form></div>`);
  await page.evaluate(() => {
    window.requests = [];
    window.AdminUI = {destroyDataTable() {}, refreshDataTable() {}, notify() {}, initStatusSwitch() {}, getJson: async (url, options = {}) => {
      const method = options.method || 'GET'; window.requests.push({url, method, body: options.body ? JSON.parse(options.body) : null});
      if (method !== 'GET') return {message: 'ذخیره شد'};
      if (url.endsWith('/variant-names')) return [
        {id: 1, idParent: null, name: 'رنگ', isActive: true, canDelete: false, canDeactivate: false, deleteBlockReason: 'گروه دارای فرزند است.'},
        {id: 2, idParent: 1, name: 'آبی', treePathIds: '01 / 02', treePathNames: 'مسیر ذخیره‌شده / رنگ آبی', isActive: true, canDelete: false, canDeactivate: false, deleteBlockReason: 'به کالا وصل است.'},
        {id: 3, idParent: 1, name: 'سبز', isActive: false, canDelete: true, canDeactivate: false}
      ];
      if (url.endsWith('/variants')) return [];
      return {warehouses: [], products: []};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  await page.waitForFunction(() => document.querySelector('[data-variant-name-tree]')?.getAttribute('role') === 'tree');
  const form = page.locator('[data-variant-name-form]');
  assert.equal(await page.locator('[data-variant-name-tree]').getAttribute('role'), 'tree');
  assert.equal(await page.locator('[data-variant-name-tree] .admin-permission-list').count(), 2);
  assert.equal(await form.locator('[name=idParent] option[value="2"]').count(), 0);
  assert.equal(await form.locator('[name=idParent] option[value="1"]').textContent(), 'رنگ');
  assert.equal(await page.locator('[data-variant-name-tree] button[title="گروه دارای فرزند است."]').isEnabled(), false);
  assert.equal(await page.getByRole('button', {name: 'بازکردن رنگ'}).getAttribute('aria-expanded'), 'false');
  await page.getByRole('button', {name: 'بازکردن رنگ'}).click();
  await page.getByRole('button', {name: 'فعال‌سازی', exact: true}).click();
  await page.waitForFunction(() => window.requests.some(r => r.url === '/api/variant-names/3/activate'));
  await form.locator('[name=idParent]').selectOption('1');
  await form.locator('[name=name]').fill('سبز');
  await form.locator('[type=submit]').click();
  await page.waitForFunction(() => window.requests.some(r => r.body?.name === 'سبز'));
  assert.deepEqual((await page.evaluate(() => window.requests.find(r => r.body?.name === 'سبز'))).body, {name: 'سبز', idParent: 1});
  await page.getByRole('button', {name: 'بازکردن رنگ'}).click();
  await page.getByRole('button', {name: 'ویرایش'}).last().click();
  assert.equal(await form.locator('[name=name]').inputValue(), 'آبی');
  await form.locator('[name=name]').fill('لاجوردی');
  await form.locator('[type=submit]').click();
  await page.waitForFunction(() => window.requests.some(r => r.method === 'PUT'));
  const saved = await page.evaluate(() => window.requests.find(r => r.method === 'PUT'));
  assert.equal(saved.url, '/api/variant-names/2');
  assert.deepEqual(saved.body, {name: 'لاجوردی', idParent: 1});
});

test('unused variants can be deleted while variants with references stay blocked', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-definitions data-api="/api" data-definition-section="variants" data-can-create="false" data-can-edit="true" data-can-deactivate="false" data-can-delete="true"><div data-definition-status></div><button data-definition-create></button><table data-admin-datatable><thead data-definition-head></thead><tbody data-definition-rows></tbody></table></div><div id="variant-name-modal"><h2 data-variant-name-modal-title></h2></div><div id="admin-definition-modal"><h2 id="admin-definition-title"></h2><form data-definition-form><input name="id"><div data-definition-fields></div><button type="submit">ذخیره</button></form></div>`);
  await page.evaluate(() => {
    window.requests = [];
    window.AdminUI = {destroyDataTable() {}, refreshDataTable() {}, notify() {}, initStatusSwitch() {}, getJson: async (url, options = {}) => {
      const method = options.method || 'GET'; window.requests.push({url, method});
      if (url.endsWith('/variant-names')) return [];
      if (url.endsWith('/variants')) return [
        {id: 21, idProduct: 10, productName: 'کالای نمونه', name: 'آبی - XL', isDefault: false, isActive: false, canDelete: true, attributes: []},
        {id: 22, idProduct: 10, productName: 'کالای نمونه', name: 'مشکی - XXL', isDefault: false, isActive: false, canDelete: false, deleteBlockReason: 'در سفارش استفاده شده.', attributes: []}
      ];
      return {message: 'حذف شد'};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  await page.waitForFunction(() => document.querySelectorAll('[data-definition-rows] tr').length === 2);
  const deleteButtons = page.locator('button:has(i.fa-trash)');
  assert.equal(await page.locator('[data-definition-rows] button[title]').count(), 4);
  assert.equal(await deleteButtons.nth(0).isEnabled(), true);
  assert.equal(await deleteButtons.nth(1).isEnabled(), false);
  assert.match(await deleteButtons.nth(1).getAttribute('title'), /در سفارش استفاده شده/);
  await page.getByRole('button', {name: 'فعال‌سازی'}).first().click();
  await page.waitForFunction(() => window.requests.some(request => request.url === '/api/variants/21/activate'));
  await deleteButtons.nth(0).click();
  await page.waitForFunction(() => window.requests.some(request => request.method === 'DELETE'));
  assert.equal((await page.evaluate(() => window.requests.find(request => request.method === 'DELETE'))).url, '/api/variants/21');
});
