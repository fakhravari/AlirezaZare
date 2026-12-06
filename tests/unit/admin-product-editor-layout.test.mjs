import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('product creation and editor keep requested rows after the shared modal setup', {skip: !existsSync(chromium.executablePath())}, async t => {
  const markup = readFileSync('Admin/Areas/Store/Views/Catalog/Index.cshtml', 'utf8');
  const createModal = markup.slice(markup.indexOf('<div class="modal fade" id="product-create-modal"'), markup.indexOf('<div class="modal fade" id="product-accessories-modal"'));
  const editModal = markup.slice(markup.indexOf('<div class="modal fade" id="product-editor-modal"'), markup.indexOf('<div class="modal fade" id="product-benefits-modal"'));
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<div dir="rtl">${createModal}${editModal}</div>`);
  await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/vendor.min.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => {
    for (const id of ['product-create-modal', 'product-editor-modal']) {
      const modal = document.getElementById(id);
      modal.style.display = 'block';
      modal.dispatchEvent(new Event('show.bs.modal', {bubbles: true}));
    }
  });
  for (const width of [900, 1440, 375]) {
    await page.setViewportSize({width, height: 900});
    for (const id of ['product-create-modal', 'product-editor-modal']) {
      const positions = await page.evaluate(id => Object.fromEntries(['name', 'english', 'unit', 'category', 'brand', 'price', 'discount'].map(key => [key, document.querySelector(`#${id} .admin-product-${key}`).getBoundingClientRect().top])), id);
      if (width >= 768) {
        assert.equal(positions.name, positions.english);
        assert.equal(positions.name, positions.unit);
        assert.equal(positions.category, positions.brand);
        assert.equal(positions.price, positions.discount);
        assert.ok(positions.name < positions.category && positions.category < positions.price);
        const widths = await page.evaluate(id => Object.fromEntries(['name', 'english', 'unit', 'category', 'brand'].map(key => [key, document.querySelector(`#${id} .admin-product-${key}`).getBoundingClientRect().width])), id);
        assert.ok(widths.name > widths.unit && widths.english > widths.unit);
        assert.ok(widths.category > widths.brand);
      } else {
        assert.ok(positions.name < positions.english && positions.english < positions.unit && positions.unit < positions.category && positions.category < positions.brand && positions.brand < positions.price && positions.price < positions.discount);
      }
    }
  }
  assert.equal(await page.locator('#product-edit-english').evaluate(input => getComputedStyle(input).direction), 'ltr');
  assert.doesNotMatch(await page.locator('#product-editor-modal .modal-body').innerText(), /تکمیل همهٔ فیلدها الزامی است|\?/);
  assert.equal(await page.locator('#product-edit-name').getAttribute('required'), '');
});

test('product create opens and edit checks the saved final price', {skip: !existsSync(chromium.executablePath())}, async t => {
  const markup = readFileSync('Admin/Areas/Store/Views/Catalog/Index.cshtml', 'utf8');
  const createModal = markup.slice(markup.indexOf('<div class="modal fade" id="product-create-modal"'), markup.indexOf('<div class="modal fade" id="product-accessories-modal"'));
  const editModal = markup.slice(markup.indexOf('<div class="modal fade" id="product-editor-modal"'), markup.indexOf('<div class="modal fade" id="product-benefits-modal"'));
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<button data-product-create>create</button><div data-admin-section="products"><button data-product-edit="0">edit</button></div>${createModal}${editModal}`);
  await page.evaluate(() => {
    document.querySelector('[data-admin-section="products"]').__adminRows = [{id: 1}];
    window.AdminUI = {
      getJson: async url => url.endsWith('create-options') ? {brands: [], categories: [], units: []} : {product: {id: 1, code: 'p1', name: 'کالا', priceAmount: 1000, discountPercent: 10, finalPriceAmount: 850}, brands: [], categories: [], units: [], unitConversions: [], hasVouchers: false},
      priceValue: input => Number(input.value.replace(/,/g, '')),
      setPriceValue: (input, value) => { input.value = String(value); },
      formatNumber: value => String(value),
      notify: message => { window.testError = message; }
    };
    window.bootstrap = {Modal: {getOrCreateInstance: modal => ({show: () => { modal.dataset.opened = 'true'; }})}};
  });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-data.js'});
  await page.locator('[data-product-create]').click();
  await page.waitForFunction(() => document.querySelector('#product-create-modal').dataset.opened === 'true' || window.testError);
  assert.equal(await page.evaluate(() => window.testError), undefined);
  assert.equal(await page.locator('#product-create-modal').getAttribute('data-opened'), 'true');
  await page.locator('[data-product-edit]').click();
  await page.waitForFunction(() => document.querySelector('#product-editor-modal').dataset.opened === 'true' || window.testError);
  assert.equal(await page.evaluate(() => window.testError), undefined);
  assert.equal(await page.locator('#product-edit-final-price').inputValue(), '850');
  assert.match(await page.locator('#product-edit-price-check').innerText(), /مطابقت ندارد/);
});
