import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('triggered tables use SQL Server compatible write statements', async () => {
  const model = await readFile('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  for (const entity of ['StoreCategory', 'StoreCustomerOrderReference', 'StoreOrderPayment', 'StoreCustomerOrderItem', 'StoreOrderAccessory', 'StoreProductCatalogFeatureValue', 'StoreVariantCatalogFeatureValue', 'StockBalance', 'WarehouseUnit', 'VariantName']) {
    const start = model.indexOf(`modelBuilder.Entity<${entity}>`);
    assert.notEqual(start, -1, `${entity} mapping is missing`);
    const end = model.indexOf('modelBuilder.Entity<', start + 1);
    assert.match(model.slice(start, end < 0 ? undefined : end), /table\.UseSqlOutputClause\(false\)/, `${entity} must support SQL triggers`);
  }
});
