import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('variant filters combine product and status and retain date order', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless:true}); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-definitions data-api="/api" data-definition-section="variants" data-can-create="true" data-can-edit="false" data-can-deactivate="false"><select multiple data-checkbox-filter data-placeholder="همهٔ کالاها" data-variant-product-filter></select><select data-variant-status-filter><option value="">همه</option><option value="active">فعال</option><option value="inactive">غیرفعال</option></select><div data-definition-status></div><button data-definition-create>افزودن</button><table data-admin-datatable><thead data-definition-head></thead><tbody data-definition-rows></tbody></table></div><div id="admin-definition-modal"><form data-definition-form><input name="id"><div data-definition-fields></div></form></div>`);
  await page.evaluate(() => {
    window.AdminUI = {destroyDataTable(){},refreshDataTable(){},formatDateTime(value){return value;},notify(){},getJson:async url => url.endsWith('/variant-names') ? [] : [
      {id:3,idProduct:10,productName:'کالای الف',name:'جدید فعال',createdAtUtc:'2026-11-21',isActive:true},
      {id:2,idProduct:20,productName:'کالای ب',name:'میانی فعال',createdAtUtc:'2026-11-20',isActive:true},
      {id:1,idProduct:10,productName:'کالای الف',name:'قدیم غیرفعال',createdAtUtc:'2026-11-19',isActive:false}
    ]};
  });
  await page.addScriptTag({path:'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  const rows=page.locator('[data-definition-rows] tr');
  assert.deepEqual(await rows.locator('td:nth-child(3)').allTextContents(), ['جدید فعال','میانی فعال','قدیم غیرفعال']);
  assert.equal(await page.locator('[data-variant-product-filter] option').count(),2);
  await page.locator('[data-variant-product-filter]').selectOption(['10', '20']);
  assert.equal(await rows.count(),3);
  await page.locator('[data-variant-product-filter]').selectOption('10');
  assert.deepEqual(await rows.locator('td:nth-child(3)').allTextContents(), ['جدید فعال','قدیم غیرفعال']);
  await page.locator('[data-variant-status-filter]').selectOption('inactive');
  assert.deepEqual(await rows.locator('td:nth-child(3)').allTextContents(), ['قدیم غیرفعال']);
  await page.locator('[data-variant-product-filter]').selectOption('20');
  assert.equal(await rows.count(),0);
  assert.match(await page.locator('[data-definition-status]').textContent(), /تنوعی/);
  await page.locator('[data-variant-status-filter]').selectOption('active');
  assert.deepEqual(await rows.locator('td:nth-child(3)').allTextContents(), ['میانی فعال']);
  await page.locator('[data-variant-product-filter]').selectOption([]);
  await page.locator('[data-variant-status-filter]').selectOption('');
  assert.equal(await rows.count(),3);
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/select2/dist/js/select2.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-selects.js'});
  await page.locator('[data-variant-product-filter] + .select2').click();
  assert.equal(await page.locator('.select2-results .admin-product-filter-option input[type=checkbox]').count(), 2);
  await page.locator('.select2-results__option', {hasText: 'کالای الف'}).click();
  assert.equal(await rows.count(), 2);
  assert.equal(await page.locator('.select2-results .admin-product-filter-option input[value="10"]').isChecked(), true);
  await page.locator('.select2-results__option', {hasText: 'کالای ب'}).click();
  assert.equal(await rows.count(), 3);
});

test('variant API returns newest creation dates first with stable ordering', () => {
  const source = readFileSync('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs','utf8');
  assert.ok(source.includes('.OrderByDescending(variantProduct => variantProduct.variant.CreatedAtUtc)'));
  assert.ok(source.includes('.ThenByDescending(variantProduct => variantProduct.variant.Id)'));
  assert.match(source, /variantProduct\.variant\.IsActive,[\s\S]*?variantProduct\.variant\.CreatedAtUtc/);
  assert.ok(source.includes('entity.CreatedAtUtc = DateTime.UtcNow;'));
});

test('variant groups use product identity and retain collapse state across filters', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true}); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div id="content"><div class="admin-page" data-admin-definitions data-api="/api" data-definition-section="variants" data-can-create="true" data-can-edit="false" data-can-deactivate="false"><select multiple data-variant-product-filter></select><select data-variant-status-filter><option value="">همه</option><option value="active">فعال</option></select><div data-definition-status></div><button data-definition-create>افزودن</button><table data-admin-datatable><thead data-definition-head></thead><tbody data-definition-rows></tbody></table></div></div><div id="admin-definition-modal"><form data-definition-form><input name="id"><div data-definition-fields></div></form></div>`);
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => { window.AdminUI = {...window.AdminUI, getJson: async url => url.endsWith('/variant-names') ? [] : [
    {id: 3, idProduct: 10, productName: 'کالای مشترک', productCode: 'A', name: 'جدید', isActive: true},
    {id: 2, idProduct: 20, productName: 'کالای مشترک', productCode: 'B', name: 'دیگر', isActive: true},
    {id: 1, idProduct: 10, productName: 'کالای مشترک', productCode: 'A', name: 'قدیم', isActive: false}
  ]}; });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  assert.equal(await page.locator('.admin-datatable-group').count(), 2);
  assert.deepEqual(await page.locator('[data-admin-group-key="10"] td:nth-child(3)').allTextContents(), ['جدید', 'قدیم']);
  assert.equal(await page.locator('[data-admin-group-key="10"][hidden]').count(), 2);
  assert.equal(await page.locator('[data-admin-group-key="20"][hidden]').count(), 1);
  assert.equal(await page.getByRole('button', {name: /کد: A/}).getAttribute('aria-expanded'), 'false');
  await page.getByRole('button', {name: /کد: A/}).click();
  assert.equal(await page.locator('[data-admin-group-key="10"][hidden]').count(), 0);
  assert.equal(await page.locator('[data-admin-group-key="20"][hidden]').count(), 1);
  await page.locator('[data-variant-status-filter]').selectOption('active');
  assert.equal(await page.getByRole('button', {name: /کد: A/}).getAttribute('aria-expanded'), 'true');
  assert.equal(await page.locator('[data-admin-group-key="10"][hidden]').count(), 0);
  await page.locator('[data-variant-status-filter]').selectOption('');
  assert.equal(await page.locator('[data-admin-group-key="10"][hidden]').count(), 0);
  await page.getByRole('button', {name: /کد: A/}).click();
  assert.equal(await page.locator('[data-admin-group-key="10"][hidden]').count(), 2);
});
