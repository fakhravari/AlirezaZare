import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('Persian date filters select Gregorian values and reset both controls', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage({viewport: {width: 375, height: 800}});
  await page.setContent('<form class="admin-filter-bar"><label for="from">From</label><input id="from" type="date" name="from"><button type="reset">Reset</button><button type="button" id="outside" style="position:fixed;bottom:5px;left:5px">Outside</button></form>');
  await page.evaluate(() => { window.submitted = []; document.querySelector('form').addEventListener('submit', event => { event.preventDefault(); window.submitted.push(event.target.elements.from.value); }); });
  await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/vendor.min.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/lib/persian-datetimepicker/mds.bs.datetimepicker.style.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/css/admin-ui.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/lib/bootstrap/bootstrap.bundle.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/lib/persian-datetimepicker/mds.bs.datetimepicker.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-ui.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-persian-datetime.js'});
  await page.locator('#from-persian').click();
  await page.locator('[data-mds-dtp].show').waitFor();
  const day = page.locator('[data-mds-dtp] [data-day]').first();
  // The picker attaches its delegated calendar listener 500 ms after opening.
  await page.waitForTimeout(900);
  assert.equal(await page.locator('[data-mds-dtp] .admin-row-actions').count(), 0);
  assert.equal(await page.locator('[data-mds-dtp] .admin-action-btn').count(), 0);
  const sizes = await page.locator('[data-mds-dtp]').evaluate(node => ({
    dialog: node.getBoundingClientRect().width,
    calendar: node.querySelector('.mds-bs-dtp-container').scrollWidth,
    available: node.querySelector('.popover-body').clientWidth,
    font: getComputedStyle(node.querySelector('[data-day]')).fontSize
  }));
  assert.ok(sizes.dialog <= 360 && sizes.dialog <= 375);
  assert.ok(sizes.calendar <= sizes.available, JSON.stringify(sizes));
  assert.equal(sizes.font, '14px');
  const buttonContrast = await page.locator('[data-mds-dtp] button[title="ماه قبل"], [data-mds-dtp] button[data-mds-dtp-go-today]').evaluateAll(buttons => buttons.map(button => {
    const style = getComputedStyle(button);
    const luminance = color => {
      const channels = color.match(/\d+/g).slice(0, 3).map(value => Number(value) / 255)
        .map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
      return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
    };
    const values = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => b - a);
    return (values[0] + 0.05) / (values[1] + 0.05);
  }));
  assert.equal(buttonContrast.length, 2);
  assert.ok(buttonContrast.every(value => value >= 4.5), JSON.stringify(buttonContrast));
  await page.locator('#outside').click();
  await page.locator('[data-mds-dtp]').waitFor({state: 'detached'});
  await page.waitForTimeout(200);
  await page.locator('#from-persian').click();
  await page.locator('[data-mds-dtp].show').waitFor();
  await page.waitForTimeout(900);
  const monthBefore = await page.locator('[data-mds-dtp-title]').textContent({timeout: 3000});
  await page.locator('[data-mds-dtp] button[title="ماه قبل"]').click();
  await page.waitForFunction(previous => document.querySelector('[data-mds-dtp-title]')?.textContent !== previous, monthBefore);
  assert.notEqual(await page.locator('[data-mds-dtp-title]').textContent({timeout: 3000}), monthBefore);
  await day.click();
  await page.waitForFunction(() => document.querySelector('#from').value);
  const value = await page.locator('#from').inputValue();
  assert.match(value, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(await page.evaluate(() => window.submitted), [value]);
  assert.match(await page.locator('#from-persian').inputValue(), /[۰-۹]/);
  assert.equal(await page.evaluate(() => new FormData(document.querySelector('form')).get('from')), value);
  await page.getByRole('button', {name: 'Reset'}).click();
  await page.waitForFunction(() => !document.querySelector('#from-persian').value && !document.querySelector('#from').value);
  assert.equal(await page.locator('#from').inputValue(), '');
  assert.deepEqual(await page.evaluate(() => window.submitted), [value]);
});

test('datetime picker inside a modal allows editing the time', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true});
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div class="modal fade" id="payment-modal" tabindex="-1"><div class="modal-dialog"><div class="modal-content"><label for="paid-at">Paid at</label><input id="paid-at" type="datetime-local" name="paidAt" value="2026-12-09T10:19"></div></div></div>');
  await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/vendor.min.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/color_admin/assets/css/default/app-rtl.min.css'});
  await page.addStyleTag({path: 'Admin/wwwroot/lib/persian-datetimepicker/mds.bs.datetimepicker.style.css'});
  await page.addScriptTag({path: 'Admin/wwwroot/lib/bootstrap/bootstrap.bundle.min.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/lib/persian-datetimepicker/mds.bs.datetimepicker.js'});
  await page.addScriptTag({path: 'Admin/wwwroot/js/admin-persian-datetime.js'});
  await page.evaluate(() => bootstrap.Modal.getOrCreateInstance(document.getElementById('payment-modal')).show());
  await page.locator('#payment-modal.show').waitFor();
  await page.locator('#paid-at-persian').click();
  const time = page.locator('#payment-modal [data-mds-dtp-time]');
  await time.waitFor();
  await page.waitForTimeout(700);
  await time.click();
  assert.equal(await time.evaluate(node => document.activeElement === node), true);
  await time.fill('13:42');
  await time.press('Tab');
  await page.waitForFunction(() => document.querySelector('#paid-at').value.includes('T13:42'));
  assert.match(await page.locator('#paid-at').inputValue(), /T13:42/);
  await page.evaluate(() => { window.dateChanges = 0; document.querySelector('#paid-at').addEventListener('change', () => window.dateChanges++); });
  const before = await page.evaluate(() => Date.now());
  await page.locator('#payment-modal [data-mds-dtp-go-today]').click();
  const selected = await page.locator('#paid-at').inputValue();
  const timestamp = await page.evaluate(value => new Date(value).getTime(), selected);
  const after = await page.evaluate(() => Date.now());
  assert.ok(timestamp >= before - 1000 && timestamp <= after, selected);
  assert.equal(await page.evaluate(() => window.dateChanges), 1);
  assert.match(await page.locator('#paid-at-persian').inputValue(), /[۰-۹]/);
  await page.locator('#payment-modal [data-mds-dtp]').waitFor({state: 'detached'});
});
