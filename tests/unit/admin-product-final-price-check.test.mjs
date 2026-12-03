import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

test('product editor compares the stored price and previews changes with server rounding', () => {
  const source = readFileSync('Admin/wwwroot/js/admin-data.js', 'utf8');
  const start = source.indexOf('    function updateProductFinalPricePreview(');
  const end = source.indexOf('\n    document.addEventListener("input"', start);
  assert.ok(start >= 0 && end > start);
  const context = {ui: {priceValue: input => Number(input.value), formatNumber: value => String(value)}};
  vm.runInNewContext(`${source.slice(start, end)}; this.update = updateProductFinalPricePreview;`, context);
  const label = {}, check = {}, form = {
    elements: {priceAmount: {value: '101'}, discountPercent: {value: '50', validity: {valid: true}}, finalPricePreview: {}},
    querySelector: selector => selector.includes('label') ? label : check
  };
  context.update(form, 51);
  assert.equal(form.elements.finalPricePreview.value, '51');
  assert.match(check.textContent, /مطابقت دارد/);
  context.update(form, 50);
  assert.equal(form.elements.finalPricePreview.value, '50');
  assert.match(check.textContent, /51/);
  assert.match(check.className, /text-danger/);
  form.elements.discountPercent.value = '10';
  context.update(form);
  assert.equal(form.elements.finalPricePreview.value, '91');
  assert.match(label.textContent, /محاسبه‌شده/);
  assert.match(check.textContent, /51/);
});
