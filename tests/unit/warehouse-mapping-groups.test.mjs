import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('warehouse mappings group interleaved links and keep collapsed state across filters', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div data-admin-definitions data-api="/api" data-definition-section="sales-plan-mapping"><div data-definition-status></div><form data-mapping-form><select name="companyId"></select><select name="warehouseId"></select><select name="salesPlanId"></select><input type="checkbox" name="isDefault"><button type="submit"></button></form><select data-mapping-warehouse-filter></select><table data-admin-datatable data-admin-table-mode="server" data-admin-group-column="1"><thead><tr><th>عملیات</th><th>شرکت / انبار</th><th>مالک / طرح</th><th>پیش‌فرض</th></tr></thead><tbody data-mapping-rows></tbody></table></div>');
  await page.evaluate(() => {
    window.fetch = async () => ({ok: true, json: async () => ({companies: [{id: 1, name: 'شرکت'}], warehouses: [{id: 1, idCompany: 1, name: 'مرکزی', code: 'A'}, {id: 2, idCompany: 1, name: 'دوم', code: 'B'}], plans: [{id: 1, displayName: 'مالک اول'}, {id: 2, displayName: 'مالک دوم'}], links: [{idWarehouse: 1, idSalesPlan: 1}, {idWarehouse: 2, idSalesPlan: 1}, {idWarehouse: 1, idSalesPlan: 2}]})});
  });
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/jquery/dist/jquery.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/datatables.net/js/dataTables.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  assert.equal(await page.locator('[data-mapping-rows]').getByText('مالک اول', {exact: true}).count(), 2);
  assert.equal(await page.locator('[data-mapping-rows]').getByText('مالک دوم', {exact: true}).count(), 1);
  assert.equal(await page.locator('.admin-datatable-group').count(), 2);
  const central = page.getByRole('button', {name: /مرکزی/});
  await central.click();
  assert.equal(await page.locator('[data-admin-group-key="1"][hidden]').count(), 2);
  assert.equal(await page.locator('[data-admin-group-key="2"][hidden]').count(), 0);
  await page.locator('[data-mapping-warehouse-filter]').selectOption('2');
  assert.equal(await page.locator('.admin-datatable-group').count(), 1);
  await page.locator('[data-mapping-warehouse-filter]').selectOption('');
  assert.equal(await page.getByRole('button', {name: /مرکزی/}).getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('[data-admin-group-key="1"][hidden]').count(), 2);
});
