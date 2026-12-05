import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('user updates serialize the last full-access administrator check', () => {
  const data = readFileSync('Data/Infrastructure/Admin/AdminUsersDataService.cs', 'utf8');
  const saveUser = data.slice(data.indexOf('Task<AdminOperationResult> SaveUser('), data.indexOf('Task<AdminOperationResult> SaveRole('));
  assert.match(saveUser, /BeginTransactionAsync\(cancellationToken\)[\s\S]*?FROM \[Admin\]\.\[Role\] WITH \(UPDLOCK, HOLDLOCK\)[\s\S]*?targetHasFullAccess[\s\S]*?SaveChangesAsync\(cancellationToken\)[\s\S]*?transaction\.CommitAsync\(cancellationToken\)/);
});

test('the admin landing page is available only to authenticated users and respects feature grants', () => {
  const auth = readFileSync('Admin/Security/AdminAuthentication.cs', 'utf8');
  const home = readFileSync('Admin/Areas/Admin/Views/Home/Index.cshtml', 'utf8');
  const sidebar = readFileSync('Admin/Views/Shared/_AdminSidebar.cshtml', 'utf8');
  assert.match(auth, /User\.Identity\?\.IsAuthenticated == true[\s\S]*?string\.Equals\(area, "Admin"[\s\S]*?string\.Equals\(controller, "Home"[\s\S]*?string\.Equals\(action, "Index"[\s\S]*?return Task\.CompletedTask/);
  assert.match(home, /Can\("Store:Catalog:Categories"\)[\s\S]*?asp-action="Categories"/);
  assert.match(home, /Can\("Store:Catalog:Attributes"\)[\s\S]*?asp-action="DisplayFeatures"/);
  assert.match(sidebar, /User\.Identity\?\.IsAuthenticated != true/);
});

test('catalog list API uses the matching page permission for known sections', () => {
  const auth = readFileSync('Admin/Security/AdminAuthentication.cs', 'utf8');
  const mapping = auth.match(/string\.Equals\(action, "GetSection"[\s\S]*?string required = AdminAuthentication\.RoutePermission/)[0];
  for (const [section, action] of [['products', 'Products'], ['categories', 'Categories'], ['brands', 'Brands'], ['attributes', 'Attributes']]) {
    assert.ok(mapping.includes(`"${section}" => "${action}"`));
  }
  assert.match(mapping, /_ => null/);
  assert.match(mapping, /if \(catalogAction is not null\)[\s\S]*?controller = "Catalog";[\s\S]*?action = catalogAction;/);
});

test('warehouse definitions API maps to its registered permissions', () => {
  const auth = readFileSync('Admin/Security/AdminAuthentication.cs', 'utf8');
  const mapping = auth.match(/string\.Equals\(controller, "WarehouseDefinitionsApi"[\s\S]*?feature = null;/)[0];
  assert.match(mapping, /controller = "DefinitionsApi";/);
  assert.match(mapping, /"GetVariantNames" or "GetVariantOptions" => "Get"/);
  assert.match(mapping, /"CreateVariantName" => "Create"/);
  assert.match(mapping, /"UpdateVariantName" or "ActivateVariantName" or "ActivateVariant" => "Save"/);
});

test('warehouse definition operations require their own page permission', () => {
  const data = readFileSync('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs', 'utf8');
  for (const method of ['Get', 'Create', 'Save', 'Deactivate']) {
    const body = data.slice(data.indexOf(`Task<AdminOperationResult> ${method}(`));
    assert.match(body.slice(0, 500), /CanAccessSection\(section\)/);
  }
  const sectionAccess = data.slice(data.indexOf('private bool CanAccessSection('), data.indexOf('private bool CanAccessVariantNames('));
  assert.match(sectionAccess, /"unit-groups"[\s\S]*?"units"/);
  assert.match(sectionAccess, /"references", "product-units", "variants", "warehouses"/);
  assert.match(sectionAccess, /Warehouse:Features:Index:/);
});

test('permission tree preserves explicit parent grants and sends only permission changes', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div data-admin-users data-admin-users-page="permissions" data-api="/api/admin/users"><div data-users-status></div><select data-role-select></select><button data-role-save>save</button><div data-permission-tree></div></div>');
  await page.evaluate(() => {
    window.payloads = [];
    window.AdminUI = {
      notify() {},
      formatDateTime: value => value || '—',
      async getJson(_url, options) {
        if (options.method === 'PUT') { window.payloads.push(JSON.parse(options.body)); return {message: 'ok'}; }
        return {
          roles: [{id: 1, roleKey: 'test', name: 'role', isActive: true, permissionIds: [2, 3]}],
          permissions: [
            {id: 1, permissionKey: 'parent', name: 'parent', parentKey: null},
            {id: 2, permissionKey: 'child-a', name: 'a', parentKey: 'parent'},
            {id: 3, permissionKey: 'child-b', name: 'b', parentKey: 'parent'},
          ]
        };
      }
    };
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-users.js'});
  await page.evaluate(() => window.AdminUsers.initialize(document));
  const parent = page.locator('input[value="1"]');
  await parent.waitFor();
  assert.equal(await page.locator('[data-permission-tree] small').count(), 0);
  assert.equal(await parent.isChecked(), false);
  assert.equal(await parent.evaluate(input => input.indeterminate), true);
  await page.locator('[data-role-save]').click();
  await page.waitForFunction(() => window.payloads.length === 1);
  assert.deepEqual(await page.evaluate(() => window.payloads[0]), {permissionIds: [2, 3]});
  await parent.waitFor();
  await parent.check();
  await page.locator('.admin-permission-toggle').click();
  await page.locator('input[value="2"]').uncheck();
  assert.equal(await parent.isChecked(), false);
  assert.equal(await parent.evaluate(input => input.indeterminate), true);
});

test('role modals outside the page create and edit roles', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div data-admin-users data-admin-users-page="roles" data-api="/api/admin/users"><div data-users-status></div><table data-admin-datatable><tbody data-role-rows></tbody></table></div><div id="admin-role-create-modal"><form data-role-create-form><input name="roleKey"><input name="name"><button type="submit">create</button></form></div><div id="admin-role-edit-modal"><form data-role-edit-form><input name="id"><input name="name"><input type="checkbox" name="isActive"><button type="submit">save</button></form></div>');
  await page.evaluate(() => {
    window.requests = [];
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}, hide() {}})}};
    window.AdminUI = {notify() {}, destroyDataTable() {}, refreshDataTable() {}, async getJson(url, options) {
      if (options.method !== 'GET') { window.requests.push({url, method: options.method, body: JSON.parse(options.body)}); return {message: 'ok'}; }
      return {roles: [{id: 1, roleKey: 'test', name: 'old', isActive: true, userCount: 0}], users: []};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-users.js'});
  await page.evaluate(() => window.AdminUsers.initialize(document));
  await page.locator('[data-role-edit]').waitFor();
  await page.locator('[data-role-create-form] [name="roleKey"]').fill('new.role');
  await page.locator('[data-role-create-form] [name="name"]').fill('New role');
  await page.locator('[data-role-create-form] button').click();
  await page.waitForFunction(() => window.requests.length === 1);
  assert.deepEqual(await page.evaluate(() => window.requests[0]), {url: '/api/admin/users/roles', method: 'POST', body: {roleKey: 'new.role', name: 'New role'}});
  await page.locator('[data-role-edit]').click();
  assert.equal(await page.locator('[data-role-edit-form] [name="name"]').inputValue(), 'old');
  await page.locator('[data-role-edit-form] [name="name"]').fill('Updated');
  await page.locator('[data-role-edit-form] button').click();
  await page.waitForFunction(() => window.requests.length === 2);
  assert.deepEqual(await page.evaluate(() => window.requests[1]), {url: '/api/admin/users/roles/1?section=roles', method: 'PUT', body: {name: 'Updated', isActive: true}});
});

test('user form outside the page submits to the user API', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div data-admin-users data-admin-users-page="users" data-api="/api/admin/users"><div data-users-status></div><button data-user-create>create</button><table data-admin-datatable><tbody data-users-rows></tbody></table></div><div id="admin-user-modal"><form data-user-form><input name="id"><input name="userName"><input name="displayName"><input name="password"><input type="checkbox" name="isActive" checked><button type="submit">save</button></form></div>');
  await page.evaluate(() => {
    window.requests = [];
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}, hide() {}})}};
    window.AdminUI = {notify() {}, destroyDataTable() {}, refreshDataTable() {}, formatDateTime: value => value || '—', async getJson(url, options) {
      if (options.method !== 'GET') { window.requests.push({url, method: options.method, body: JSON.parse(options.body)}); return {message: 'ok'}; }
      return {roles: [], users: [], warehouses: []};
    }};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-users.js'});
  await page.evaluate(() => window.AdminUsers.initialize(document));
  await page.locator('[data-user-form] [name="userName"]').fill('test');
  await page.locator('[data-user-form] [name="displayName"]').fill('Test');
  await page.locator('[data-user-form] [name="password"]').fill('test-password');
  await page.locator('[data-user-form] button').click();
  await page.waitForFunction(() => window.requests.length === 1);
  assert.deepEqual(await page.evaluate(() => window.requests[0]), {url: '/api/admin/users', method: 'POST', body: {id: null, userName: 'test', displayName: 'Test', password: 'test-password', isActive: true, roleIds: [], warehouseIds: []}});
});
