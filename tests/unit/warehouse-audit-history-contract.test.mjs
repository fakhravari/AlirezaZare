import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("warehouse audit filters use recorded lines and scope historical product options", async () => {
    const source = await readFile("Data/Infrastructure/Warehouse/WarehouseMovementsAdminData.cs", "utf8");
    assert.match(source, /VALUES \(audit\.BeforeJson\), \(audit\.AfterJson\)/);
    assert.match(source, /OPENJSON\(snapshot\.\[Json\], '\$\.Lines'\) WITH \(IdInventoryItem numeric\(30,0\) '\$\.IdInventoryItem', IdSalesPlanReference bigint '\$\.IdSalesPlanReference'\)/);
    assert.match(source, /COALESCE\(line\.IdSalesPlanReference, TRY_CONVERT\(bigint, JSON_VALUE\(snapshot\.\[Json\], '\$\.IdSalesPlanReference'\)\)\)/);
    assert.match(source, /historicalAudits\.Contains\(x\.audit\.Id\) \|\| \(auditsWithoutLines\.Contains\(x\.audit\.Id\) && voucherIds\.Contains\(x\.audit\.VoucherId\)\)/);
    assert.match(source, /audit\.WarehouseId IN \(SELECT value FROM OPENJSON\(\{allowedJson\}\)/);
    assert.match(source, /\.Union\(historicalProducts\)/);
});

test("manual and order vouchers use the same snapshot contract", async () => {
    const snapshot = await readFile("Data/Infrastructure/Warehouse/WarehouseVoucherSnapshot.cs", "utf8");
    const manual = await readFile("Data/Infrastructure/Warehouse/WarehouseVouchersAdminData.cs", "utf8");
    const dispatch = await readFile("Data/Infrastructure/Warehouse/StorePaidOrderDispatchData.cs", "utf8");
    const client = await readFile("Admin/wwwroot/js/admin-movements.js", "utf8");
    assert.match(snapshot, /Lines = document\.Lines\.OrderBy\(line => line\.Id\)/);
    assert.match(snapshot, /line\.IdInventoryItem[\s\S]*line\.IdSalesPlanReference/);
    assert.match(snapshot, /snapshotWithOrders\["orderIds"\] = JsonSerializer\.SerializeToNode\(orderIds\)/);
    assert.match(manual, /WarehouseVoucherSnapshot\.CaptureAsync\(db, document\.Id, cancellationToken\)/);
    assert.match(dispatch, /WarehouseVoucherSnapshot\.CaptureAsync\(db, document\.Id, ct, ids\)/);
    assert.match(client, /orderIds: "سفارش‌های مرتبط"/);
});

test("historical plan options respect warehouse access", async () => {
    const source = await readFile("Data/Infrastructure/Warehouse/WarehouseMovementsAdminData.cs", "utf8");
    const controller = await readFile("Admin/Areas/Warehouse/Controllers/Api/WarehouseMovementsApiController.cs", "utf8");
    assert.match(source, /plan\.IsActive \|\| usedPlans\.Contains\(plan\.Id\) \|\| historicalPlans\.Contains\(plan\.Id\)/);
    assert.match(source, /fullAccess \|\| allowed\.Contains\(line\.Voucher\.IdWarehouse\)/);
    assert.match(source, /audit\.WarehouseId IN \(SELECT value FROM OPENJSON\(\{allowedJson\}\)/);
    assert.match(source, /OPENJSON\(snapshot\.\[Json\], '\$\.Lines'\) WITH \(IdSalesPlanReference bigint '\$\.IdSalesPlanReference'\)/);
    assert.match(controller, /\[HttpGet\("plans"\)\]/);
});
