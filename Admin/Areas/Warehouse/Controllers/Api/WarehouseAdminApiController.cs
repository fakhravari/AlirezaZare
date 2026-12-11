using Microsoft.AspNetCore.Mvc;
using System.Data;
using Shop.Data.Application.Export.Contracts;
using Shop.Admin.Infrastructure;
using Shop.Data.Application.Warehouse.Contracts;
using Shop.Data.Application.Warehouse.Models;
using Shop.Data.Helpers;

namespace Shop.Admin.Areas.Warehouse.Controllers.Api;

[Area("Warehouse")]
[ApiController]
[Route("api/admin/warehouse")]
public sealed class WarehouseAdminApiController(
    IWarehouseReadService warehouseReadService,
    IWarehouseInventoryAdminService inventoryAdmin,
    IExcelExportService excelExport)
    : ControllerBase
{
    [HttpGet("warehouses")]
    [ProducesResponseType<IReadOnlyList<WarehouseInfo>>(StatusCodes.Status200OK)]
    public async Task<ActionResult<IReadOnlyList<WarehouseInfo>>> GetWarehouses(CancellationToken cancellationToken)
    {
        IReadOnlyList<WarehouseInfo> warehouses = await warehouseReadService.GetWarehousesAsync(cancellationToken);
        if (User.IsInRole("system.full-access"))
            return Ok(warehouses);

        HashSet<long> allowed = GetAllowedWarehouseIds();

        return Ok(warehouses.Where(x => { return allowed.Contains(x.Id); }).ToArray());
    }

    [HttpPut("stock/minimum")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetMinimum([FromBody] MinimumStockInput input, CancellationToken cancellationToken)
    {
        if (input.WarehouseId < 1 || input.InventoryItemId < 1 || input.SalesPlanId < 1 || input.MinimumQuantity < 0 ||
            input.MinimumQuantity > 999999999999999.999m)
            return ValidationProblem(detail: "انبار، کالا و حداقل موجودی نامعتبر است.", statusCode: 400);

        if (!User.IsInRole("system.full-access") && !GetAllowedWarehouseIds().Contains(input.WarehouseId))
            return Forbid();

        decimal minimum = decimal.Truncate(input.MinimumQuantity * 1000m) / 1000m;
        bool saved = await inventoryAdmin.SetMinimumStockAsync(input.WarehouseId, input.InventoryItemId,
            input.SalesPlanId, minimum,
            cancellationToken);
        if (!saved)
            return ValidationProblem(detail: "انبار، قلم موجودی یا طرح فعال نیست یا طرح به انبار متصل نیست.",
                statusCode: 400);

        return Ok(new { minimumQuantity = minimum, message = "حداقل موجودی ذخیره شد." });
    }

    [HttpGet("stock")]
    [HttpGet("stock/plans")]
    public async Task<IActionResult> GetStock(
        [FromQuery] long? warehouseId,
        [FromQuery] string? salesPlanKey,
        [FromQuery] string? search,
        [FromQuery] bool lowStockOnly = false,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = AdminListQuery.DefaultPageSize,
        [FromQuery] long[]? productId = null,
        CancellationToken cancellationToken = default)
    {
        if (Request.Path.Value?.EndsWith("/stock/plans", StringComparison.OrdinalIgnoreCase) == true)
            return Ok((await inventoryAdmin.ReadActiveSalesPlansAsync(cancellationToken))
                .Select(plan =>
                {
                    return new { id = plan.Id, name = plan.Name, isRegular = plan.IsRegular };
                }));

        if (!AdminListQuery.TryCreate(page, pageSize, search, out AdminPageRequest paging))
            return ValidationProblem(detail: "عبارت جست‌وجو یا صفحه‌بندی معتبر نیست.", statusCode: 400);

        search = paging.Search;

        bool fullAccess = User.IsInRole("system.full-access");
        HashSet<long> allowed = GetAllowedWarehouseIds();
        if (!fullAccess && warehouseId.HasValue && !allowed.Contains(warehouseId.Value))
            return Forbid();

        async Task<IReadOnlyList<WarehouseStockItem>> ReadPage(int requestedPage, int requestedSize)
        {
            if (fullAccess || warehouseId.HasValue)
                return await warehouseReadService.GetStockAsync(warehouseId, salesPlanKey, search, lowStockOnly,
                    requestedPage, requestedSize, cancellationToken, productId);

            return await warehouseReadService.GetStockForWarehousesAsync(allowed.ToArray(), salesPlanKey, search,
                lowStockOnly, requestedPage, requestedSize, cancellationToken, productId);
        }

        IReadOnlyList<WarehouseStockItem> items = await ReadPage(paging.Page, paging.PageSize);
        bool hasNext = items.Count == paging.PageSize &&
                       (await ReadPage(paging.Offset + paging.PageSize + 1, 1)).Count > 0;

        return Ok(AdminListQuery.CreateLookaheadResult(items, hasNext, paging));
    }

    [HttpGet("stock/export")]
    public async Task<IActionResult> ExportStock([FromQuery] long? warehouseId, [FromQuery] string? salesPlanKey,
        [FromQuery] bool lowStockOnly = false, [FromQuery] long[]? productId = null,
        CancellationToken cancellationToken = default)
    {
        bool fullAccess = User.IsInRole("system.full-access");
        HashSet<long> allowed = GetAllowedWarehouseIds();
        if (!fullAccess && warehouseId.HasValue && !allowed.Contains(warehouseId.Value)) return Forbid();

        var table = new DataTable("موجودی انبار");
        foreach (string column in new[]
                 {
                     "شرکت / انبار", "کد کالا", "نام کالا", "طرح فروش", "واحد اصلی", "موجودی", "حداقل", "حداکثر در سبد",
                     "وضعیت"
                 })
            table.Columns.Add(column, typeof(object));

        const int batchSize = 100;
        for (int page = 1;; page++)
        {
            IReadOnlyList<WarehouseStockItem> rows = fullAccess || warehouseId.HasValue
                ? await warehouseReadService.GetStockAsync(warehouseId, salesPlanKey, null, lowStockOnly,
                    page, batchSize, cancellationToken, productId)
                : await warehouseReadService.GetStockForWarehousesAsync(allowed.ToArray(), salesPlanKey, null,
                    lowStockOnly, page, batchSize, cancellationToken, productId);
            foreach (WarehouseStockItem item in rows)
                table.Rows.Add($"{item.CompanyName} / {item.WarehouseName} ({item.WarehouseCode})",
                    item.StoreProductKey,
                    item.VariantName is null ? item.ProductName : $"{item.ProductName} — {item.VariantName}",
                    item.SalesPlanName, item.UnitName, item.Quantity, item.MinimumQuantity, item.MaxPurchaseQuantity,
                    item.IsLowStock ? "کمتر از حداقل" : "مناسب");
            if (rows.Count < batchSize) break;
        }

        Stream stream = excelExport.CreateExcel(table, "موجودی انبار", cancellationToken);
        return File(stream, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            "warehouse-stock.xlsx");
    }

    private HashSet<long> GetAllowedWarehouseIds()
    {
        return User.FindAll("admin_warehouse")
            .Select(claim => { return long.TryParse(claim.Value, out long id) ? id : 0; }).Where(id => { return id > 0; }).ToHashSet();
    }

    public sealed record MinimumStockInput(
        long WarehouseId,
        long InventoryItemId,
        long SalesPlanId,
        decimal MinimumQuantity);
}
