import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('minimum stock serializes concurrent creation of a balance', () => {
  const service = readFileSync('Data/Infrastructure/Warehouse/WarehouseInventoryAdminService.cs', 'utf8');
  assert.match(service, /BeginTransactionAsync\(IsolationLevel\.Serializable[\s\S]*?FROM \[Warehouse\]\.\[StockBalance\] WITH \(UPDLOCK, HOLDLOCK\)[\s\S]*?SaveChangesAsync\(cancellationToken\)[\s\S]*?transaction\.CommitAsync\(cancellationToken\)/);
});
