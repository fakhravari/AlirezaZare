import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import test from "node:test";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

async function source(relativePath) {
    return readFile(path.join(root, relativePath), "utf8");
}

test("store report page, data and export routes use the current permission filter", async () => {
    const controller = await source("Admin/Areas/Store/Controllers/Api/StoreReportsAdminApiController.cs");
    const pageCatalog = await source("Admin/Areas/Store/Features/StoreAdminFeatureCatalog.cs");
    const permissionFilter = await source("Admin/Security/AdminAuthentication.cs");

    assert.match(pageCatalog, /\["reports"\]/);
    assert.match(controller, /\[Route\("api\/admin\/store\/reports"\)\]/);
    assert.match(controller, /Task<IActionResult> GetReport/);
    assert.match(controller, /\[HttpGet\("export"\)\][\s\S]*?Task<IActionResult> Export/);
    assert.match(controller, /const int exportPageSize = AdminListQuery\.ExportBatchSize/);
    assert.match(controller, /while \(\(long\)\(page - 1\) \* exportPageSize < total\)/);
    assert.match(permissionFilter, /StoreReportsAdminApi[\s\S]*?action = "GetReport"/);
    assert.match(permissionFilter, /StoreNewsletterSubscribersAdminApi[\s\S]*?action = "List"/);
    assert.match(permissionFilter, /WarehouseAdminApi[\s\S]*?action = "GetStock"/);
    assert.match(permissionFilter, /string required = AdminAuthentication\.RoutePermission\(area, controller, action, feature\)/);
    assert.match(permissionFilter, /claim\.Value, required, StringComparison\.OrdinalIgnoreCase/);
});

test("store reports cover four views and restrict inventory to allowed warehouses", async () => {
    const controller = await source("Admin/Areas/Store/Controllers/Api/StoreReportsAdminApiController.cs");
    const view = await source("Admin/Areas/Store/Views/Features/Reports.cshtml");
    const client = await source("Admin/wwwroot/js/admin-store-reports.js");

    for (const reportType of ["sales", "products", "inventory", "customers"]) {
        assert.match(controller, new RegExp(`"${reportType}"`));
        assert.match(view, /data-report-type="@reportType"/);
        assert.match(client, new RegExp(`${reportType}: \\{`));
    }
    assert.match(controller, /AllowedWarehouseIds\(\)/);
    const data = await source("Data/Infrastructure/Store/StoreReportsAdminData.cs");
    assert.match(data, /fullAccess \|\| allowedWarehouseIds\.Contains\(x\.IdWarehouse\)/);
    assert.match(data, /fullAccess \|\| allowedWarehouseIds\.Contains\(movementDetails\.movement\.IdWarehouse\)/);
    assert.match(data, /SalesStatuses\.Contains\(order\.StatusReference\.NameEn\)/);
    assert.match(data, /PaidOrders\(\)[\s\S]*?SalesStatuses\.Contains\(order\.StatusReference\.NameEn\)[\s\S]*?payment\.StatusReference\.Code == "verified"[\s\S]*?payment\.Amount == order\.TotalAmount/);
    assert.match(data, /payment\.StatusReference\.Code == "verified"/);
});
