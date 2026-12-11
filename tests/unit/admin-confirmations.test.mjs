import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import {chromium} from '@playwright/test';

const browserPath = [chromium.executablePath(), 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(existsSync);

test('modal record context remains readable on desktop and mobile', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div class="modal" dir="rtl"><div class="modal-dialog"><div class="modal-content"><div class="modal-header"><h2 class="modal-title">ثبت دستی پرداخت</h2></div><div class="modal-body"><p class="admin-modal-context">سفارش 20331، مبلغ قابل پرداخت ۱۰۶٬۰۴۰٬۰۰۰ تومان و شناسهٔ طولانی 12345678901234567890123456789012345678901234567890</p></div></div></div></div>');
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  for (const width of [375, 1440]) {
    await page.setViewportSize({width, height: 800});
    const context = await page.locator('.admin-modal-context').evaluate(element => ({width: element.getBoundingClientRect().width, scroll: element.scrollWidth, client: element.clientWidth, color: getComputedStyle(element).color, background: getComputedStyle(element).backgroundColor}));
    assert.ok(context.width > 0 && context.width <= width);
    assert.ok(context.scroll <= context.client);
    assert.notEqual(context.color, context.background);
  }
});

test('manual payment asks for confirmation before submitting', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  const view = readFileSync('Admin/Areas/Store/Views/Features/Orders.cshtml', 'utf8');
  const form = view.match(/<form data-manual-payment-form[\s\S]*?<\/form>/)[0];
  await page.setContent(form);
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/sweetalert/dist/sweetalert.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => {
    const form = document.querySelector('[data-manual-payment-form]');
    form.elements.idBank.add(new Option('بانک', '1')); form.elements.idBank.value = '1';
    form.elements.idRef.value = '123'; form.elements.idTransaction.value = '456'; form.elements.amount.value = '100'; form.elements.paidAt.value = '2026-12-11T12:00';
    window.submissions = 0; form.addEventListener('submit', event => { event.preventDefault(); window.submissions++; });
  });
  await page.locator('[data-manual-payment-form] button[type="submit"]').click();
  assert.match(await page.locator('.swal-text').textContent(), /پرداخت این سفارش/);
  await page.locator('.swal-button--cancel').click();
  assert.equal(await page.evaluate(() => window.submissions), 0);
  await page.locator('[data-manual-payment-form] button[type="submit"]').click();
  await page.locator('.swal-button--confirm').click();
  await page.waitForFunction(() => window.submissions === 1);
});

test('admin confirmations use Persian SweetAlert and preserve cancel and submit behavior', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<button id="delete" data-admin-confirm="این کالا حذف شود؟">حذف</button><form data-admin-confirm="اطلاعات ذخیره شود؟"><button type="submit">ذخیره</button></form>');
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/sweetalert/dist/sweetalert.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => {
    window.deleted = 0; window.saved = 0;
    document.querySelector('#delete').addEventListener('click', () => window.deleted++);
    document.querySelector('form').addEventListener('submit', event => { event.preventDefault(); window.saved++; });
  });
  await page.locator('#delete').click();
  assert.equal(await page.locator('.swal-title').textContent(), 'تأیید حذف');
  assert.equal(await page.locator('.swal-button--confirm').textContent(), 'بله، حذف شود');
  assert.equal(await page.locator('.swal-modal').evaluate(element => getComputedStyle(element).direction), 'rtl');
  await page.locator('.swal-button--cancel').click();
  assert.equal(await page.evaluate(() => window.deleted), 0);
  await page.locator('#delete').click();
  await page.locator('.swal-button--confirm').click();
  await page.waitForFunction(() => window.deleted === 1);
  await page.locator('form button').click();
  assert.equal(await page.locator('.swal-title').textContent(), 'تأیید ثبت');
  await page.locator('.swal-button--confirm').click();
  await page.waitForFunction(() => window.saved === 1);
  await page.evaluate(() => { window.AdminUI.confirm('این کد ذخیره شود و در صورت فعال‌بودن قابل استفاده شود؟'); });
  await page.locator('.swal-modal').waitFor({state: 'visible'});
  assert.equal(await page.locator('.swal-title').textContent(), 'تأیید ثبت');
  await page.locator('.swal-button--cancel').click();
  await page.evaluate(() => { window.AdminUI.confirm('کالا از انتشار خارج شود؟'); });
  await page.locator('.swal-modal').waitFor({state: 'visible'});
  assert.equal(await page.locator('.swal-icon--warning').count(), 1);
  await page.locator('.swal-button--cancel').click();
});

test('SweetAlert can receive focus above an open Bootstrap modal', {skip: !browserPath}, async t => {
  const browser = await chromium.launch({headless: true, executablePath: browserPath});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div class="modal" id="editor" tabindex="-1"><div class="modal-dialog"><div class="modal-content"><button id="remove" data-admin-confirm="حذف شود؟">حذف</button></div></div></div>');
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/lib/bootstrap/bootstrap.bundle.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/color_admin/assets/plugins/sweetalert/dist/sweetalert.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => new window.bootstrap.Modal(document.querySelector('#editor')).show());
  await page.locator('#remove').click();
  await page.locator('.swal-button--cancel').focus();
  assert.equal(await page.evaluate(() => document.activeElement.classList.contains('swal-button--cancel')), true);
  await page.locator('.swal-button--cancel').click();
  await page.waitForFunction(() => document.activeElement?.id === 'remove');
  assert.equal(await page.locator('#editor').evaluate(element => element.classList.contains('show')), true);
});
