import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('brand creation preserves the selected store visibility and its default', async () => {
  const context = await readFile('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const catalog = await readFile('Data/Infrastructure/Store/StoreCatalogAdminData.cs', 'utf8');
  const brand = await readFile('Data/Domain/Store/Entities/StoreBrand.cs', 'utf8');
  const mapping = context.split('modelBuilder.Entity<StoreBrand>')[1]?.split('modelBuilder.Entity<')[0];
  assert.match(mapping ?? '', /entity\.Property\(e => e\.ShowInStore\)\s*\.HasColumnType\("bit"\)\s*\.HasDefaultValueSql\("\(\(1\)\)"\)\s*\.ValueGeneratedNever\(\)/);
  assert.match(brand, /bool ShowInStore \{ get; set; \} = true;/);
  assert.match(catalog, /if \(input\.ShowInStore\.HasValue\) brand\.ShowInStore = input\.ShowInStore\.Value;/);
});
