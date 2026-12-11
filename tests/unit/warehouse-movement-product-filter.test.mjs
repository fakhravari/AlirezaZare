import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

for (const mode of ['stock', 'summary', 'audit']) test(`movement ${mode} page applies the appropriate product filter`, {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true}); t.after(() => browser.close());
  const page = await browser.newPage(); const searches = [];
  await page.route('https://example.test/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/movements/products') { searches.push(url.searchParams.get('search')); return route.fulfill({json: {items: [{id: 42, name: 'کالای آزمون', code: 'AZ-42'}], more: false}}); }
    return route.fulfill({contentType: 'text/html', body: ''});
  });
  await page.goto('https://example.test/');
  await page.setContent(`<div data-admin-movements data-mode="${mode}" data-api="/api/movements"><div data-movement-title></div><form data-movement-filter><select name="productId" data-remote-product-url="/api/movements/products"><option value="">همهٔ کالاها</option></select><input name="search"><select name="salesPlan"><option value="">همهٔ طرح‌ها</option></select><select name="warehouseId"><option value="">همهٔ انبارها</option></select><button type="submit">جست‌وجو</button><button type="reset">پاک‌کردن</button></form><div data-movement-status></div><table data-admin-datatable><thead data-movement-head></thead><tbody data-movement-rows></tbody></table><div data-movement-pagination></div></div>`);
  if (mode === 'audit') await page.locator('[name=productId]').evaluate(select => { select.multiple = true; select.dataset.checkboxFilter = ''; });
  await page.evaluate(() => { window.requests=[]; window.AdminUI={destroyDataTable(){},refreshDataTable(){},renderNumberedPagination(){},formatDateTime(x){return x;},async getJson(url){window.requests.push(url);if(url.endsWith('/warehouses'))return [];if(url.endsWith('/movements/plans'))return [{id:'SALES-MAIN',name:'فروش اصلی',isActive:true},{id:'OLD',name:'طرح قدیمی',isActive:false}];return {items: [], total: 0, pageSize: 50};}}; });
  for (const file of ['Admin/wwwroot/color_admin/assets/js/vendor.min.js','Admin/wwwroot/color_admin/assets/plugins/select2/dist/js/select2.min.js','Admin/wwwroot/js/admin-selects.js','Admin/wwwroot/js/admin-movements.js']) await page.addScriptTag({path:file});
  await page.evaluate(() => window.AdminMovements.initialize(document));
  assert.deepEqual(await page.locator('[name=salesPlan] option').allTextContents(), ['همهٔ طرح‌ها', 'فروش اصلی (SALES-MAIN)', 'طرح قدیمی (OLD) — غیرفعال']);
  await page.locator('.select2-selection').first().click();
  await page.locator('.select2-search__field').last().fill('AZ-42');
  await page.waitForResponse(response => new URL(response.url()).searchParams.get('search') === 'AZ-42');
  await page.getByRole('option', {name: /کالای آزمون/}).click();
  assert.ok((await page.locator('[name=productId]').evaluate(select => [...select.selectedOptions].map(option => option.value))).includes('42'));
  if (mode !== 'stock') await page.locator('[name=salesPlan]').selectOption('SALES-MAIN');
  await page.getByRole('button', {name:'جست‌وجو'}).click();
  await page.waitForFunction(mode => window.requests.some(url => { const params = new URL(url, location.origin).searchParams; const ids = params.getAll('productId'); return ids.length === 1 && ids[0] === '42' && (mode === 'stock' || (params.get(mode === 'summary' ? 'summary' : 'audit') === 'true' && params.get('salesPlan') === 'SALES-MAIN')); }), mode);
  await page.locator('[name=salesPlan]').selectOption('OLD');
  await page.getByRole('button', {name:'جست‌وجو'}).click();
  await page.waitForFunction(() => window.requests.some(url => new URL(url, location.origin).searchParams.get('salesPlan') === 'OLD'));
  await page.getByRole('button', {name:'پاک‌کردن'}).click();
  await page.waitForFunction(() => document.querySelector('[name=productId]').value === '');
  assert.ok(searches.includes('AZ-42'));
});

for (const mode of ['stock', 'summary', 'audit']) test(`movement ${mode} filter does not navigate while options are loading or unavailable`, {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true}); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/**', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/Warehouse/Features?feature=movements');
  await page.setContent(`<div data-admin-movements data-mode="${mode}" data-api="/api/movements"><form data-movement-filter><select name="productId"><option value="">همه</option></select><select name="warehouseId"></select><select name="salesPlan"></select><button type="submit">جست‌وجو</button></form><div data-movement-status></div><table data-admin-datatable><thead data-movement-head></thead><tbody data-movement-rows></tbody></table><div data-movement-pagination></div></div>`);
  await page.evaluate(() => { window.requests = []; window.AdminUI = {destroyDataTable(){}, refreshDataTable(){}, renderNumberedPagination(){}, async getJson(url){ window.requests.push(url); if (url.endsWith('/warehouses')) return new Promise((_, reject) => { window.failOptions = reject; }); if (url.endsWith('/movements/plans')) return []; return {items: [], total: 0, pageSize: 50}; }}; });
  await page.addScriptTag({path:'Admin/wwwroot/js/admin-movements.js'});
  await page.evaluate(() => { void window.AdminMovements.initialize(document); });
  await page.getByRole('button', {name:'جست‌وجو'}).click();
  await page.waitForFunction(() => window.requests.some(url => url.startsWith('/api/movements?')));
  assert.equal(new URL(page.url()).searchParams.get('feature'), 'movements');
  await page.evaluate(() => window.failOptions(new Error('خطای دریافت انبارها')));
  await page.waitForFunction(() => document.querySelector('[data-movement-status]').textContent.includes('خطای دریافت انبارها'));
  await page.getByRole('button', {name:'جست‌وجو'}).click();
  await page.waitForFunction(() => window.requests.filter(url => url.startsWith('/api/movements?')).length === 2);
  assert.equal(new URL(page.url()).searchParams.get('feature'), 'movements');
});
