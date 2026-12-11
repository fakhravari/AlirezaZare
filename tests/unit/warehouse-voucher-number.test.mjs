import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

test('receipts, dispatches and audit expose the voucher ID as their number', () => {
  const vouchers = readFileSync('Data/Infrastructure/Warehouse/WarehouseVouchersAdminData.cs', 'utf8');
  const movements = readFileSync('Data/Infrastructure/Warehouse/WarehouseMovementsAdminData.cs', 'utf8');
  const dispatch = readFileSync('Data/Infrastructure/Warehouse/StorePaidOrderDispatchData.cs', 'utf8');
  const entities = readFileSync('Data/Domain/Warehouse/Entities/VoucherEntities.cs', 'utf8');
  const voucherEntity = entities.match(/public sealed class Voucher\s*\{[\s\S]*?(?=public sealed class VoucherLine)/)?.[0];
  assert.ok(voucherEntity);
  assert.doesNotMatch(voucherEntity, /VoucherNumber/);
  assert.match(vouchers, /x\.document\.IdParty, x\.document\.IdSalesPlanReference, x\.document\.Id,/);
  assert.match(vouchers, /VoucherNumber = document\.Id/);
  assert.match(dispatch, /new StoreDispatchResult\(true, null, document\.Id, document\.Id\)/);
  assert.match(movements, /VoucherNumber = lineDetailsMovements\.lineDetails\.document\.Id/);
  assert.match(movements, /VoucherNumber = x\.audit\.VoucherId/);
  assert.match(movements, /priorDetails\.priorDocument\.Id </);
});

test('voucher migration drops the old number column safely', () => {
  const migration = readFileSync('Shop/Features/Store/Database/Migrations/221-voucher-id-as-number.sql', 'utf8');
  assert.match(migration, /DROP COLUMN \[VoucherNumber\]/);
  assert.match(migration, /BEGIN TRANSACTION/);
  assert.doesNotMatch(migration, /VoucherLegacyNumber221/);
  assert.match(migration, /sys\.sql_expression_dependencies/);
  assert.match(migration, /ROLLBACK TRANSACTION/);
});
