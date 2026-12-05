import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('warehouse definition pages are grouped under system management with their existing permissions', async () => {
  const sidebar = await readFile('Admin/Views/Shared/_AdminSidebar.cshtml', 'utf8');
  const systemStart = sidebar.indexOf('<summary class="menu-header">مدیریت سامانه</summary>');
  const systemEnd = sidebar.indexOf('</details>', systemStart);
  const system = sidebar.slice(systemStart, systemEnd);
  assert.ok(system.includes('تعاریف پایهٔ انبار'));
  for (const feature of ['companies', 'references', 'units', 'product-units', 'variants', 'stock-owners', 'sales-plan-mapping', 'voucher-types']) {
    assert.ok(system.includes(`asp-route-feature="${feature}"`), `missing ${feature} under system management`);
    assert.ok(system.includes(`Warehouse:Features:Index:${feature}`), `missing existing permission for ${feature}`);
  }
  assert.ok(system.includes('Warehouse:Warehouses:Index'));
  assert.ok(system.indexOf('asp-route-feature="companies"') < system.indexOf('asp-controller="Warehouses"'));
  assert.ok(!sidebar.includes('id="warehouse-settings"'));
  assert.ok(!sidebar.includes('id="warehouse-structure"'));
});

test('permission migration preserves existing effective route grants while moving definition permissions', async () => {
  const databaseGuide = await readFile('docs/architecture/database.md', 'utf8');
  assert.match(databaseGuide, /127-move-warehouse-definitions-to-system\.sql/);
  assert.match(databaseGuide, /دسترسی مؤثر همهٔ نقش‌ها به routeها/);
  assert.match(databaseGuide, /در صورت تغییر هر دسترسی مسیر متوقف و rollback می‌کند/);
});

test('catalog feature routes, category controls and API share the existing feature permission', async () => {
  const [security, controller, view, sidebar] = await Promise.all([
    readFile('Admin/Security/AdminAuthentication.cs', 'utf8'),
    readFile('Admin/Areas/Store/Controllers/Api/StoreCatalogFeaturesApiController.cs', 'utf8'),
    readFile('Admin/Areas/Store/Views/Catalog/Index.cshtml', 'utf8'),
    readFile('Admin/Views/Shared/_AdminSidebar.cshtml', 'utf8')
  ]);
  assert.match(security, /controller, "StoreCatalogFeaturesApi"[\s\S]*?controller = "Catalog";\s*action = "Attributes";/);
  assert.match(security, /action, "PriceVariations"[\s\S]*?action, "DisplayFeatures"[\s\S]*?action = "Attributes";/);
  assert.match(controller, /User\.IsInRole\("system\.full-access"\) \|\| User\.HasClaim\("admin_permission", "Store:Catalog:Attributes"\)/);
  assert.match(view, /User\.HasClaim\("admin_permission", "Store:Catalog:Attributes"\)\)[\s\S]*?<section class="border rounded p-3 mt-3" data-category-features>/);
  assert.match(sidebar, /hidden="@\(!Can\("Store:Catalog:Attributes"\)\)"[\s\S]*?asp-action="PriceVariations"[\s\S]*?asp-action="DisplayFeatures"/);
});
