import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('product unit link is the only persisted base-unit source', async () => {
  const [product, catalogApi, warehouseApi, databaseGuide] = await Promise.all([
    readFile('Data/Domain/Warehouse/Entities/WarehouseProduct.cs', 'utf8'),
    readFile('Data/Infrastructure/Store/StoreCatalogAdminData.cs', 'utf8'),
    readFile('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs', 'utf8'),
    readFile('docs/architecture/database.md', 'utf8')
  ]);

  assert.doesNotMatch(product, /IdBaseUnit/);
  assert.match(catalogApi, /x\.IdProduct == id && x\.IsActive && x\.IsBaseUnit/);
  assert.match(warehouseApi, /x\.IdProduct == input\.ProductId && x\.IsBaseUnit && x\.IsActive/);
  assert.match(databaseGuide, /128-product-unit-single-base-source\.sql/);
  assert.match(databaseGuide, /ستون تکراری را حذف/);
  assert.match(databaseGuide, /یک واحد پایهٔ فعال هر کالا/);
});
