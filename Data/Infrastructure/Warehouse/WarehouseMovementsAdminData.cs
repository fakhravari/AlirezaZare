using Microsoft.EntityFrameworkCore;
using System.Text.Json;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Helpers;
using Shop.Data.Application.Warehouse.Contracts;
using Shop.Data.Application.Admin.Contracts;
using static Shop.Data.Application.Admin.Contracts.AdminOperationResult;

namespace Shop.Data.Infrastructure.Warehouse;

public sealed class WarehouseMovementsAdminData(ShopDbContext db, System.Security.Claims.ClaimsPrincipal User) : IWarehouseMovementsAdminData
{
    public async Task<AdminOperationResult> GetPlans(CancellationToken cancellationToken = default)
    {
        bool fullAccess = User.IsInRole("system.full-access");
        long userId = long.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value, out long parsed) ? parsed : 0;
        long[] allowed = fullAccess ? [] : await db.AdminSystemUserWarehouses.AsNoTracking().Where(access => access.IdUser == userId)
            .Select(access => access.IdWarehouse).ToArrayAsync(cancellationToken);
        string allowedJson = JsonSerializer.Serialize(allowed);
        var historicalPlans = db.Database.SqlQuery<long>($"""
            SELECT DISTINCT COALESCE(line.IdSalesPlanReference, TRY_CONVERT(bigint, JSON_VALUE(snapshot.[Json], '$.IdSalesPlanReference'))) AS [Value]
            FROM [Warehouse].[VoucherAudit] AS audit
            CROSS APPLY (VALUES (audit.BeforeJson), (audit.AfterJson)) AS snapshot([Json])
            CROSS APPLY OPENJSON(snapshot.[Json], '$.Lines') WITH (IdSalesPlanReference bigint '$.IdSalesPlanReference') AS line
            WHERE COALESCE(line.IdSalesPlanReference, TRY_CONVERT(bigint, JSON_VALUE(snapshot.[Json], '$.IdSalesPlanReference'))) IS NOT NULL
              AND ({fullAccess} = 1 OR audit.WarehouseId IN (SELECT value FROM OPENJSON({allowedJson}) WITH (value bigint '$')))
            """);
        var usedPlans = db.VoucherLines.AsNoTracking().Join(db.Vouchers.AsNoTracking(), line => line.IdVoucher, voucher => voucher.Id,
            (line, voucher) => new { line, voucher }).Where(x => fullAccess || allowed.Contains(x.voucher.IdWarehouse))
            .Select(x => x.line.IdSalesPlanReference ?? x.voucher.IdSalesPlanReference);
        var plans = await db.SalesPlanReferences.AsNoTracking()
            .Where(plan => plan.IsActive || usedPlans.Contains(plan.Id) || historicalPlans.Contains(plan.Id))
            .OrderBy(plan => plan.DisplayName).ThenBy(plan => plan.Id)
            .Select(plan => new { id = plan.StoreSalesPlanKey, name = plan.DisplayName, isActive = plan.IsActive })
            .ToListAsync(cancellationToken);
        return Success(plans);
    }

    public async Task<AdminOperationResult> Get(bool products, long? warehouseId, string? search,
        DateOnly? from, DateOnly? to, int page = 1,
        int pageSize = AdminListQuery.DefaultPageSize,
        bool audit = false, bool summary = false, string? salesPlan = null,
        string? direction = null, long[]? productId = null,
        CancellationToken cancellationToken = default)
    {
        if (products)
            return await GetProductsAsync(search, page, cancellationToken);

        if (!AdminListQuery.TryCreate(page, pageSize, search, out AdminPageRequest paging))
            return Validation("عبارت جست‌وجو یا صفحه‌بندی معتبر نیست.");

        search = paging.Search;
        salesPlan = salesPlan?.Trim();
        decimal[] productIds = productId?.Select(delegate (long id) { return (decimal)id; }).ToArray() ?? [];

        if (warehouseId is <= 0 || productId?.Any(delegate (long id) { return id <= 0; }) == true ||
            (from.HasValue && to.HasValue && from > to)
            || to == DateOnly.MaxValue || salesPlan?.Length > AdminListQuery.MaximumSearchLength
            || direction is not (null or "" or "R" or "I") || (audit && summary))
            return Validation("فیلترها، بازهٔ تاریخ یا شمارهٔ صفحه معتبر نیست.");

        if (audit) return await GetAuditAsync(warehouseId, productId, search, salesPlan, from, to, paging, cancellationToken);

        if (summary)
            return await GetSummaryAsync(warehouseId, productId, search, salesPlan, from, to, paging, cancellationToken);

        var query = db.VoucherLines
            .AsNoTracking()
            .Join(
                db.Vouchers.AsNoTracking(),
                line => line.IdVoucher,
                document => document.Id,
                (line, document) => new { line, document })
            .Join(
                db.InventoryItems.AsNoTracking(),
                lineDocument => lineDocument.line.IdInventoryItem,
                inventoryItem => inventoryItem.Id,
                (lineDocument, inventoryItem) => new { lineDocument.line, lineDocument.document, inventoryItem })
            .Join(
                db.VoucherTypes.AsNoTracking(),
                lineDetails => lineDetails.document.IdVoucherType,
                type => type.Id,
                (lineDetails, type) => new { lineDetails.line, lineDetails.document, lineDetails.inventoryItem, type })
            .Join(
                db.Warehouses.AsNoTracking(),
                lineDetails => lineDetails.document.IdWarehouse,
                warehouse => warehouse.Id,
                (lineDetails, warehouse) => new
                {
                    lineDetails.line,
                    lineDetails.document,
                    lineDetails.inventoryItem,
                    lineDetails.type,
                    warehouse
                })
            .Join(
                db.SalesPlanReferences.AsNoTracking(),
                lineDetails => lineDetails.line.IdSalesPlanReference ?? lineDetails.document.IdSalesPlanReference,
                plan => plan.Id,
                (lineDetails, plan) => new
                {
                    lineDetails.line,
                    lineDetails.document,
                    lineDetails.inventoryItem,
                    lineDetails.type,
                    lineDetails.warehouse,
                    plan
                })
            .GroupJoin(
                db.WarehouseStockMovements.AsNoTracking(),
                lineDetails => lineDetails.line.Id,
                movement => movement.IdVoucherLine,
                (lineDetails, movements) => new { lineDetails, movements })
            .SelectMany(
                lineDetailsMovements => lineDetailsMovements.movements.DefaultIfEmpty(),
                (lineDetailsMovements, movement) => new
            {
                lineDetailsMovements.lineDetails.line.Id,
                lineDetailsMovements.lineDetails.document.VoucherNumber,
                lineDetailsMovements.lineDetails.document.VoucherDate,
                Status = lineDetailsMovements.lineDetails.document.StatusReference.Code,
                StatusName = lineDetailsMovements.lineDetails.document.StatusReference.NameFa,
                ProductId = lineDetailsMovements.lineDetails.inventoryItem.IdProduct,
                VoucherType = lineDetailsMovements.lineDetails.type.Name,
                lineDetailsMovements.lineDetails.type.Direction,
                lineDetailsMovements.lineDetails.type.AffectsStock,
                WarehouseId = lineDetailsMovements.lineDetails.warehouse.Id,
                Warehouse = lineDetailsMovements.lineDetails.warehouse.Company.Name + " / " +
                            lineDetailsMovements.lineDetails.warehouse.Name + " (" +
                            lineDetailsMovements.lineDetails.warehouse.Code + ")",
                SalesPlan = lineDetailsMovements.lineDetails.plan.DisplayName,
                SalesPlanKey = lineDetailsMovements.lineDetails.plan.StoreSalesPlanKey,
                lineDetailsMovements.lineDetails.line.ProductNameSnapshot,
                lineDetailsMovements.lineDetails.line.VariantNameSnapshot,
                lineDetailsMovements.lineDetails.line.Quantity,
                lineDetailsMovements.lineDetails.line.UnitNameSnapshot,
                lineDetailsMovements.lineDetails.line.ConversionFactor,
                lineDetailsMovements.lineDetails.line.BaseQuantity,
                QuantityDelta = movement == null ? 0m : movement.QuantityDelta,
                BalanceAfter = db.WarehouseStockMovements
                    .AsNoTracking()
                    .Join(
                        db.Vouchers.AsNoTracking(),
                        prior => prior.IdVoucher,
                        priorDocument => priorDocument.Id,
                        (prior, priorDocument) => new { prior, priorDocument })
                    .Where(priorDetails =>
                        priorDetails.prior.IdWarehouse == lineDetailsMovements.lineDetails.document.IdWarehouse &&
                        priorDetails.prior.IdInventoryItem == lineDetailsMovements.lineDetails.line.IdInventoryItem &&
                        priorDetails.prior.IdSalesPlanReference ==
                        (lineDetailsMovements.lineDetails.line.IdSalesPlanReference ??
                         lineDetailsMovements.lineDetails.document.IdSalesPlanReference) &&
                        (priorDetails.priorDocument.VoucherDate < lineDetailsMovements.lineDetails.document.VoucherDate ||
                         (priorDetails.priorDocument.VoucherDate ==
                          lineDetailsMovements.lineDetails.document.VoucherDate &&
                          priorDetails.priorDocument.VoucherNumber <
                          lineDetailsMovements.lineDetails.document.VoucherNumber) ||
                         (priorDetails.priorDocument.VoucherDate ==
                          lineDetailsMovements.lineDetails.document.VoucherDate &&
                          priorDetails.priorDocument.VoucherNumber ==
                          lineDetailsMovements.lineDetails.document.VoucherNumber &&
                          priorDetails.prior.IdVoucherLine <= lineDetailsMovements.lineDetails.line.Id)))
                    .Select(priorDetails => (decimal?)priorDetails.prior.QuantityDelta)
                    .Sum() ?? 0m,
                lineDetailsMovements.lineDetails.document.Reason,
                lineDetailsMovements.lineDetails.document.CreatedByUserKey
            });
        if (!User.IsInRole("system.full-access"))
        {
            long userId = long.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
                out long parsed)
                ? parsed
                : 0;
            long[] allowed = (await db.AdminSystemUserWarehouses
                .AsNoTracking()
                .Where(access => access.IdUser == userId)
                .Select(access => access.IdWarehouse)
                .ToListAsync(cancellationToken))
                .ToArray();
            query = query.Where(x => allowed.Contains(x.WarehouseId));
        }

        if (warehouseId.HasValue)
        {
            if (!User.IsInRole("system.full-access"))
            {
                long userId = long.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
                    out long parsed)
                    ? parsed
                    : 0;
                if (!await db.AdminSystemUserWarehouses.AnyAsync(
                        x => x.IdUser == userId && x.IdWarehouse == warehouseId, cancellationToken)) return Denied();
            }

            query = query.Where(x => x.WarehouseId == warehouseId);
        }

        if (from.HasValue) query = query.Where(x => x.VoucherDate >= from.Value);
        if (to.HasValue) query = query.Where(x => x.VoucherDate <= to.Value);
        if (productIds.Length > 0) query = query.Where(x => productIds.Contains(x.ProductId));
        if (!string.IsNullOrEmpty(salesPlan))
            query = query.Where(x => x.SalesPlan.Contains(salesPlan) || x.SalesPlanKey.Contains(salesPlan));
        if (!string.IsNullOrEmpty(direction)) query = query.Where(x => x.Direction == direction);
        if (!string.IsNullOrWhiteSpace(search))
        {
            string term = search.Trim();
            query = query.WhereSearch(x =>
                x.ProductNameSnapshot.Contains(term) ||
                (x.VariantNameSnapshot != null && x.VariantNameSnapshot.Contains(term)) ||
                x.VoucherType.Contains(term) || x.Reason!.Contains(term));
        }

        query = query
            .OrderByDescending(row => row.VoucherDate)
            .ThenByDescending(row => row.VoucherNumber)
            .ThenByDescending(row => row.Id);
        int total = await query.CountAsync(cancellationToken);
        var items = await query.Skip(paging.Offset).Take(paging.PageSize).ToListAsync(cancellationToken);

        return Success(AdminListQuery.CreateResult(items, total, paging));
    }

    private async Task<AdminOperationResult> GetSummaryAsync(long? warehouseId, long[]? productId, string? search,
        string? salesPlan,
        DateOnly? from, DateOnly? to, AdminPageRequest paging, CancellationToken cancellationToken)
    {
        var query = db.WarehouseStockMovements
            .AsNoTracking()
            .Join(
                db.Vouchers.AsNoTracking(),
                movement => movement.IdVoucher,
                document => document.Id,
                (movement, document) => new { movement, document })
            .Join(
                db.Warehouses.AsNoTracking(),
                movementDocument => movementDocument.movement.IdWarehouse,
                warehouse => warehouse.Id,
                (movementDocument, warehouse) => new { movementDocument.movement, movementDocument.document, warehouse })
            .Join(
                db.InventoryItems.AsNoTracking(),
                movementDetails => movementDetails.movement.IdInventoryItem,
                item => item.Id,
                (movementDetails, item) => new { movementDetails.movement, movementDetails.document,
                    movementDetails.warehouse, item })
            .Join(
                db.WarehouseProductUnits.AsNoTracking().Where(unitLink => unitLink.IsActive && unitLink.IsBaseUnit),
                movementDetails => movementDetails.item.IdProduct,
                baseUnit => baseUnit.IdProduct,
                (movementDetails, baseUnit) => new { movementDetails.movement, movementDetails.document,
                    movementDetails.warehouse, movementDetails.item, baseUnit })
            .Join(
                db.WarehouseUnits.AsNoTracking(),
                movementDetails => movementDetails.baseUnit.IdUnit,
                unit => unit.Id,
                (movementDetails, unit) => new { movementDetails.movement, movementDetails.document,
                    movementDetails.warehouse, movementDetails.item, unit })
            .Join(
                db.SalesPlanReferences.AsNoTracking(),
                movementDetails => movementDetails.movement.IdSalesPlanReference,
                plan => plan.Id,
                (movementDetails, plan) => new { movementDetails.movement, movementDetails.document,
                    movementDetails.warehouse, movementDetails.item, movementDetails.unit, plan });
        if (!User.IsInRole("system.full-access"))
        {
            long userId = long.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
                out long parsed)
                ? parsed
                : 0;
            long[] allowed = (await db.AdminSystemUserWarehouses
                .AsNoTracking()
                .Where(access => access.IdUser == userId)
                .Select(access => access.IdWarehouse)
                .ToListAsync(cancellationToken))
                .ToArray();
            if (warehouseId.HasValue && !allowed.Contains(warehouseId.Value)) return Denied();

            query = query.Where(x => allowed.Contains(x.movement.IdWarehouse));
        }

        if (warehouseId.HasValue) query = query.Where(x => x.movement.IdWarehouse == warehouseId.Value);
        decimal[] productIds = productId?.Select(delegate (long id) { return (decimal)id; }).ToArray() ?? [];
        if (productIds.Length > 0) query = query.Where(x => productIds.Contains(x.item.IdProduct));
        if (!string.IsNullOrEmpty(search))
            query = query.WhereSearch(x => x.item.Product.NameFa.Contains(search)
                                     || x.item.Product.ProductKey.Contains(search) || (x.item.ProductVariant != null &&
                                         x.item.ProductVariant.VariantName.Name.Contains(search)));
        if (!string.IsNullOrEmpty(salesPlan))
            query = query.Where(x =>
                x.plan.DisplayName.Contains(salesPlan) || x.plan.StoreSalesPlanKey.Contains(salesPlan));
        if (to.HasValue) query = query.Where(x => x.document.VoucherDate <= to.Value);

        DateOnly startDate = from ?? DateOnly.MinValue;
        var grouped = query.GroupBy(x => new
        {
            WarehouseId = x.warehouse.Id,
            Warehouse = x.warehouse.Company.Name + " / " + x.warehouse.Name + " (" + x.warehouse.Code + ")",
            ItemId = x.item.Id,
            Product = x.item.Product.NameFa,
            ProductKey = x.item.Product.ProductKey,
            Variant = x.item.ProductVariant == null ? null : x.item.ProductVariant.VariantName.Name,
            PlanId = x.plan.Id,
            SalesPlan = x.plan.DisplayName,
            Unit = x.unit.NameFa
        }).Select(group => new
        {
            group.Key.WarehouseId,
            group.Key.Warehouse,
            group.Key.ItemId,
            group.Key.Product,
            group.Key.ProductKey,
            group.Key.Variant,
            group.Key.PlanId,
            group.Key.SalesPlan,
            group.Key.Unit,
            Opening = group.Sum(x => x.document.VoucherDate < startDate ? x.movement.QuantityDelta : 0m),
            Incoming = group.Sum(x =>
                x.document.VoucherDate >= startDate && x.movement.QuantityDelta > 0 ? x.movement.QuantityDelta : 0m),
            Outgoing = group.Sum(x =>
                x.document.VoucherDate >= startDate && x.movement.QuantityDelta < 0 ? -x.movement.QuantityDelta : 0m),
            Closing = group.Sum(x => x.movement.QuantityDelta)
        });
        int total = await grouped.CountAsync(cancellationToken);
        var items = await grouped.OrderBy(x => x.Warehouse).ThenBy(x => x.Product).ThenBy(x => x.Variant)
            .ThenBy(x => x.SalesPlan).ThenBy(x => x.ItemId).ThenBy(x => x.PlanId).Skip(paging.Offset)
            .Take(paging.PageSize).ToListAsync(cancellationToken);

        return Success(AdminListQuery.CreateResult(items, total, paging));
    }

    private async Task<AdminOperationResult> GetProductsAsync(string? search, int page, CancellationToken cancellationToken)
    {
        const int size = 20;
        if (!AdminListQuery.TryCreate(page, size, search, out AdminPageRequest paging))
            return Validation("عبارت جست‌وجو یا شمارهٔ صفحه معتبر نیست.");

        var query = db.VoucherLines
            .AsNoTracking()
            .Join(
                db.Vouchers.AsNoTracking(),
                line => line.IdVoucher,
                document => document.Id,
                (line, document) => new { line, document })
            .Join(
                db.InventoryItems.AsNoTracking(),
                lineDocument => lineDocument.line.IdInventoryItem,
                item => item.Id,
                (lineDocument, item) => new
                {
                    lineDocument.document.IdWarehouse,
                    item.Product.Id,
                    item.Product.NameFa,
                    Code = item.Product.ProductKey
                });
        bool fullAccess = User.IsInRole("system.full-access");
        long[] allowed = [];
        if (!fullAccess)
        {
            long userId = long.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
                out long parsed)
                ? parsed
                : 0;
            allowed = (await db.AdminSystemUserWarehouses
                .AsNoTracking()
                .Where(access => access.IdUser == userId)
                .Select(access => access.IdWarehouse)
                .ToListAsync(cancellationToken))
                .ToArray();
            query = query.Where(x => allowed.Contains(x.IdWarehouse));
        }

        string allowedJson = JsonSerializer.Serialize(allowed);
        var historicalItems = db.Database.SqlQuery<decimal>($"""
            SELECT DISTINCT line.IdInventoryItem AS [Value]
            FROM [Warehouse].[VoucherAudit] AS audit
            CROSS APPLY (VALUES (audit.BeforeJson), (audit.AfterJson)) AS snapshot([Json])
            CROSS APPLY OPENJSON(snapshot.[Json], '$.Lines') WITH (IdInventoryItem numeric(30,0) '$.IdInventoryItem') AS line
            WHERE line.IdInventoryItem IS NOT NULL AND ({fullAccess} = 1 OR audit.WarehouseId IN (SELECT value FROM OPENJSON({allowedJson}) WITH (value bigint '$')))
            """);
        var historicalProducts = db.InventoryItems.AsNoTracking().Where(item => historicalItems.Contains(item.Id))
            .Select(item => new { item.Product.Id, Name = item.Product.NameFa, Code = item.Product.ProductKey });
        var allProducts = query.Select(x => new { x.Id, Name = x.NameFa, x.Code }).Union(historicalProducts);
        if (!string.IsNullOrEmpty(paging.Search))
            allProducts = allProducts.WhereSearch(x => x.Name.Contains(paging.Search) || x.Code.Contains(paging.Search));
        var products = await allProducts
            .OrderBy(x => x.Name).ThenBy(x => x.Id).Skip(paging.Offset).Take(size + 1).ToListAsync(cancellationToken);
        return Success(new { items = products.Take(size), more = products.Count > size });
    }

    private async Task<AdminOperationResult> GetAuditAsync(long? warehouseId, long[]? productId, string? search,
        string? salesPlan, DateOnly? from, DateOnly? to,
        AdminPageRequest paging, CancellationToken cancellationToken)
    {
        var query = db.VoucherAudits
            .AsNoTracking()
            .Join(
                db.Warehouses.AsNoTracking(),
                audit => audit.WarehouseId,
                warehouse => warehouse.Id,
                (audit, warehouse) => new
            {
                audit,
                Warehouse = warehouse.Company.Name + " / " + warehouse.Name + " (" + warehouse.Code + ")"
            });
        if (!User.IsInRole("system.full-access"))
        {
            long userId = long.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
                out long parsed)
                ? parsed
                : 0;
            long[] allowed = (await db.AdminSystemUserWarehouses
                .AsNoTracking()
                .Where(access => access.IdUser == userId)
                .Select(access => access.IdWarehouse)
                .ToListAsync(cancellationToken))
                .ToArray();
            query = query.Where(x => allowed.Contains(x.audit.WarehouseId));
        }

        if (warehouseId.HasValue)
        {
            if (!User.IsInRole("system.full-access"))
            {
                long userId = long.TryParse(User.FindFirst(System.Security.Claims.ClaimTypes.NameIdentifier)?.Value,
                    out long parsed)
                    ? parsed
                    : 0;
                if (!await db.AdminSystemUserWarehouses.AnyAsync(
                        x => x.IdUser == userId && x.IdWarehouse == warehouseId, cancellationToken)) return Denied();
            }

            query = query.Where(x => x.audit.WarehouseId == warehouseId.Value);
        }

        if (productId is { Length: > 0 } || !string.IsNullOrWhiteSpace(salesPlan))
        {
            decimal[] productIds = productId?.Select(delegate (long id) { return (decimal)id; }).ToArray() ?? [];
            string productIdsJson = JsonSerializer.Serialize(productIds);
            string planFilter = salesPlan?.Trim() ?? string.Empty;
            bool filterProducts = productIds.Length > 0;
            bool filterPlans = planFilter.Length > 0;
            var historicalAudits = db.VoucherAudits.FromSql($"""
                SELECT audit.* FROM [Warehouse].[VoucherAudit] AS audit
                WHERE EXISTS (
                    SELECT 1 FROM (VALUES (audit.BeforeJson), (audit.AfterJson)) AS snapshot([Json])
                    CROSS APPLY OPENJSON(snapshot.[Json], '$.Lines') WITH (IdInventoryItem numeric(30,0) '$.IdInventoryItem', IdSalesPlanReference bigint '$.IdSalesPlanReference') AS line
                    JOIN [Warehouse].[InventoryItem] AS item ON item.Id = line.IdInventoryItem
                    WHERE ({filterProducts} = 0 OR item.IdProduct IN (SELECT value FROM OPENJSON({productIdsJson}) WITH (value numeric(30,0) '$')))
                      AND ({filterPlans} = 0 OR COALESCE(line.IdSalesPlanReference, TRY_CONVERT(bigint, JSON_VALUE(snapshot.[Json], '$.IdSalesPlanReference'))) IN
                          (SELECT salesPlan.Id FROM [Warehouse].[SalesPlanReference] AS salesPlan WHERE salesPlan.StoreSalesPlanKey = {planFilter} OR salesPlan.DisplayName = {planFilter}))
                )
                """).Select(audit => audit.Id);
            var auditsWithoutLines = db.VoucherAudits.FromSqlRaw("SELECT audit.* FROM [Warehouse].[VoucherAudit] AS audit WHERE JSON_QUERY(audit.BeforeJson, '$.Lines') IS NULL AND JSON_QUERY(audit.AfterJson, '$.Lines') IS NULL").Select(audit => audit.Id);
            var voucherLines = db.VoucherLines.AsNoTracking();
            if (productId is { Length: > 0 })
                voucherLines = voucherLines.Where(line => db.InventoryItems.Any(item =>
                    item.Id == line.IdInventoryItem && productIds.Contains(item.IdProduct)));
            if (!string.IsNullOrWhiteSpace(salesPlan))
            {
                long[] planIds = await db.SalesPlanReferences.AsNoTracking()
                    .Where(plan => plan.StoreSalesPlanKey == planFilter || plan.DisplayName == planFilter)
                    .Select(plan => plan.Id).ToArrayAsync(cancellationToken);
                voucherLines = voucherLines.Where(line =>
                    (line.IdSalesPlanReference.HasValue && planIds.Contains(line.IdSalesPlanReference.Value)) ||
                    (!line.IdSalesPlanReference.HasValue && db.Vouchers.Any(voucher =>
                        voucher.Id == line.IdVoucher && planIds.Contains(voucher.IdSalesPlanReference))));
            }
            var voucherIds = voucherLines.Select(line => line.IdVoucher);
            query = query.Where(x => historicalAudits.Contains(x.audit.Id) || (auditsWithoutLines.Contains(x.audit.Id) && voucherIds.Contains(x.audit.VoucherId)));
        }

        if (from.HasValue)
        {
            DateTime start = from.Value.ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            query = query.Where(x => x.audit.OccurredAtUtc >= start);
        }

        if (to.HasValue)
        {
            DateTime endExclusive = to.Value.AddDays(1).ToDateTime(TimeOnly.MinValue, DateTimeKind.Utc);
            query = query.Where(x => x.audit.OccurredAtUtc < endExclusive);
        }

        if (!string.IsNullOrWhiteSpace(search))
        {
            string term = search.Trim();
            query = query.WhereSearch(x =>
                (x.audit.Reason != null && x.audit.Reason.Contains(term)) || x.audit.ActorUserKey.Contains(term));
        }

        int total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(x => x.audit.OccurredAtUtc).ThenByDescending(x => x.audit.Id)
            .Skip(paging.Offset).Take(paging.PageSize).Select(x => new
            {
                x.audit.Id,
                x.audit.VoucherId,
                x.audit.VoucherNumber,
                x.audit.Action,
                x.audit.ActorUserKey,
                x.audit.OccurredAtUtc,
                x.audit.Reason,
                x.Warehouse,
                x.audit.BeforeJson,
                x.audit.AfterJson
            }).ToListAsync(cancellationToken);

        return Success(AdminListQuery.CreateResult(items, total, paging));
    }
}
