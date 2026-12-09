import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('long cart addresses stay inside the select on desktop and mobile', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  for (const width of [375, 1000]) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.setViewportSize({width, height: 700});
    await page.setContent(`<div dir="rtl" class="cart-address-section" style="width:${width - 40}px"><div class="address-picker"><div class="address-select-wrap"><select id="addressSelect"><option>بوشهر، خیابان آتش نشانی، کوچه ریحان، جنب مشاور املاک الف پلاک بسیار طولانی برای آزمایش آدرس</option></select><i></i></div><button>+</button></div></div>`);
    await page.addStyleTag({path: 'Shop/wwwroot/shop/vendor/select2/css/select2.min.css'});
    await page.addStyleTag({path: 'Shop/wwwroot/shop/css/core/select2.css'});
    await page.addStyleTag({path: 'Shop/wwwroot/shop/css/pages/checkout.css'});
    await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/jquery/jquery.min.js'});
    await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/jquery/jquery-migrate.min.js'});
    await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/select2/js/select2.min.js'});
    await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/select2/js/i18n/fa.js'});
    await page.addScriptTag({path: 'Shop/wwwroot/shop/js/core/selects.js'});
    assert.equal(await page.evaluate(() => typeof window.jQuery?.fn?.select2), 'function');
    assert.ok(await page.locator('.address-select-wrap > .select2-container').count(), errors.join('; '));
    const geometry = await page.locator('.address-select-wrap').evaluate(wrap => {
      const container = wrap.querySelector('.select2-container');
      const text = container.querySelector('.select2-selection__rendered');
      return {wrap: wrap.getBoundingClientRect().width, container: container.getBoundingClientRect().width, text: text.getBoundingClientRect().width, overflow: getComputedStyle(text).textOverflow};
    });
    assert.ok(geometry.container <= geometry.wrap + 1);
    assert.ok(geometry.text <= geometry.container);
    assert.equal(geometry.overflow, 'ellipsis');
    await page.locator('.select2-selection').click();
    assert.equal(await page.locator('.address-select-wrap .select2-dropdown').count(), 1);
    await page.close();
  }
});

test('a pending checkout can be recovered after reload with an empty cart', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/', route => route.fulfill({body: '', contentType: 'text/html'}));
  await page.goto('https://example.test/');
  await page.setContent(`<div class="cart-address-section"><select id="addressSelect"></select><div id="addressPreview"></div><p id="addressStatus"></p><button id="newAddress"></button></div>
    <div class="cart-payment-section"><input type="radio" name="paymentMethod" value="zarinpal"><p id="paymentMethodStatus"></p></div><div id="cartView"></div>
    <dialog id="addressDialog"></dialog><button id="closeAddress"></button><form id="addressForm"><label><input name="phone"></label><label><input name="postal"></label></form><div id="addressFormStatus"><i></i><span class="address-form-status-message"></span></div>`);
  await page.evaluate(() => {
    const request = {addressId: 42, paymentMethod: 'zarinpal', couponCode: null, requestId: '4c1e0101-b605-45d3-b936-4692c25bed58', items: [{productId: 1, variantId: null, quantity: 1, salesPlanId: 'regular', accessoryIds: []}]};
    window.sessionStorage.setItem('checkout-pending-v1', JSON.stringify({profileId: '1', request}));
    window.confirmFormSubmission = async () => true;
    window.HNUI = {
      ready: callback => callback(), mount: (_name, _root, callback) => callback(),
      storage: {get: () => '', hydrate() {}, remove() { throw new Error('stop navigation'); }},
      cart: {read: () => [], syncAccount: async () => { throw new Error('must not save again'); }, restoreAccountLines() { throw new Error('must not clear a different cart'); }},
      auth: {isLoggedIn: () => true}, setMessage(node, message) { if (node) node.textContent = message; }, setMessageType() {},
      api: {request: async (url, options) => {
        if (url === 'account/state') return {ok: true, json: async () => ({id: 1, addresses: []})};
        window.recoveredRequest = JSON.parse(options.body);
        return {ok: true, json: async () => ({id: 77, recovered: true})};
      }}
    };
  });
  await page.addScriptTag({path: 'Shop/wwwroot/shop/js/pages/checkout.js'});
  await page.getByRole('link', {name: 'پیگیری ثبت سفارش قبلی'}).click();
  await page.waitForFunction(() => document.querySelector('#paymentMethodStatus').textContent.includes('سفارش شمارهٔ 77 ثبت شد'));
  assert.equal(await page.evaluate(() => window.recoveredRequest.idRequest), '4c1e0101-b605-45d3-b936-4692c25bed58');
  assert.equal(await page.evaluate(() => sessionStorage.getItem('checkout-pending-v1')), null);
});

test('selecting an address enables checkout and sends the selected address', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.route('https://example.test/', route => route.fulfill({body: '', contentType: 'text/html'}));
  await page.goto('https://example.test/');
  await page.setContent(`<div class="cart-address-section" dir="rtl"><div class="address-select-wrap"><select id="addressSelect"></select></div><div id="addressPreview" hidden></div><p id="addressStatus"></p><button id="newAddress"></button></div>
    <div class="cart-payment-section"><input type="radio" name="paymentMethod" value="zarinpal"><p id="paymentMethodStatus"></p></div>
    <div id="cartView"><a class="cart-checkout-link" href="https://example.test/Checkout">پیش‌فاکتور</a></div>
    <dialog id="addressDialog"></dialog><button id="closeAddress"></button><form id="addressForm"><label><input name="phone"></label><label><input name="postal"></label></form><div id="addressFormStatus"><i></i><span class="address-form-status-message"></span></div>`);
  await page.evaluate(() => {
    const addresses = [{id: '42', title: 'خانه', recipient: 'مشتری', phone: '09120000000', province: 'تهران', city: 'تهران', street: 'خیابان اول', postal: '1234567890'}];
    window.confirmCheckout = false;
    window.confirmFormSubmission = async options => { window.confirmOptions = options; return window.confirmCheckout; };
    window.HNUI = {
      ready: callback => callback(), mount: (_name, _root, callback) => callback(),
      storage: {get: key => key === 'hn-delivery-addresses' ? JSON.stringify(addresses) : '', hydrate() {}, remove() {}},
      cart: {read: () => [{id: '1', quantity: 1, price: 100}], syncAccount: async () => { window.cartSaves = (window.cartSaves || 0) + 1; return {ok: true, json: async () => ({})}; }, restoreAccountLines() { if (window.checkoutScenario === 'cleanup') throw new Error('storage unavailable'); }},
      auth: {isLoggedIn: () => true}, setMessage(node, message) { if (node) node.textContent = message; }, setMessageType() {},
      api: {request: async (url, options) => {
        if (url === 'account/state') return {ok: true, json: async () => ({id: 1, addresses})};
        if (url === 'account/cart') return {ok: true, json: async () => ({})};
        window.checkoutSubmission = JSON.parse(options.body);
        if (window.checkoutScenario === 'network') throw new Error('connection lost');
        if (window.checkoutScenario === 'server') return {ok: false, status: 500, json: async () => ({})};
        if (window.checkoutScenario === 'invalid') return {ok: true, status: 200, json: async () => ({})};
        if (window.checkoutScenario === 'cleanup') return {ok: true, status: 200, json: async () => ({id: 77})};
        return {ok: false, status: 409, json: async () => ({code: 'insufficient-stock'})};
      }}
    };
  });
  await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/jquery/jquery.min.js'});
  await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/jquery/jquery-migrate.min.js'});
  await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/select2/js/select2.min.js'});
  await page.addScriptTag({path: 'Shop/wwwroot/shop/vendor/select2/js/i18n/fa.js'});
  await page.addScriptTag({path: 'Shop/wwwroot/shop/js/core/selects.js'});
  await page.addScriptTag({path: 'Shop/wwwroot/shop/js/pages/checkout.js'});
  assert.equal(await page.locator('.cart-checkout-link').getAttribute('aria-disabled'), 'true');
  await page.locator('.select2-selection').click();
  await page.getByRole('option', {name: /خانه/}).click();
  assert.equal(await page.locator('.cart-checkout-link').getAttribute('aria-disabled'), 'false');
  assert.match(await page.locator('#addressPreview').innerText(), /خیابان اول/);
  await page.locator('.cart-checkout-link').click();
  assert.match(await page.evaluate(() => window.confirmOptions.message), /قابل ویرایش نیستند/);
  assert.equal(await page.evaluate(() => window.checkoutSubmission), undefined);
  assert.equal(await page.locator('.cart-checkout-link').getAttribute('aria-disabled'), 'false');
  await page.evaluate(() => { window.confirmCheckout = true; });
  await page.locator('.cart-checkout-link').click();
  await page.waitForFunction(() => window.checkoutSubmission);
  const submission = await page.evaluate(() => window.checkoutSubmission);
  assert.deepEqual({...submission, idRequest: 'uuid'}, {addressId: 42, paymentMethod: 'zarinpal', couponCode: null, idRequest: 'uuid', items: [{productId: 1, variantId: null, quantity: 1, salesPlanId: 'regular', accessoryIds: []}]});
  assert.match(submission.idRequest, /^[0-9a-f-]{36}$/);
  await page.waitForFunction(() => document.querySelector('#paymentMethodStatus').textContent.includes('موجودی کافی'));
  assert.equal(await page.locator('.cart-checkout-link').getAttribute('aria-disabled'), 'false');
  let retryId;
  let savesAfterNetwork;
  for (const scenario of ['network', 'server', 'invalid']) {
    await page.evaluate(value => { window.checkoutScenario = value; document.querySelector('#paymentMethodStatus').textContent = ''; }, scenario);
    await page.locator('.cart-checkout-link').click();
    await page.waitForFunction(() => document.querySelector('#paymentMethodStatus').textContent.includes('نتیجهٔ ثبت سفارش مشخص نیست'));
    assert.match(await page.locator('#paymentMethodStatus').innerText(), /پیش از تلاش دوباره.*سفارش/);
    assert.equal(await page.getByRole('link', {name: 'مشاهدهٔ سفارش‌های من'}).getAttribute('href'), 'Profile/Orders');
    assert.equal(await page.locator('.cart-checkout-link').getAttribute('aria-disabled'), 'false');
    const state = await page.evaluate(() => ({id: window.checkoutSubmission.idRequest, saves: window.cartSaves}));
    retryId ??= state.id;
    savesAfterNetwork ??= state.saves;
    assert.equal(state.id, retryId);
    assert.equal(state.saves, savesAfterNetwork);
  }
  await page.evaluate(() => { window.checkoutScenario = 'cleanup'; document.querySelector('#paymentMethodStatus').textContent = ''; });
  await page.locator('.cart-checkout-link').click();
  await page.waitForFunction(() => document.querySelector('#paymentMethodStatus').textContent.includes('سفارش شمارهٔ 77 ثبت شد'));
  assert.equal(await page.getByRole('link', {name: 'مشاهدهٔ سفارش‌های من'}).getAttribute('href'), 'Profile/Orders');
});
