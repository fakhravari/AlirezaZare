import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('new admin records persist explicitly disabled or unpublished states', async () => {
  const context = await readFile('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const mappings = [['AdminSystemUser', 'IsActive'], ['MagazineArticle', 'IsPublished'], ['StoreFaqItem', 'IsPublished'], ['StoreProductBenefit', 'IsActive'], ['StoreProductSalesPlanOffer', 'IsEnabled'], ['StoreProductVariantSalesPlanOffer', 'IsEnabled']];
  for (const [name, property] of mappings) {
    const mapping = context.split(`modelBuilder.Entity<${name}>`)[1]?.split('modelBuilder.Entity<')[0];
    assert.ok(mapping, `Missing mapping for ${name}`);
    assert.match(mapping, new RegExp(`entity\\.Property\\(e => e\\.${property}\\)\\s*\\.HasColumnType\\("bit"\\)\\s*\\.HasDefaultValueSql\\("\\(\\(1\\)\\)"\\)\\s*\\.ValueGeneratedNever\\(\\)`));
  }
  const users = await readFile('Data/Infrastructure/Admin/AdminUsersDataService.cs', 'utf8');
  const magazine = await readFile('Data/Infrastructure/Store/StoreMagazineAdminData.cs', 'utf8');
  const content = await readFile('Data/Infrastructure/Store/StoreContentAdminData.cs', 'utf8');
  const catalog = await readFile('Data/Infrastructure/Store/StoreCatalogAdminData.cs', 'utf8');
  const prices = await readFile('Data/Infrastructure/Store/StoreVariantPricesAdminData.cs', 'utf8');
  assert.match(users, /user\.IsActive = remainsActive;/);
  assert.match(magazine, /article\.IsPublished = update\.IsPublished;/);
  assert.match(content, /item\.IsPublished = edit\.Published;/);
  assert.match(catalog, /new StoreProductBenefit\s*\{[^}]*IsActive = value\.IsActive/);
  assert.match(prices, /new Shop\.Data\.Domain\.Store\.Entities\.StoreProductSalesPlanOffer\s*\{[^}]*IsEnabled = input\.IsEnabled/);
  assert.match(prices, /new Shop\.Data\.Domain\.Store\.Entities\.StoreProductVariantSalesPlanOffer\s*\{[^}]*IsEnabled = input\.IsEnabled/);
});
