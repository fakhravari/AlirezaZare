using Microsoft.EntityFrameworkCore;
using Shop.Data.Domain.Warehouse.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Warehouse;

internal static class WarehouseStockBalanceLocks
{
    public static IQueryable<StockBalance> ForUpdate(ShopDbContext db, long warehouseId, long inventoryItemId,
        long salesPlanId) => ForUpdateCore(db, warehouseId, inventoryItemId, salesPlanId);

    public static IQueryable<StockBalance> ForUpdate(ShopDbContext db, long warehouseId, decimal inventoryItemId,
        long salesPlanId) => ForUpdateCore(db, warehouseId, inventoryItemId, salesPlanId);

    private static IQueryable<StockBalance> ForUpdateCore<T>(ShopDbContext db, long warehouseId, T inventoryItemId,
        long salesPlanId) where T : struct =>
        db.StockBalances.FromSqlInterpolated(
            $"SELECT * FROM [Warehouse].[StockBalance] WITH (UPDLOCK, HOLDLOCK) WHERE [IdWarehouse] = {warehouseId} AND [IdInventoryItem] = {inventoryItemId} AND [IdSalesPlanReference] = {salesPlanId}");
}