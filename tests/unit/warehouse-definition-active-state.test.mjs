import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('warehouse definitions persist the selected active state on creation', async () => {
  const context = await readFile('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const data = await readFile('Data/Infrastructure/Warehouse/WarehouseDefinitionsAdminData.cs', 'utf8');
  for (const name of ['Company', 'WarehouseEntity', 'WarehouseParty', 'WarehouseUnit', 'WarehouseProductUnit', 'VoucherType', 'ProductVariant']) {
    const mapping = context.split(`modelBuilder.Entity<${name}>`)[1]?.split('modelBuilder.Entity<')[0];
    assert.ok(mapping, `Missing mapping for ${name}`);
    assert.match(mapping, /entity\.Property\(e => e\.IsActive\)\s*\.HasColumnType\("bit"\)\s*\.HasDefaultValueSql\("\(\(1\)\)"\)\s*\.ValueGeneratedNever\(\)/, `${name} must persist false explicitly`);
  }
  for (const section of ['companies', 'warehouses', 'voucher-types', 'references', 'units', 'unit-groups', 'product-units', 'variants']) {
    const handler = data.split(`case "${section}":`).slice(1).map(part => part.split('case "')[0]).find(part => part.includes('entity.IsActive = input.IsActive;'));
    assert.match(handler ?? '', /entity\.IsActive = input\.IsActive;/, `${section} must use the submitted state`);
  }
});
