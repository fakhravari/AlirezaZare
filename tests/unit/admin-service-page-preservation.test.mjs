import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('service page section edit preserves publication in the submitted data', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-service-pages data-api="/api/pages"><select data-service-page-filter></select><div data-service-page-status></div><table data-admin-datatable><thead><tr></tr></thead><tbody data-service-page-rows></tbody></table><button data-service-section-create></button></div><form data-service-page-editor data-service-page-edit-mode="section" data-service-edit-section-key="hidden"><input name="pageKey" value="about"><input name="title" value="About"><input name="description"><input type="checkbox" name="isPublished" checked><div data-service-section><input data-section-heading value="Edited"><textarea data-section-body>Body</textarea></div><button type="submit">Save</button></form>`);
  await page.evaluate(() => {
    const root = document.querySelector('[data-service-pages]');
    root.__servicePageSelectedKey = 'about';
    const form = document.querySelector('[data-service-page-editor]');
    form.dataset.servicePageContextKey = 'about';
    form.__servicePageDetail = {sections: [{sectionKey: 'hidden', heading: 'Old', body: 'Body', isPublished: false}]};
    window.AdminUI = {getJson: async (url, options) => { if (options?.method === 'PUT') window.savedSection = JSON.parse(options.body).sections[0]; return []; }, notify() {}, destroyDataTable() {}, refreshDataTable() {}, formatNumber: String};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.locator('[data-service-page-editor]').evaluate(form => form.requestSubmit());
  await page.waitForFunction(() => window.savedSection);
  assert.deepEqual(await page.evaluate(() => window.savedSection), {sectionKey: 'hidden', heading: 'Edited', body: 'Body', isPublished: false});
});

test('service page and section editors load and submit their edited sections', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div data-service-pages data-api="/api/pages"><select data-service-page-filter></select><div data-service-page-status></div><table data-admin-datatable><thead><tr></tr></thead><tbody data-service-page-rows></tbody></table><button data-service-section-create></button><button data-service-page-edit="about">Page</button><button data-service-page-key="about" data-service-section-edit="hidden">Section</button></div><div id="service-page-editor-modal"><span data-service-page-editor-title></span><span data-service-page-editor-hint></span><form data-service-page-editor><input name="pageKey"><input name="title"><input name="description"><input type="checkbox" name="isPublished"><div data-service-sections></div><button type="submit">Save</button></form></div>`);
  await page.evaluate(() => {
    document.querySelector('[data-service-pages]').__servicePageRows = [{pageKey: 'about', routePath: '/about'}];
    window.fixture = {title: 'About', isPublished: true, sections: [{sectionKey: 'hidden', heading: 'Old', body: 'Body', isPublished: false}, {sectionKey: 'other', heading: 'Other', body: 'Other body', isPublished: true}]};
    window.AdminUI = {getJson: async (url, options) => { if (options?.method === 'PUT') { window.saved = JSON.parse(options.body); return {}; } return url === '/api/pages' ? [] : structuredClone(window.fixture); }, notify() {}, destroyDataTable() {}, refreshDataTable() {}, formatNumber: String};
    window.bootstrap = {Modal: {getOrCreateInstance: () => ({show() {}}), getInstance: () => ({hide() {}})}};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  for (const selector of ['[data-service-page-edit]', '[data-service-section-edit]']) {
    await page.locator(selector).click();
    await page.locator('[data-section-heading]').first().fill('Changed');
    await page.locator('[data-service-page-editor]').evaluate(form => form.requestSubmit());
    await page.waitForFunction(() => window.saved?.sections[0].heading === 'Changed');
    const sections = await page.evaluate(() => window.saved.sections);
    assert.equal(sections.length, 2);
    assert.equal(sections[0].isPublished, false);
    assert.equal(sections[1].heading, 'Other');
    await page.evaluate(() => { window.saved = null; });
  }
});

test('service page saves existing sections in place and persists publication state', () => {
  const controller = readFileSync('Admin/Areas/Store/Controllers/Api/StoreServicePagesAdminApiController.cs', 'utf8');
  const data = readFileSync('Data/Infrastructure/Store/StoreContentAdminData.cs', 'utf8');
  const context = readFileSync('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const mapping = context.split('modelBuilder.Entity<StoreContentPageSection>')[1].split('modelBuilder.Entity<')[0];
  assert.match(controller, /section\.Body!\.Trim\(\), section\.IsPublished/);
  assert.match(data, /existingSections\.TryGetValue\(section\.SectionKey, out var entity\)/);
  assert.match(data, /entity\.IsPublished = section\.Published;/);
  assert.doesNotMatch(data, /page\.Sections\.Clear\(\)/);
  assert.match(mapping, /entity\.Property\(e => e\.IsPublished\)\s*\.HasColumnType\("bit"\)\s*\.HasDefaultValueSql\("\(\(1\)\)"\)\s*\.ValueGeneratedNever\(\)/);
});
