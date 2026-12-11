import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

test('management prices variants by plan without legacy purchase options', async () => {
  const controller = await readFile('Data/Infrastructure/Store/StoreVariantPricesAdminData.cs', 'utf8');
  const contract = await readFile('Data/Application/Store/Contracts/IStoreVariantPricesAdminData.cs', 'utf8');
  const priceInput = await readFile('Data/Application/Store/Models/VariantPlanPriceInput.cs', 'utf8');
  const script = await readFile('Admin/wwwroot/js/admin-variant-prices.js', 'utf8');
  const view = await readFile('Admin/Areas/Store/Views/Features/VariantPrices.cshtml', 'utf8');
  assert.match(controller, /v\.IdVariant == x\.variant\.Id &&\s*v\.IdSalesPlan == x\.plan\.Id/);
  assert.match(contract, /Save\(long variantId, long salesPlanId, VariantPlanPriceInput input/);
  assert.match(priceInput, /VariantPlanPriceInput\(decimal PriceAmount, decimal DiscountPercent, bool IsEnabled\)/);
  assert.doesNotMatch(controller, /IdOptionValue|option-prices/);
  assert.doesNotMatch(script, /data-option-prices|\/option-prices/);
  assert.doesNotMatch(view, /data-option-prices|option-prices-modal/);
});

test('new sales plans explicitly persist their unpublished state', async () => {
  const data = await readFile('Data/Infrastructure/Store/StoreVariantPricesAdminData.cs', 'utf8');
  const context = await readFile('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const planMapping = context.split('modelBuilder.Entity<SalesPlanReference>')[1].split('modelBuilder.Entity<StockBalance>')[0];
  assert.match(data, /var plan = new Shop\.Data\.Domain\.Warehouse\.Entities\.SalesPlanReference[\s\S]*?IsActive = false/);
  assert.match(planMapping, /entity\.Property\(e => e\.IsActive\)[\s\S]*?\.HasDefaultValueSql\("\(\(1\)\)"\)\s*\.ValueGeneratedNever\(\)/);
});

test('sales plan deletion protects price history and all dependent records in a serializable transaction', async () => {
  const data = await readFile('Data/Infrastructure/Store/StoreVariantPricesAdminData.cs', 'utf8');
  const deletion = data.split('Task<AdminOperationResult> DeletePlan(')[1].split('private static string? ValidatePlan')[0];
  assert.ok(deletion.indexOf('IsolationLevel.Serializable') < deletion.indexOf('SalesPlanReferences.SingleOrDefaultAsync'));
  for (const name of ['AccountCartItems', 'AccountCartAccessories', 'StoreCustomerOrderItems', 'StoreOrderAccessories', 'StorePriceVersions', 'StoreProductSalesPlanOffers', 'StoreProductVariantSalesPlanOffers', 'StockBalances', 'Vouchers', 'VoucherLines', 'WarehouseStockMovements', 'WarehouseStockOwners']) {
    assert.match(deletion, new RegExp(`db\\.${name}\\.AnyAsync\\(`), name);
  }
  assert.match(deletion, /x\.IsDefault \|\| !db\.Warehouses\.Any\(warehouse => warehouse\.Id == x\.IdWarehouse && warehouse\.IsSalesWarehouse\)/);
  assert.ok(deletion.indexOf('if (referenced)') < deletion.indexOf('db.SalesPlanReferences.Remove(plan)'));
});

test('new accessories and offer overrides persist an explicit disabled state', async () => {
  const context = await readFile('Data/Infrastructure/Persistence/ShopDbContext.cs', 'utf8');
  const catalog = await readFile('Data/Infrastructure/Store/StoreCatalogAdminData.cs', 'utf8');
  const prices = await readFile('Data/Infrastructure/Store/StoreVariantPricesAdminData.cs', 'utf8');
  for (const [name, property] of [['StoreAccessory', 'IsActive'], ['StoreProductSalesPlanOfferAccessory', 'IsAllowed']]) {
    const mapping = context.split(`modelBuilder.Entity<${name}>`)[1]?.split('modelBuilder.Entity<')[0];
    assert.ok(mapping, `Missing mapping for ${name}`);
    assert.match(mapping, new RegExp(`entity\\.Property\\(e => e\\.${property}\\)\\s*\\.HasColumnType\\("bit"\\)\\s*\\.HasDefaultValueSql\\("\\(\\(1\\)\\)"\\)\\s*\\.ValueGeneratedNever\\(\\)`));
  }
  assert.match(catalog, /new StoreAccessory\s*\{[^}]*IsActive = input\.IsActive/);
  assert.match(prices, /new Shop\.Data\.Domain\.Store\.Entities\.StoreProductSalesPlanOfferAccessory\s*\{[^}]*IsAllowed = input\.IsAllowed/);
});
