import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

const browserPath = [chromium.executablePath(), 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);

test('local table search normalizes Persian and Arabic letters, numbers and marks', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<table data-admin-datatable><thead><tr><th>نام</th></tr></thead><tbody><tr><td>کتاب ۱۲۳</td></tr><tr><td>دفتر ۴۵۶</td></tr></tbody></table>');
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => window.AdminUI.refreshDataTable(document.querySelector('table')));
  await page.locator('.dt-search input').fill('كِتاب 123');
  assert.deepEqual(await page.locator('tbody tr td').allTextContents(), ['کتاب ۱۲۳']);
  await page.locator('.dt-search input').fill('');
  assert.equal(await page.locator('tbody tr').count(), 2);
});

test('group buttons preserve collapsed rows across searches and table rebuilds', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div id="content"><div class="admin-page" data-definition-section="voucher-types"><div class="table-responsive"><table class="table table-striped table-hover" data-admin-datatable data-admin-group-column="1" data-admin-order-column="2"><thead><tr><th>نام</th><th>جهت</th><th>اثر موجودی</th></tr></thead><tbody><tr><td>الف</td><td>رسید</td><td data-order="1">ندارد</td></tr><tr><td>ب</td><td>حواله</td><td data-order="1">ندارد</td></tr><tr><td>پ</td><td>رسید</td><td data-order="0">دارد</td></tr><tr><td>ت</td><td>حواله</td><td data-order="0">دارد</td></tr></tbody></table></div></div></div>');
  for (const file of ['Admin/wwwroot/color_admin/assets/css/vendor.min.css', 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-bs5/css/dataTables.bootstrap5.min.css']) await page.addStyleTag({path: file});
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => window.AdminUI.refreshDataTable(document.querySelector('table')));
  assert.equal(await page.locator('.dt-scroll-head').count(), 0);
  assert.deepEqual(await page.locator('table thead th').allTextContents(), ['نام', 'جهت', 'اثر موجودی']);
  assert.deepEqual(await page.locator('tbody tr:not(.admin-datatable-group) td:first-child').allTextContents(), ['ت', 'ب', 'پ', 'الف']);
  const receipt = page.getByRole('button', {name: /رسید/});
  assert.equal(await receipt.textContent(), 'جهت: رسید');
  assert.equal(await receipt.evaluate(button => getComputedStyle(button.closest('th')).backgroundColor), 'rgb(196, 220, 235)');
  assert.match(await receipt.evaluate(button => getComputedStyle(button.closest('th')).boxShadow), /rgb\(196, 220, 235\)/);
  await receipt.click();
  assert.equal(await receipt.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('tbody tr').filter({hasText: 'الف'}).getAttribute('hidden'), '');
  assert.equal(await page.locator('tbody tr').filter({hasText: 'الف'}).isVisible(), false);
  assert.equal(await page.locator('tbody tr').filter({hasText: 'ب'}).getAttribute('hidden'), null);
  await page.locator('.dt-search input').fill('الف');
  assert.equal(await page.getByRole('button', {name: /رسید/}).getAttribute('aria-expanded'), 'false');
  await page.locator('.dt-search input').fill('');
  await page.evaluate(() => { const table = document.querySelector('table'); window.AdminUI.destroyDataTable(table); window.AdminUI.refreshDataTable(table); });
  const restored = page.getByRole('button', {name: /رسید/});
  assert.equal(await restored.getAttribute('aria-expanded'), 'false');
  await restored.click();
  assert.equal(await page.locator('tbody tr').filter({hasText: 'الف'}).getAttribute('hidden'), null);
});

test('table can keep a single aligned header without DataTables scrolling', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setViewportSize({width: 360, height: 800});
  await page.setContent('<div id="content"><div class="admin-page"><table data-admin-datatable style="min-width: 700px"><thead><tr><th>نام</th><th>نوع</th><th>عملیات</th></tr></thead><tbody><tr><td>مرجع</td><td>شخص</td><td>ویرایش</td></tr></tbody></table></div></div>');
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => window.AdminUI.refreshDataTable(document.querySelector('table')));
  assert.equal(await page.locator('.dt-scroll-head').count(), 0);
  assert.equal(await page.locator('thead th').count(), 3);
  assert.equal(await page.locator('tbody tr:first-child td').count(), 3);
  const measurements = await page.evaluate(() => { const container = document.querySelector('.dt-layout-table > .dt-layout-cell'), header = document.querySelector('thead th').getBoundingClientRect(), cell = document.querySelector('tbody td').getBoundingClientRect(); return {overflow: container.scrollWidth > container.clientWidth, aligned: Math.abs(header.left - cell.left) < 1 && Math.abs(header.width - cell.width) < 1}; });
  assert.equal(measurements.overflow, true);
  assert.equal(measurements.aligned, true);
});

test('Excel button sits at the left edge with space from page length', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath}); t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1200, height: 800}});
  await page.setContent(`<html dir="rtl"><body><div id="content"><div class="admin-page"><table data-admin-datatable><thead><tr><th>نام</th></tr></thead><tbody>${Array.from({length: 30}, (_, index) => `<tr><td>${index}</td></tr>`).join('')}</tbody></table></div></div></body></html>`);
  for (const file of ['Admin/wwwroot/color_admin/assets/css/vendor.min.css', 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-bs5/css/dataTables.bootstrap5.min.css', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons-bs5/css/buttons.bootstrap5.min.css', 'Admin/wwwroot/css/admin-ui.css']) await page.addStyleTag({path: file});
  for (const file of ['Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-bs5/js/dataTables.bootstrap5.min.js', 'Admin/wwwroot/color_admin/assets/plugins/jszip/dist/jszip.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons/js/dataTables.buttons.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons-bs5/js/buttons.bootstrap5.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons/js/buttons.html5.min.js', 'Admin/wwwroot/js/admin-ui.js']) await page.addScriptTag({path: file});
  await page.evaluate(() => window.AdminUI.refreshDataTable(document.querySelector('table')));
  assert.equal(await page.locator('.dt-buttons').evaluate(element => getComputedStyle(element.closest('.row')).borderBottomWidth), '1px');
  const positions = await page.evaluate(() => { const table = document.querySelector('table').getBoundingClientRect(), button = document.querySelector('.dt-buttons').getBoundingClientRect(), length = document.querySelector('.dt-length').getBoundingClientRect(); return {edge: Math.abs(button.left - table.left), gap: length.left - button.right}; });
  assert.ok(positions.edge < 32, `button is ${positions.edge}px from the left edge`);
  assert.ok(positions.gap >= 10, `controls are ${positions.gap}px apart`);
});

test('Excel stays left without internal search or page length', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath}); t.after(() => browser.close());
  for (const width of [1200, 390]) {
    const page = await browser.newPage({viewport: {width, height: 800}});
    await page.setContent('<html dir="rtl"><body><div id="content"><div class="admin-page"><table data-admin-datatable data-admin-table-mode="server"><thead><tr><th>نام</th></tr></thead><tbody><tr><td>بانک</td></tr></tbody></table></div></div></body></html>');
    for (const file of ['Admin/wwwroot/color_admin/assets/css/vendor.min.css', 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-bs5/css/dataTables.bootstrap5.min.css', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons-bs5/css/buttons.bootstrap5.min.css', 'Admin/wwwroot/css/admin-ui.css']) await page.addStyleTag({path: file});
    for (const file of ['Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-bs5/js/dataTables.bootstrap5.min.js', 'Admin/wwwroot/color_admin/assets/plugins/jszip/dist/jszip.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons/js/dataTables.buttons.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons-bs5/js/buttons.bootstrap5.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons/js/buttons.html5.min.js', 'Admin/wwwroot/js/admin-ui.js']) await page.addScriptTag({path: file});
    await page.evaluate(() => window.AdminUI.refreshDataTable(document.querySelector('table')));
    const edge = await page.evaluate(() => Math.abs(document.querySelector('.dt-buttons').getBoundingClientRect().left - document.querySelector('table').getBoundingClientRect().left));
    assert.ok(edge < 32, `at ${width}px button is ${edge}px from the left edge`);
    await page.close();
  }
});

test('geography keeps page length and Excel aligned when the table is rebuilt', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath}); t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1200, height: 800}});
  const markup = readFileSync('Admin/Areas/Store/Views/Features/Geography.cshtml', 'utf8').replace(/^@model.*$/m, '').replace(/^\s*@await.*$/m, '').replace('@Html.AntiForgeryToken()', '');
  await page.setContent(`<html dir="rtl"><body><div id="content">${markup}</div></body></html>`);
  for (const file of ['Admin/wwwroot/color_admin/assets/css/vendor.min.css', 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-bs5/css/dataTables.bootstrap5.min.css', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons-bs5/css/buttons.bootstrap5.min.css', 'Admin/wwwroot/css/admin-ui.css']) await page.addStyleTag({path: file});
  for (const file of ['Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-bs5/js/dataTables.bootstrap5.min.js', 'Admin/wwwroot/color_admin/assets/plugins/jszip/dist/jszip.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons/js/dataTables.buttons.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons-bs5/js/buttons.bootstrap5.min.js', 'Admin/wwwroot/color_admin/assets/plugins/datatables.net-buttons/js/buttons.html5.min.js', 'Admin/wwwroot/js/admin-ui.js']) await page.addScriptTag({path: file});
  await page.evaluate(() => { window.AdminUI = {...window.AdminUI, getJson: async () => ({countries: Array.from({length: 25}, (_, index) => ({id: index + 1, nameFa: `کشور ${index}`, nameEn: `Country ${index}`, code: `C${index}`})), provinces: [], cities: []})}; });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-geography.js'});
  await page.evaluate(() => window.AdminGeography.initialize(document));
  await page.locator('[data-geo-export] .dt-buttons').waitFor();
  const measure = async () => page.evaluate(() => { const table = document.querySelector('table').getBoundingClientRect(), button = document.querySelector('[data-geo-export] .dt-buttons').getBoundingClientRect(), length = document.querySelector('[data-geo-page-length] .dt-length').getBoundingClientRect(); return {edge: Math.abs(button.left - table.left), vertical: Math.abs((button.top + button.bottom) / 2 - (length.top + length.bottom) / 2)}; });
  let position = await measure();
  assert.ok(position.edge < 32 && position.vertical < 2, JSON.stringify(position));
  await page.locator('[data-geo-search]').fill('کشور');
  position = await measure();
  assert.ok(position.edge < 32 && position.vertical < 2, JSON.stringify(position));
  await page.locator('[data-geo-tab="provinces"]').click();
  await page.locator('[data-geo-export] .dt-buttons').waitFor();
  assert.ok(await page.evaluate(() => Math.abs(document.querySelector('[data-geo-export] .dt-buttons').getBoundingClientRect().left - document.querySelector('table').getBoundingClientRect().left) < 32));
  await page.locator('[data-geo-tab="cities"]').click();
  await page.locator('[data-geo-export] .dt-buttons').waitFor();
  assert.ok(await page.evaluate(() => Math.abs(document.querySelector('[data-geo-export] .dt-buttons').getBoundingClientRect().left - document.querySelector('table').getBoundingClientRect().left) < 32));
  await page.locator('[data-geo-tab="countries"]').click();
  position = await measure();
  assert.ok(position.edge < 32 && position.vertical < 2, JSON.stringify(position));
});
