import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('offer save buttons stay aligned when other actions are absent', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 1100, height: 700}});
  await page.route('https://example.test/**', route => route.request().url().includes('/product-offers')
    ? route.fulfill({json: {items: [
      {productId: 1, productName: 'الف', productCode: '1', salesPlanId: 'sale', salesPlanName: 'طرح', priceAmount: 100},
      {productId: 2, productName: 'ب', productCode: '2', salesPlanId: 'sale', salesPlanName: 'طرح', priceAmount: null}
    ], total: 2, page: 1}})
    : route.request().url().includes('/price-plans') ? route.fulfill({json: []}) : route.fulfill({contentType: 'text/html', body: ''}));
  await page.goto('https://example.test/');
  await page.setContent('<div id="content" dir="rtl" data-store-variant-prices data-api="/api/prices" data-can-edit="true"><form data-offer-filter><select name="salesPlanId" data-offer-plan-filter></select></form><button data-offer-refresh></button><span data-offer-count></span><div data-offer-status></div><table class="table" style="width:100%"><tbody data-offer-rows></tbody></table></div>');
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-sales-plans.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-variant-prices.js'});
  await page.evaluate(() => window.AdminVariantPrices.initialize(document));
  await page.waitForFunction(() => document.querySelectorAll('[data-offer-rows] tr').length === 2 && document.querySelectorAll('.admin-pricing-row-actions.admin-row-actions').length === 2);
  const buttons = page.locator('.admin-pricing-row-actions button:first-child');
  const first = await buttons.nth(0).boundingBox(), second = await buttons.nth(1).boundingBox();
  assert.ok(Math.abs(first.x - second.x) < 1);
});

test('product picker searches by code, keeps multiple selections and resets', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const searches = [];
  await page.route('https://example.test/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname === '/api/prices/products') {
      searches.push(url.searchParams.get('q'));
      return route.fulfill({json: {items: [{id: 12, name: 'کالای اول', code: '123'}, {id: 34, name: 'کالای دوم', code: '456'}], more: false}});
    }
    return route.fulfill({contentType: 'text/html', body: ''});
  });
  await page.goto('https://example.test/');
  await page.setContent('<div data-store-variant-prices data-api="/api/prices"><form><select name="productIds" multiple data-product-filter></select><button type="reset">پاک‌کردن</button></form></div>');
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/js/vendor.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/select2/dist/js/select2.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-selects.js'});
  await page.locator('.select2-selection').click();
  await page.locator('.select2-search__field').last().fill('123');
  await page.waitForResponse(response => new URL(response.url()).searchParams.get('q') === '123');
  await page.getByRole('option', {name: /کالای اول/}).click();
  await page.getByRole('option', {name: /کالای دوم/}).click();
  assert.deepEqual(await page.locator('select').evaluate(select => [...select.selectedOptions].map(option => option.value)), ['12', '34']);
  assert.ok(searches.includes('123'));
  assert.equal(await page.locator('.admin-product-filter-option input:checked').count(), 2);
  await page.locator('button[type=reset]').click();
  await page.waitForFunction(() => document.querySelector('select').selectedOptions.length === 0);
});

test('offer plan and history filters send their values and reject reversed dates', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  await page.route('https://example.test/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/prices/')) {
      requests.push(url);
      return route.fulfill({json: url.pathname.endsWith('price-plans') ? [{id: 7, displayName: 'طرح ویژه'}] : url.pathname.endsWith('price-history')
        ? [{id: 3, idProduct: 1, productName: 'کالای تست', priceAmount: 12000, createdAtUtc: '2024-03-20T12:00:00Z'}]
        : {items: [], total: 0, page: 1}});
    }
    return route.fulfill({contentType: 'text/html', body: ''});
  });
  await page.goto('https://example.test/');
  await page.setContent(`<div data-store-variant-prices data-api="/api/prices" data-can-edit="true">
    <form data-offer-filter><select name="salesPlanId" data-offer-plan-filter><option value="">همهٔ طرح‌ها</option></select></form>
    <button data-offer-refresh></button><span data-offer-count></span><div data-offer-status></div><table><tbody data-offer-rows></tbody></table>
    <form data-history-filter><input name="q"><select name="productIds" multiple><option value="12" selected>الف</option><option value="34" selected>ب</option></select><input name="from" type="date"><input name="to" type="date"><button>اعمال</button></form>
    <button data-price-history-refresh></button><div data-price-history-status></div><table><tbody data-price-history-rows></tbody></table>
  </div>`);
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-variant-prices.js'});
  await page.evaluate(() => window.AdminVariantPrices.initialize(document));
  await page.waitForFunction(() => document.querySelector('[data-price-history-rows]')?.textContent.includes('کالای تست'));
  await page.waitForSelector('[data-offer-plan-filter] option[value="7"]', {state: 'attached'});
  await Promise.all([page.waitForResponse(response => new URL(response.url()).searchParams.get('salesPlanId') === '7'), page.locator('[data-offer-plan-filter]').selectOption('7')]);
  const form = page.locator('[data-history-filter]');
  await form.locator('[name=q]').fill('کالا');
  await form.locator('[name=from]').fill('2024-03-20');
  await form.locator('[name=to]').fill('2024-03-21');
  await form.locator('button').click();
  await page.waitForFunction(() => document.querySelector('[data-price-history-status]')?.textContent.includes('نسخه'));
  const history = requests.filter(url => url.pathname.endsWith('price-history')).at(-1);
  const offers = requests.filter(url => url.pathname.endsWith('product-offers')).at(-1);
  assert.equal(offers.searchParams.get('salesPlanId'), '7');
  assert.equal(offers.searchParams.get('from'), null);
  assert.equal(offers.searchParams.get('q'), null);
  assert.equal(history.searchParams.get('q'), 'کالا');
  assert.deepEqual(history.searchParams.getAll('productIds'), ['12', '34']);
  assert.equal(history.searchParams.get('from'), '2024-03-20');
  assert.equal(history.searchParams.get('to'), '2024-03-21');
  const count = requests.length;
  await page.locator('[data-history-filter] [name=from]').fill('2024-03-22');
  await page.locator('[data-history-filter] button').click();
  assert.match(await page.locator('[data-price-history-status]').textContent(), /تاریخ شروع/);
  assert.equal(requests.length, count);
});

test('plan and variant filters send product and dates to their endpoints', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const requests = [];
  await page.route('https://example.test/**', route => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith('/api/prices')) {
      requests.push(url);
      return route.fulfill({json: url.pathname.endsWith('/plans') ? [] : {items: [], total: 0, page: 1}});
    }
    return route.fulfill({contentType: 'text/html', body: ''});
  });
  await page.goto('https://example.test/');
  await page.setContent(`<div data-store-variant-prices data-api="/api/prices" data-can-edit="true">
    <form data-plan-filter><input name="q"><input name="from" type="date"><input name="to" type="date"><button>اعمال</button></form>
    <form data-plan-create><button></button></form>
    <span data-plan-count></span><div data-plan-list></div><span data-plan-status></span>
    <form data-plan-settings><select name="id"></select><span data-plan-selection></span><fieldset data-plan-fields><input name="code"><input name="displayName"><input name="planType"><input name="startsAtUtc"><input name="endsAtUtc"><input name="label"><input name="showCountdown" type="checkbox"><button type="button" data-plan-details-save></button><button type="button" data-plan-delete></button><button type="button" data-plan-publish></button><button type="button" data-plan-unpublish></button><button type="submit"></button></fieldset></form>
    <form data-price-filter><input name="q"><select name="productIds" multiple><option value="12" selected>الف</option><option value="34" selected>ب</option></select><input name="from" type="date"><input name="to" type="date"><button>اعمال</button></form>
    <span data-price-count></span><div data-price-status></div><table><tbody data-price-rows></tbody></table>
  </div>`);
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-variant-prices.js'});
  await page.evaluate(() => window.AdminVariantPrices.initialize(document));
  await page.waitForFunction(() => document.querySelector('[data-plan-status]').textContent.includes('یافت نشد'));
  for (const selector of ['[data-plan-filter]', '[data-price-filter]']) {
    const form = page.locator(selector);
    await form.locator('[name=q]').fill('123');
    await form.locator('[name=from]').fill('2024-03-20');
    await form.locator('[name=to]').fill('2024-03-21');
    await form.locator('button').click();
  }
  await page.waitForFunction(() => document.querySelector('[data-price-status]').textContent.includes('پیدا نشد'));
  for (const path of ['/api/prices/plans', '/api/prices']) {
    const url = requests.filter(item => item.pathname === path).at(-1);
    assert.equal(url.searchParams.get('q'), '123');
    if (path === '/api/prices') {
      assert.deepEqual(url.searchParams.getAll('productIds'), ['12', '34']);
      assert.equal(url.searchParams.get('all'), 'true');
      assert.equal(url.searchParams.has('page'), false);
    }
    assert.equal(url.searchParams.get('from'), '2024-03-20');
    assert.equal(url.searchParams.get('to'), '2024-03-21');
  }
});

test('plan grid opens the selected plan in the editor modal', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/**', route => route.fulfill({json: [
    {id: 1, displayName: 'طرح اول', code: 'one', planType: 'special', isActive: false},
    {id: 2, displayName: 'طرح دوم', code: 'two', planType: 'special', isActive: true}
  ]}));
  await page.goto('https://example.test/');
  await page.setContent(`<div data-store-variant-prices data-api="/api/prices" data-can-edit="true">
    <form data-plan-filter></form><form data-plan-create><button type="submit"></button></form>
    <span data-plan-count></span><table><tbody data-plan-list></tbody></table><span data-plan-status></span>
    <div id="plan-settings-modal"><form data-plan-settings><select name="id"></select><span data-plan-selection></span><span data-plan-publication></span><fieldset data-plan-fields>
    <input name="code"><input name="displayName"><input name="planType"><input name="startsAtUtc"><input name="endsAtUtc"><input name="label"><input name="showCountdown" type="checkbox">
    <button type="button" data-plan-details-save></button><button type="button" data-plan-delete></button><button type="button" data-plan-publish></button><button type="button" data-plan-unpublish></button><button type="submit"></button></fieldset></form></div></div>`);
  await page.evaluate(() => { window.bootstrap = {Modal: {getOrCreateInstance: element => ({show: () => { element.dataset.open = 'true'; }})}}; });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-variant-prices.js'});
  await page.evaluate(() => window.AdminVariantPrices.initialize(document));
  await page.getByRole('button', {name: 'ویرایش طرح دوم'}).click();
  assert.equal(await page.locator('#plan-settings-modal').getAttribute('data-open'), 'true');
  assert.equal(await page.locator('[data-plan-settings] [name=code]').inputValue(), 'two');
  assert.match(await page.locator('[data-plan-publication]').textContent(), /منتشرشده/);
});
