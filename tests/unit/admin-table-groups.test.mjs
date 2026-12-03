import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('group buttons preserve collapsed rows across searches and table rebuilds', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div id="content"><div class="admin-page"><div class="table-responsive"><table class="table" data-admin-datatable data-admin-group-column="1" data-admin-order-column="2"><thead><tr><th>نام</th><th>جهت</th><th>اثر موجودی</th></tr></thead><tbody><tr><td>الف</td><td>رسید</td><td data-order="1">ندارد</td></tr><tr><td>ب</td><td>حواله</td><td data-order="1">ندارد</td></tr><tr><td>پ</td><td>رسید</td><td data-order="0">دارد</td></tr><tr><td>ت</td><td>حواله</td><td data-order="0">دارد</td></tr></tbody></table></div></div></div>');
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

test('table can keep a single aligned header without DataTables scrolling', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div class="table-responsive"><table data-admin-datatable data-admin-table-scroll-x="false"><thead><tr><th>نام</th><th>نوع</th><th>عملیات</th></tr></thead><tbody><tr><td>مرجع</td><td>شخص</td><td>ویرایش</td></tr></tbody></table></div>');
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => window.AdminUI.refreshDataTable(document.querySelector('table')));
  assert.equal(await page.locator('.dt-scroll-head').count(), 0);
  assert.equal(await page.locator('thead th').count(), 3);
  assert.equal(await page.locator('tbody tr:first-child td').count(), 3);
});
