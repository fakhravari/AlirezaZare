import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

test("warehouse audit filters use recorded lines and scope historical product options", async () => {
    const source = await readFile("Data/Infrastructure/Warehouse/WarehouseMovementsAdminData.cs", "utf8");
    assert.match(source, /VALUES \(audit\.BeforeJson\), \(audit\.AfterJson\)/);
    assert.match(source, /OPENJSON\(snapshot\.\[Json\], '\$\.Lines'\)/);
    assert.match(source, /COALESCE\(line\.IdSalesPlanReference, TRY_CONVERT\(bigint, JSON_VALUE\(snapshot\.\[Json\], '\$\.IdSalesPlanReference'\)\)\)/);
    assert.match(source, /historicalAudits\.Contains\(x\.audit\.Id\) \|\| \(auditsWithoutLines\.Contains\(x\.audit\.Id\) && voucherIds\.Contains\(x\.audit\.VoucherId\)\)/);
    assert.match(source, /audit\.WarehouseId IN \(SELECT value FROM OPENJSON\(\{allowedJson\}\)/);
    assert.match(source, /\.Union\(historicalProducts\)/);
});
