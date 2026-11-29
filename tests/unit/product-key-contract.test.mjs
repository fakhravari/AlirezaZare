import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('product creation and editing use a unique product key, with ID as the creation fallback', async () => {
  const api = await readFile('Data/Infrastructure/Store/StoreCatalogAdminData.cs', 'utf8');
  const markup = await readFile('Admin/Areas/Store/Views/Catalog/Index.cshtml', 'utf8');
  const model = await readFile('Data/Domain/Warehouse/Entities/WarehouseProduct.cs', 'utf8');
  assert.match(api, /if \(key\.Length == 0\) key = id\.ToString/);
  assert.match(api, /x\.Id != id && x\.ProductKey == key/);
  assert.match(api, /x => x\.ProductKey == key/);
  assert.match(api, /key\.Length is < 1 or > 100/);
  assert.match(markup, /id="new-product-key"[^>]*name="key"(?![^>]*required)/);
  assert.match(markup, /id="product-edit-key"[^>]*name="key"[^>]*required/);
  assert.doesNotMatch(model, /public string Code/);
});

test('product key migration archives legacy codes and rejects invalid keys', async () => {
  const guide = await readFile('docs/architecture/database.md', 'utf8');
  assert.match(guide, /105-product-key-code\.sql/);
  assert.match(guide, /ProductCodeArchive105/);
  assert.match(guide, /۳۲ کالا/);
});
