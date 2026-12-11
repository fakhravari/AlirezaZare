using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Domain.Warehouse.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Warehouse;

internal static class WarehouseVoucherSnapshot
{
    public static async Task<string> CaptureAsync(ShopDbContext db, decimal voucherId,
        CancellationToken cancellationToken, decimal[]? orderIds = null)
    {
        Voucher document = await db.Vouchers.AsNoTracking().Include(x => x.Lines).Include(x => x.StatusReference)
            .SingleAsync(x => x.Id == voucherId, cancellationToken);

        var snapshot = new
        {
            document.Id,
            document.VoucherNumber,
            document.IdWarehouse,
            document.IdVoucherType,
            document.IdParty,
            document.IdSalesPlanReference,
            document.VoucherDate,
            Status = document.StatusReference.Code,
            document.CustomerOrderKey,
            document.ExternalReference,
            document.Reason,
            document.CreatedByUserKey,
            document.CreatedAtUtc,
            document.UpdatedByUserKey,
            document.UpdatedAtUtc,
            Lines = document.Lines.OrderBy(line => line.Id).Select(line => new
            {
                line.IdInventoryItem,
                line.IdUnit,
                line.IdSalesPlanReference,
                line.Quantity,
                line.ConversionFactor,
                line.BaseQuantity,
                line.ProductNameSnapshot,
                line.VariantNameSnapshot,
                line.UnitNameSnapshot
            })
        };
        if (orderIds is null) return JsonSerializer.Serialize(snapshot);
        var snapshotWithOrders = JsonSerializer.SerializeToNode(snapshot)!.AsObject();
        snapshotWithOrders["orderIds"] = JsonSerializer.SerializeToNode(orderIds);
        return snapshotWithOrders.ToJsonString();
    }
}