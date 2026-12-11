import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

const browserPath = [chromium.executablePath(), 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);

test('admin filter and list share aligned frames and separated sections at both widths', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  for (const width of [1200, 390]) {
    const page = await browser.newPage({viewport: {width, height: 800}});
    await page.setContent('<div id="content" dir="rtl"><div class="admin-page"><div class="panel-body"><div class="admin-filter-group"><div class="geo-tabs"><button type="button">گزینه</button></div><div class="geo-filter-bar"><input aria-label="جست‌وجو"></div></div><div class="table-responsive"><div class="admin-export-toolbar"><button>خروجی Excel</button></div><table><thead><tr><th>عنوان</th></tr></thead><tbody><tr><td>نمونه</td></tr></tbody></table></div></div></div></div>');
    await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/vendor.min.css'});
    await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css'});
    await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
    const layout = await page.evaluate(() => {
      const filter = document.querySelector('.admin-filter-group'), list = document.querySelector('.table-responsive'), section = document.querySelector('.geo-filter-bar'), exportButton = document.querySelector('.admin-export-toolbar button');
      const filterBox = filter.getBoundingClientRect(), listBox = list.getBoundingClientRect(), exportBox = exportButton.getBoundingClientRect();
      return {left: Math.abs(filterBox.left - listBox.left), right: Math.abs(filterBox.right - listBox.right), border: getComputedStyle(section).borderTopWidth, exportEdge: exportBox.left - listBox.left};
    });
    assert.ok(layout.left < 1 && layout.right < 1, JSON.stringify(layout));
    assert.equal(layout.border, '1px');
    assert.ok(layout.exportEdge >= 0 && layout.exportEdge < 30, JSON.stringify(layout));
    await page.getByLabel('جست‌وجو').fill('آزمایش');
    assert.equal(await page.getByLabel('جست‌وجو').inputValue(), 'آزمایش');
    await page.close();
  }
});

test('badge filter is shown only for the assignment tab', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div id="content"><div class="admin-page"><div class="admin-filter-group admin-badge-filters"><div><button id="badge-definitions-tab" class="active">تعریف نشان</button><button id="badge-assignments-tab">تخصیص نشان</button></div><form class="admin-filter-bar admin-filter-group__section d-flex" data-badge-search><input aria-label="جست‌وجو"></form></div></div></div>');
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  assert.equal(await page.locator('[data-badge-search]').isVisible(), false);
  await page.evaluate(() => { document.querySelector('#badge-definitions-tab').classList.remove('active'); document.querySelector('#badge-assignments-tab').classList.add('active'); });
  assert.equal(await page.locator('[data-badge-search]').isVisible(), true);
  assert.equal(await page.locator('[data-badge-search]').evaluate(element => getComputedStyle(element).borderTopWidth), '1px');
});

test('product and draft switches stay synchronized across both filter groups', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const switches = '<button data-product-section-switch="products" aria-pressed="true">محصولات</button><button data-product-section-switch="drafts" aria-pressed="false">پیش‌نویس‌ها</button>';
  await page.setContent(`<section id="published-products-section" data-product-section="products">${switches}</section><section id="product-drafts-section" data-product-section="drafts" hidden>${switches}</section>`);
  await page.evaluate(() => { window.AdminUI = {}; });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.locator('#published-products-section [data-product-section-switch="drafts"]').click();
  assert.equal(await page.locator('#published-products-section').isVisible(), false);
  assert.equal(await page.locator('#product-drafts-section').isVisible(), true);
  assert.deepEqual(await page.locator('[data-product-section-switch="drafts"]').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-pressed'))), ['true', 'true']);
  await page.locator('#product-drafts-section [data-product-section-switch="products"]').click();
  assert.equal(await page.locator('#published-products-section').isVisible(), true);
  assert.equal(await page.locator('#product-drafts-section').isVisible(), false);
  assert.deepEqual(await page.locator('[data-product-section-switch="products"]').evaluateAll(buttons => buttons.map(button => button.getAttribute('aria-pressed'))), ['true', 'true']);
});

test('draft product headings match rendered cells', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/', route => route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  const view = readFileSync('Admin/Areas/Store/Views/Catalog/Index.cshtml', 'utf8');
  const draftSection = view.split('id="product-drafts-section"')[1];
  const header = draftSection.match(/<thead>[\s\S]*?<\/thead>/)[0];
  await page.setContent(`<section data-admin-page="product-drafts" data-admin-section="products"><form data-admin-filter></form><div data-admin-status></div><table data-admin-datatable>${header}<tbody data-admin-results></tbody></table></section>`);
  await page.evaluate(() => {
    window.AdminUI = {formatNumber: String, destroyDataTable() {}, refreshDataTable() {}, withIcon() {}, notify() {}, getJson: async () => ({items: [{id: 1, code: 'SKU-1', name: 'کالای نمونه', brandName: 'برند', categoryName: 'دسته', priceAmount: 10, hasImage: true}], total: 1, page: 1, pageSize: 50})};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.evaluate(() => window.AdminPages.initialize());
  await page.locator('[data-product-publish]').waitFor();
  const headings = await page.locator('th').allTextContents();
  const cells = await page.locator('tbody tr td').allTextContents();
  assert.deepEqual(headings.map(value => value.trim()), ['عملیات', 'ردیف', 'کد', 'نام', 'برند', 'دسته', 'قیمت تومان', 'تصویر']);
  assert.equal(cells[2], 'SKU-1');
  assert.equal(cells[3], 'کالای نمونه');
  assert.equal(cells[7], 'ثبت شده');
  assert.equal(await page.locator('tbody tr td').nth(0).locator('[data-product-publish]').count(), 1);
});
