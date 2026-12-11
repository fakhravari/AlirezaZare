import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('minimum stock serializes concurrent creation of a balance', () => {
  const service = readFileSync('Data/Infrastructure/Warehouse/WarehouseInventoryAdminService.cs', 'utf8');
  const locks = readFileSync('Data/Infrastructure/Warehouse/WarehouseStockBalanceLocks.cs', 'utf8');
  const ledger = readFileSync('Data/Infrastructure/Warehouse/WarehouseStockLedger.cs', 'utf8');
  assert.match(service, /BeginTransactionAsync\(IsolationLevel\.Serializable[\s\S]*?WarehouseStockBalanceLocks\.ForUpdate\(db, warehouseId, inventoryItemId, salesPlanId\)[\s\S]*?SaveChangesAsync\(cancellationToken\)[\s\S]*?transaction\.CommitAsync\(cancellationToken\)/);
  assert.match(ledger, /keys\.Distinct\(\)\.OrderBy\(x => x\.InventoryItemId\)\.ThenBy\(x => x\.SalesPlanId\)[\s\S]*?WarehouseStockBalanceLocks\.ForUpdate\(db, warehouseId, key\.InventoryItemId, key\.SalesPlanId\)\.AsNoTracking\(\)/);
  assert.match(locks, /FROM \[Warehouse\]\.\[StockBalance\] WITH \(UPDLOCK, HOLDLOCK\) WHERE \[IdWarehouse\] = \{warehouseId\} AND \[IdInventoryItem\] = \{inventoryItemId\} AND \[IdSalesPlanReference\] = \{salesPlanId\}/);
});
