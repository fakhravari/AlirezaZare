import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chromium} from '@playwright/test';

test('configured filter columns override each group default on desktop and mobile', {skip: !existsSync(chromium.executablePath())}, async t => {
  const browser = await chromium.launch({headless: true}); t.after(() => browser.close());
  const page = await browser.newPage();
  await page.setContent('<div class="filter-group open" data-filter-columns="2"><div id="salesPlanFilters" class="filter-options"><label>یک</label><label>دو</label></div></div><div class="filter-group open" data-filter-columns="1"><div id="brandFilters" class="filter-options"><label>یک</label><label>دو</label></div></div>');
  await page.addStyleTag({path: 'Shop/wwwroot/shop/css/pages/search.css'});
  await page.addStyleTag({path: 'Shop/wwwroot/shop/css/pages/search-mobile.css'});
  await page.addStyleTag({path: 'Shop/wwwroot/shop/css/layout/industrial-system.css'});
  for (const width of [320, 1280]) {
    await page.setViewportSize({width, height: 800});
    const positions = await page.evaluate(() => ['salesPlanFilters', 'brandFilters'].map(id => [...document.querySelectorAll(`#${id} label`)].map(label => label.getBoundingClientRect().top)));
    assert.equal(positions[0][0], positions[0][1]);
    assert.notEqual(positions[1][0], positions[1][1]);
  }
});
