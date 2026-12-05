import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, existsSync} from 'node:fs';
import {promisify} from 'node:util';
import {chromium} from '@playwright/test';

const read = promisify(readFile);

test('unit status is submitted from the definition form', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-admin-definitions data-api="/api" data-definition-section="units" data-can-create="true" data-can-edit="true" data-can-deactivate="true" data-can-delete="true"><button data-definition-create>افزودن</button><button data-unit-group-create></button><div id="unit-group-modal"><h2 id="unit-group-modal-title" class="modal-title"></h2></div><form data-unit-group-form><input name="id"><input name="name"><input name="nameEn"><input name="sortOrder"><button type="submit"></button><button type="button" data-unit-group-cancel></button></form><div data-unit-tree></div><div data-definition-status></div></div><div id="admin-definition-modal"><h2 id="admin-definition-title"></h2><form data-definition-form><input name="id"><div data-definition-fields></div><button type="submit">ذخیره</button></form></div>`);
  await page.evaluate(() => {
    window.saved = [];
    window.unitActions = [];
    window.unitReadCount = 0;
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}}), getInstance: () => ({hide() {}})}};
    window.AdminUI = {initStatusSwitch() {}, destroyDataTable() {}, refreshDataTable() {}, notify() {}, getJson: async (url, options) => {
      if (options.method === 'GET') {
        if (url.endsWith('/unit-groups')) return [{id: 1, name: 'جرم', idParent: null, treePathIds: '01', treePathNames: 'مسیر ذخیره‌شده / جرم', isActive: true, sortOrder: 0, canDelete: false}];
        if (url.endsWith('/units')) { window.unitReadCount += 1; return [{id: 10, idParent: 1, treePathIds: '01 / 10', treePathNames: 'مسیر ذخیره‌شده / جرم / کیلوگرم', parentName: 'جرم', nameFa: 'کیلوگرم', nameEn: 'Kilogram', isActive: true, canDelete: true}]; }
        return [];
      }
      if (options.method === 'DELETE') { window.unitActions.push(url); return {message: 'deleted'}; }
      if (url.endsWith('/units/10/deactivate')) window.unitActions.push(url);
      else window.saved.push(JSON.parse(options.body));
      return {message: 'ok'};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-definitions.js'});
  await page.evaluate(() => window.AdminDefinitions.initialize(document));
  await page.waitForFunction(() => document.querySelector('[data-unit-tree][role=tree]'));
  assert.equal(await page.locator('[data-unit-tree][role=tree]').count(), 1);
  assert.equal(await page.locator('[data-unit-tree] [role=treeitem]').count(), 2);
  assert.match(await page.locator('[data-unit-tree]').textContent(), /کیلوگرم/);
  assert.match(await page.locator('[data-unit-tree]').textContent(), /Kilogram/);
  const group = page.locator('[data-unit-tree] [role=treeitem]').first();
  assert.equal(await group.locator(':scope > .admin-permission-row [role=checkbox]').isDisabled(), true);
  assert.match(await group.innerText(), /برای غیرفعال‌کردن گروه، ۱ واحد فعال/u);
  await group.getByRole('button', {name: 'بازکردن جرم'}).click();
  const unit = page.locator('[data-unit-tree] [role=treeitem]').nth(1);
  assert.equal(await unit.getByRole('checkbox').getAttribute('aria-checked'), 'true');
  await unit.getByRole('button', {name: 'ویرایش'}).click();
  assert.equal(await page.locator('[data-definition-fields] [name=parentId]').inputValue(), '1');
  const readsBeforeStatusChange = await page.evaluate(() => window.unitReadCount);
  await unit.getByRole('checkbox').click();
  await page.waitForFunction(() => window.unitActions.length === 1);
  assert.deepEqual(await page.evaluate(() => window.unitActions), ['/api/units/10/deactivate']);
  assert.equal(await page.evaluate(() => window.unitReadCount), readsBeforeStatusChange);
  assert.equal(await unit.getByRole('checkbox').getAttribute('aria-checked'), 'false');
  assert.match(await unit.innerText(), /غیرفعال/u);
  assert.equal(await group.locator(':scope > .admin-permission-row [role=checkbox]').isDisabled(), false);
  assert.equal(await group.getByText(/برای غیرفعال‌کردن گروه/u).count(), 0);
  await unit.getByRole('button', {name: 'حذف'}).click();
  await page.waitForFunction(() => window.unitActions.length === 2);
  assert.deepEqual(await page.evaluate(() => window.unitActions), ['/api/units/10/deactivate', '/api/units/10']);
  assert.equal(await page.evaluate(() => window.unitReadCount), readsBeforeStatusChange);
  assert.equal(await page.locator('[data-unit-tree] [role=treeitem]').count(), 1);
  await page.locator('[data-definition-create]').click();
  await page.locator('[data-definition-form] [name=parentId]').selectOption('1');
  assert.equal(await page.locator('[data-definition-form] [name=isActive]').isChecked(), true);
  await page.locator('[data-definition-form] [name=nameFa]').fill('واحد');
  await page.locator('[data-definition-form] [name=nameEn]').fill('Unit');
  await page.locator('[data-definition-form] [name=isActive]').uncheck();
  await page.locator('[data-definition-form]').evaluate(form => form.requestSubmit());
  await page.waitForFunction(() => window.saved.length === 1);
  assert.equal((await page.evaluate(() => window.saved[0])).isActive, false);
  assert.equal((await page.evaluate(() => window.saved[0])).nameEn, 'Unit');
});

test('product editor limits base-unit changes to products without warehouse document lines', async () => {
  const api = await read('Data/Infrastructure/Store/StoreCatalogAdminData.cs', 'utf8');
  const markup = await read('Admin/Areas/Store/Views/Catalog/Index.cshtml', 'utf8');
  assert.match(api, /x\.Id == input\.UnitId && x\.IdParent != null && x\.IsActive/);
  assert.match(api, /db\.VoucherLines[\s\S]*?\.Join\([\s\S]*?db\.InventoryItems[\s\S]*?lineItem\.item\.IdProduct == productId/);
  assert.match(api, /if \(await HasVouchers\(id, cancellationToken\)\)/);
  assert.match(api, /baseLink\.ConversionFactor = 1m/);
  assert.match(markup, /id="product-edit-unit"[^>]*name="unitId"/);
  assert.doesNotMatch(markup, /data-product-badge-create/);
});

test('warehouse unit hierarchy uses nullable parent links and keeps groups in Warehouse.Unit', async () => {
  const api = await read('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs', 'utf8');
  const model = await read('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const entityModel = await read('Data/Domain/Warehouse/Entities/WarehouseDefinitions.cs', 'utf8');
  const guide = await read('docs/architecture/database.md', 'utf8');
  const view = await read('Admin/Areas/Warehouse/Views/Features/Definitions.cshtml', 'utf8');
  assert.match(api, /"unit-groups" => Success\(await db\.WarehouseUnits\.AsNoTracking\(\)\.Where\(x => x\.IdParent == null/);
  assert.match(api, /"units" => Success\(await db\.WarehouseUnits\.AsNoTracking\(\)\.Where\(x => x\.IdParent != null/);
  assert.match(api, /entity\.IdParent = input\.ParentId/);
  assert.match(entityModel, /public long\? IdParent \{ get; set; \}/);
  assert.match(model, /HasForeignKey\(e => e\.IdParent\)\s*\.OnDelete\(DeleteBehavior\.Restrict\)/);
  assert.doesNotMatch(model, /IsGroup|IdUnitGroup|WarehouseUnitGroup/);
  assert.match(guide, /132-warehouse-unit-parent-tree\.sql/);
  assert.match(guide, /Warehouse\.UnitGroup/);
  assert.match(view, /data-unit-tree/);
  assert.match(view, /data-unit-group-form/);
});

test('warehouse units expose Persian and English names without a code field', async () => {
  const model = await read('Data/Domain/Warehouse/Entities/WarehouseDefinitions.cs', 'utf8');
  const config = await read('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const api = await read('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs', 'utf8');
  const script = await read('Admin/wwwroot/js/admin-definitions.js', 'utf8');
  const guide = await read('docs/architecture/database.md', 'utf8');
  assert.match(model, /public string NameFa \{ get; set; \}/);
  assert.match(model, /public string\? NameEn \{ get; set; \}/);
  assert.doesNotMatch(model.slice(model.indexOf('public sealed class WarehouseUnit\n'), model.indexOf('public sealed class WarehouseParty')), /Code|public string Name \{|IsGroup|IdUnitGroup/);
  assert.match(config, /modelBuilder\.Entity<WarehouseUnit>\(entity =>/);
  assert.match(api, /entity\.NameFa = input\.NameFa\.Trim\(\)/);
  assert.match(script, /\["nameFa",/);
  assert.match(script, /\["nameEn",/);
  assert.doesNotMatch(script.slice(script.indexOf('units: {'), script.indexOf('"voucher-types"')), /\["code"/);
  assert.match(guide, /130-warehouse-unit-name-languages\.sql/);
  assert.match(guide, /131-warehouse-unit-english-names\.sql/);
});

test('tree path IDs and names are stored and rebuilt by SQL triggers', async () => {
  const guide = await read('docs/architecture/database.md', 'utf8');
  const model = await read('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const api = await read('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs', 'utf8');
  for (const table of ['Store.Category', 'Warehouse.Unit', 'Warehouse.VariantName']) assert.ok(guide.includes(table));
  assert.match(guide, /150-tree-path-columns\.sql/);
  assert.match(guide, /triggerهای SQL پس از درج یا تغییر والد\/نام/);
  assert.match(model, /TreePathIds/);
  assert.match(model, /TreePathNames/);
  const unitMapping = model.slice(model.indexOf('modelBuilder.Entity<WarehouseUnit>(entity =>'));
  assert.match(unitMapping, /entity\.ToTable\("Unit", "Warehouse", table =>\s*\{\s*table\.UseSqlOutputClause\(false\)/);
  assert.match(api, /x\.TreePathIds, x\.TreePathNames/);
});

test('unused units and empty unit groups can be deleted only by full-access administrators', async () => {
  const api = await read('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs', 'utf8');
  const view = await read('Admin/Areas/Warehouse/Views/Features/Definitions.cshtml', 'utf8');
  assert.match(api, /DeleteUnusedDefinition\(string section[\s\S]*?User\.IsInRole\("system\.full-access"\)/);
  assert.match(api, /!db\.WarehouseProductUnits\.Any\(link => link\.IdUnit == x\.Id\)/);
  assert.match(api, /!db\.VoucherLines\.Any\(line => line\.IdUnit == x\.Id\)/);
  assert.match(api, /else if \(await db\.WarehouseUnits\.AnyAsync\(x => x\.IdParent == id/);
  assert.match(view, /data-can-delete="@\(User\.IsInRole\("system\.full-access"\)/);
});

test('warehouse definition pages rely on the sidebar instead of repeating the local feature links', async () => {
  const view = await read('Admin/Areas/Warehouse/Views/Features/Definitions.cshtml', 'utf8');
  const sidebar = await read('Admin/Views/Shared/_AdminSidebar.cshtml', 'utf8');
  const catalog = await read('Admin/Areas/Warehouse/Features/WarehouseAdminFeatureCatalog.cs', 'utf8');
  assert.doesNotMatch(view, /aria-label="تعریف‌های واحد و تنوع"/);
  assert.match(view, /data-unit-tree/);
  assert.match(view, /data-product-unit-tree/);
  assert.match(sidebar, /<span class="menu-text">واحدهای اندازه‌گیری<\/span>/);
  assert.match(catalog, /\["units"\] = new\("مدیریت انبار", "units", "واحدهای اندازه‌گیری"/);
});

test('product editor locks documented units and sends unit conversions on save', async () => {
  const script = await read('Admin/wwwroot/js/admin-data.js', 'utf8');
  assert.match(script, /form.elements.unitId.disabled = data.hasVouchers !== false/);
  assert.ok(script.includes("unitId: Number(productEditor.elements.unitId.value)"));
  assert.match(script, /unitConversions: readProductUnitConversions\(productEditor\)/);
});

test('editing product details leaves the badge to the badge management page', async () => {
  const api = await read('Data/Infrastructure/Store/StoreCatalogAdminData.cs', 'utf8');
  const markup = await read('Admin/Areas/Store/Views/Catalog/Index.cshtml', 'utf8');
  const script = await read('Admin/wwwroot/js/admin-data.js', 'utf8');
  const update = api.slice(api.indexOf('public async Task<AdminOperationResult> UpdateProduct('), api.indexOf('public sealed class EditorOption'));
  assert.doesNotMatch(update, /product\.IdBadge\s*=/);
  assert.doesNotMatch(markup, /name="badgeId"/);
  assert.doesNotMatch(script, /productEditor\.elements\.badgeId|form\.elements\.badgeId/);
});
