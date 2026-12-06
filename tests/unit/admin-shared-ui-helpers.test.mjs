import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('admin table actions stay in one row with standalone buttons and forms', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 360, height: 700}});
  await page.setContent('<div id="content"><div class="admin-page"><div class="table-responsive" style="width:320px"><table class="table" data-admin-datatable><thead><tr><th>نام</th><th>عملیات</th></tr></thead><tbody><tr><td>نمونه</td><td><button class="btn">نمایش</button><button class="btn">ویرایش</button><form><button class="btn">حذف</button></form></td></tr></tbody></table></div></div></div>');
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  const positions = await page.locator('tbody button').evaluateAll(buttons => buttons.map(button => ({top: button.getBoundingClientRect().top, left: button.getBoundingClientRect().left, right: button.getBoundingClientRect().right})));
  assert.ok(positions.every(position => Math.abs(position.top - positions[0].top) < 1));
  assert.ok(positions.every(position => position.right > position.left));
});

test('shared admin helpers preserve text safety and status options', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div id="status"></div>');
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  const result = await page.evaluate(() => {
    const node = AdminUI.createElement('td', '<img src=x onerror=alert(1)>', 'cell');
    const status = document.querySelector('#status');
    AdminUI.setStatus(status, 'خطا', true, {compact: true, hideEmpty: true});
    const error = [status.textContent, status.classList.contains('text-danger'), status.classList.contains('text-muted'), status.classList.contains('small'), status.classList.contains('d-none')];
    AdminUI.setStatus(status, '', false, {compact: true, hideEmpty: true});
    const empty = [status.classList.contains('text-danger'), status.classList.contains('text-muted'), status.classList.contains('d-none')];
    AdminUI.setStatus(null, 'ignored');
    return {text: node.textContent, children: node.children.length, cls: node.className, error, empty};
  });
  assert.deepEqual(result, {text: '<img src=x onerror=alert(1)>', children: 0, cls: 'cell', error: ['خطا', true, false, true, false], empty: [false, true, true]});
});

test('contact messages render and report loading errors through shared helpers', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent(`<section data-admin-contact-messages data-api="/messages">
    <form data-contact-filter><select name="status"><option value="">همهٔ وضعیت‌ها</option></select></form><div data-contact-status></div><span data-contact-count></span>
    <div data-contact-empty></div><table><tbody data-contact-rows></tbody></table><div data-contact-pagination></div>
    <button data-contact-refresh></button></section>
    <div id="contact-message-modal"><div data-contact-sender></div><div data-contact-body></div><textarea data-contact-reply></textarea><div data-contact-reply-status></div><button data-contact-send-reply>ثبت پاسخ</button></div>`);
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.evaluate(() => { window.swal = async () => true; window.bootstrap = {Modal: {getOrCreateInstance: () => ({show: () => { window.modalOpened = true; }})}}; window.AdminUI = {...AdminUI, notify: () => {}, getJson: async (url, options) => {
    if (window.fail) throw Error('خطای آزمایشی');
    if (options?.method === 'PUT') { window.savedReply = {url, body: JSON.parse(options.body)}; return {message: 'پاسخ ثبت شد', emailSent: false}; }
    if (String(url).endsWith('/statuses')) return [{code: 'new', nameFa: 'جدید', nameEn: 'New'}];
    return {items: [{id: 1, createdAtUtc: '2026-11-21', name: '<نام>', phone: '123', subjectKey: 'other', message: 'متن پیام', status: 'new', statusName: 'جدید'}], total: 1, pageSize: 50};
  }}; });
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-contact-messages.js'});
  await page.evaluate(() => AdminContactMessages.initialize(document));
  await page.getByText('<نام>', {exact: true}).waitFor();
  assert.equal(await page.locator('[data-contact-rows] tr').count(), 1);
  assert.equal(await page.locator('[data-contact-rows] td').nth(5).textContent(), 'جدید');
  assert.equal(await page.locator('[data-contact-filter] option[value="new"]').textContent(), 'جدید');
  assert.equal(await page.locator('[data-contact-rows] td').nth(1).locator('*').count(), 0);
  await page.getByRole('button', {name: 'نمایش'}).click();
  assert.equal(await page.evaluate(() => window.modalOpened), true);
  assert.equal(await page.locator('[data-contact-body]').textContent(), 'متن پیام');
  await page.locator('[data-contact-reply]').fill('پاسخ آزمایشی');
  await page.locator('[data-contact-send-reply]').click();
  await page.getByText('پاسخ ثبت شد').waitFor();
  assert.deepEqual(await page.evaluate(() => window.savedReply), {url: '/messages/1/reply', body: {reply: 'پاسخ آزمایشی'}});
  assert.equal(await page.locator('[data-contact-reply-status]').textContent(), 'پاسخ ثبت شد');
  await page.evaluate(() => { window.fail = true; });
  await page.locator('[data-contact-refresh]').click();
  await page.getByText('خطای آزمایشی').waitFor();
  assert.equal(await page.locator('[data-contact-status]').evaluate(node => node.classList.contains('text-danger')), true);
});
