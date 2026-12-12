using Shop.Data.Application.Warehouse.Models;
using System.Data;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Shop.Data.Application.Warehouse.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Domain.Warehouse.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Warehouse;

public sealed class StorePaidOrderDispatchData(ShopDbContext db, IWarehouseStockLedger stockLedger)
    : IStorePaidOrderDispatchData
{
    public Task<long?> ReadSalesWarehouseIdAsync(CancellationToken ct)
    {
        return db.StoreSiteIdentities.AsNoTracking().Where(x => x.Id == 1).Select(x => x.IdWarehouse).SingleOrDefaultAsync(ct);
    }

    public async Task<PaidOrderPageData> ReadPaidOrdersAsync(string search, int page, int pageSize, CancellationToken ct)
    {
        var eligible = db.StoreCustomerOrders.AsNoTracking()
            .Select(order => new { order, profile = order.Profile })
            .Where(x => x.order.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed &&
                        x.order.IdVoucher == null &&
                        db.StoreOrderPayments.Any(payment => payment.IdOrder == x.order.Id &&
                                                             payment.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed &&
                                                             payment.Amount == x.order.TotalAmount &&
                                                             payment.PaidAtUtc != null) &&
                        db.StoreCustomerOrderItems.Any(item => item.IdOrder == x.order.Id));
        char[] orderNumberChars = search.ToCharArray();
        for (int index = 0; index < orderNumberChars.Length; index++)
        {
            if (orderNumberChars[index] >= '۰' && orderNumberChars[index] <= '۹')
                orderNumberChars[index] = (char)('0' + orderNumberChars[index] - '۰');
            else if (orderNumberChars[index] >= '٠' && orderNumberChars[index] <= '٩')
                orderNumberChars[index] = (char)('0' + orderNumberChars[index] - '٠');
        }

        decimal? orderIdSearch = decimal.TryParse(new string(orderNumberChars), System.Globalization.NumberStyles.None, System.Globalization.CultureInfo.InvariantCulture, out decimal parsedOrderId) ? parsedOrderId : null;
        if (search.Length > 0)
            eligible = eligible.WhereSearch(x => (orderIdSearch.HasValue &&
                                                  x.order.Id == orderIdSearch.Value) ||
                                                 (x.profile.FirstName + " " + x.profile.LastName).Contains(search));
        int total = await eligible.CountAsync(ct);
        var rawRows = await eligible.Select(x => new
        {
            x.order,
            x.profile,
            PaidAtUtc = db.StoreOrderPayments.AsNoTracking().Where(payment => payment.IdOrder == x.order.Id &&
                    payment.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed && payment.Amount == x.order.TotalAmount &&
                    payment.PaidAtUtc != null).OrderBy(payment => payment.PaidAtUtc)
                    .Select(payment => payment.PaidAtUtc).FirstOrDefault() ?? x.order.CreatedAtUtc
        }).OrderBy(x => x.PaidAtUtc).ThenBy(x => x.order.Id).Skip((page - 1) * pageSize).Take(pageSize).Select(x => new
        {
            x.order.Id,
            x.order.TotalAmount,
            ItemCount = db.StoreCustomerOrderItems.Where(item => item.IdOrder == x.order.Id).Sum(item => (int?)item.Quantity) ?? 0,
            x.PaidAtUtc,
            CustomerName = (x.profile.FirstName + " " + x.profile.LastName).Trim()
        }).ToListAsync(ct);
        var rows = rawRows.Select(x => new PaidOrderData(x.Id, x.Id.ToString(System.Globalization.CultureInfo.InvariantCulture), x.TotalAmount, x.ItemCount, x.PaidAtUtc, x.CustomerName)).ToArray();
        return new PaidOrderPageData(rows, total, page, pageSize);
    }

    public async Task<StoreDispatchResult> CreateAsync(decimal[] ids, string actor, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        try
        {
            var orders = await db.StoreCustomerOrders.FromSqlRaw("SELECT * FROM [Store].[Order] WITH (UPDLOCK, ROWLOCK)").Include(x => x.StatusReference).Where(x => ids.Contains(x.Id)).ToListAsync(ct);
            if (orders.Count != ids.Length) return Fail("orders-changed");

            var orderIds = orders.Select(x =>
                {
                    return x.Id;
                }).ToArray();
            var payments = await db.StoreOrderPayments.Where(x => orderIds.Contains(x.IdOrder) &&
                                                                  x.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed &&
                                                                  x.PaidAtUtc != null).ToListAsync(ct);
            var orderItems = await db.StoreCustomerOrderItems.AsNoTracking().Where(x => orderIds.Contains(x.IdOrder))
                .ToListAsync(ct);
            if (orders.Any(order =>
                {
                    return order.StatusReference.NameEn != StoreOrderStatusNames.PaymentConfirmed ||
                           order.IdVoucher is not null ||
                           !payments.Any(payment => payment.IdOrder == order.Id && payment.Amount == order.TotalAmount) ||
                           !orderItems.Any(
                               item =>
                               {
                                   return item.IdOrder == order.Id;
                               });
                })) return Fail("orders-changed");

            long[] planIds = orderItems
                .Select(x =>
                {
                    return x.IdSalesPlan;
                }).Distinct().ToArray();
            var settings = await db.StoreSiteIdentities.AsNoTracking().SingleOrDefaultAsync(x => x.Id == 1, ct);
            var warehouse = settings?.IdWarehouse is long wid
                ? await db.Warehouses.SingleOrDefaultAsync(x => x.Id == wid && x.IsActive, ct)
                : null;
            var type = await db.VoucherTypes.SingleOrDefaultAsync(x => x.IsSystemSalesDispatch && x.IsActive &&
                                                                       x.DirectionReference.StockMultiplier == -1, ct);
            var party = await db.WarehouseParties.SingleOrDefaultAsync(x => x.Id == WarehouseParty.SystemSalesPartyId &&
                                                                            x.IsActive, ct);
            if (warehouse is null || type is null || party is null) return Fail("dispatch-config");
            long[] assigned = await db.WarehouseStockOwners.AsNoTracking().Where(x => x.IdWarehouse == warehouse.Id &&
                planIds.Contains(x.IdSalesPlan)).Select(x => x.IdSalesPlan).ToArrayAsync(ct);
            if (assigned.Length != planIds.Length) return Fail("warehouse-plan");

            decimal[] productIds = orderItems
                .Select(x =>
                {
                    return x.IdProduct;
                }).Distinct().ToArray();
            var productNames = await db.Products.AsNoTracking().Where(x => productIds.Contains(x.Id))
                .ToDictionaryAsync(
                    x => { return x.Id; },
                    x => { return x.NameFa; }, ct);
            long[] variantIds = orderItems
                .Where(x =>
                {
                    return x.IdVariant.HasValue;
                }).Select(x =>
                {
                    return x.IdVariant!.Value;
                })
                .Distinct().ToArray();
            var units = await db.WarehouseProductUnits.AsNoTracking().Where(x => productIds.Contains(x.IdProduct) &&
                x.IsBaseUnit && x.IsActive).Select(x => new { x.IdProduct, x.IdUnit }).ToListAsync(ct);
            var baseUnits = units.GroupBy(x => x.IdProduct).Where(x => x.Count() == 1)
                .ToDictionary(x => x.Key, x => x.Single().IdUnit);
            var inventory = await db.InventoryItems.AsNoTracking().Where(x => productIds.Contains(x.IdProduct))
                .Select(x => new { x.Id, x.IdProduct, x.IdVariant }).ToListAsync(ct);
            long[] unitIds = baseUnits.Values.Distinct().ToArray();
            var unitNames = await db.WarehouseUnits.AsNoTracking().Where(x => unitIds.Contains(x.Id))
                .ToDictionaryAsync(
                    x => { return x.Id; },
                    x => { return x.NameFa; }, ct);
            var variantNames = await db.ProductVariants.AsNoTracking().Where(x => variantIds.Contains(x.Id))
                .Select(x => new { x.Id, Name = x.VariantName.Name }).ToDictionaryAsync(x => x.Id, x => x.Name, ct);
            var inventoryLookup = inventory.GroupBy(x => (x.IdProduct, x.IdVariant))
                .ToDictionary(x => x.Key, x => x.ToArray());
            var lines = new List<DispatchLine>(orderItems.Count);
            foreach (var line in orderItems)
            {
                if (!productNames.TryGetValue(line.IdProduct, out var productName) ||
                    !baseUnits.TryGetValue(line.IdProduct, out long unitId) ||
                    !unitNames.TryGetValue(unitId, out var unitName) ||
                    !inventoryLookup.TryGetValue((line.IdProduct, line.IdVariant), out var matches) ||
                    matches.Length != 1)
                    return Fail("inventory-mapping");
                lines.Add(new DispatchLine(line.IdOrder, matches[0].Id, unitId, line.IdSalesPlan, line.Quantity,
                    productName, line.IdVariant is long variantId ? variantNames.GetValueOrDefault(variantId) : null,
                    unitName));
            }

            var document = new Voucher
            {
                IdWarehouse = warehouse.Id,
                IdVoucherType = type.Id,
                IdParty = party.Id,
                IdSalesPlanReference =
                    lines.Min(x =>
                    {
                        return x.PlanId;
                    }),
                VoucherDate = DateOnly.FromDateTime(DateTime.Today),
                IdVoucherStatus = await db.VoucherStatuses.Where(x => x.Code == "F").Select(x => x.Id).SingleAsync(ct),
                Reason = "حوالهٔ تجمیعی سفارش‌های فروشگاه",
                CreatedByUserKey = actor,
                CreatedAtUtc = DateTime.UtcNow
            };
            db.Vouchers.Add(document);
            await db.SaveChangesAsync(ct);
            foreach (var group in lines.GroupBy(
                         x =>
                         {
                             return new { x.InventoryId, x.UnitId, x.PlanId, x.ProductName, x.VariantName, x.UnitName };
                         }))
                db.VoucherLines.Add(new VoucherLine
                {
                    IdVoucher = document.Id,
                    IdInventoryItem = group.Key.InventoryId,
                    IdUnit = group.Key.UnitId,
                    IdSalesPlanReference = group.Key.PlanId,
                    Quantity = group.Sum(
                        x =>
                        {
                            return x.Quantity;
                        }),
                    ConversionFactor = 1,
                    BaseQuantity =
                        group.Sum(x =>
                        {
                            return x.Quantity;
                        }),
                    ProductNameSnapshot = group.Key.ProductName,
                    VariantNameSnapshot = group.Key.VariantName,
                    UnitNameSnapshot = group.Key.UnitName
                });
            await db.SaveChangesAsync(ct);
            await stockLedger.RebuildVoucherAsync(document.Id, ct);
            int confirmed = await db.OrderStatuses.Where(x => x.NameEn == StoreOrderStatusNames.WarehouseConfirmed)
                .Select(x => x.Id).SingleAsync(ct);
            foreach (var order in orders)
            {
                order.IdVoucher = document.Id;
                order.IdStatus = confirmed;
            }

            db.VoucherAudits.Add(new VoucherAudit
            {
                VoucherId = checked((long)document.Id),
                VoucherNumber = checked((long)document.Id),
                WarehouseId = warehouse.Id,
                Action = "Created",
                ActorUserKey = actor,
                OccurredAtUtc = DateTime.UtcNow,
                Reason = document.Reason,
                AfterJson = await WarehouseVoucherSnapshot.CaptureAsync(db, document.Id, ct, ids)
            });
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return new StoreDispatchResult(true, null, document.Id, document.Id);
        }
        catch (InsufficientWarehouseStockException)
        {
            return Fail("insufficient-stock");
        }
        catch (DbUpdateException ex) when (ex.InnerException is Microsoft.Data.SqlClient.SqlException
        {
            Number: 2601 or 2627 or 547
        })
        {
            return Fail("orders-changed");
        }
        catch (Exception exception) when (IsDeadlock(exception))
        {
            return Fail("orders-changed");
        }
    }

    private static bool IsDeadlock(Exception exception)
    {
        for (Exception? current = exception; current is not null; current = current.InnerException)
            if (current is Microsoft.Data.SqlClient.SqlException { Number: 1205 })
                return true;
        return false;
    }

    private static StoreDispatchResult Fail(string reason)
    {
        return new(false, reason, 0, null);
    }

    private sealed record DispatchLine(
        decimal OrderId,
        decimal InventoryId,
        long UnitId,
        long PlanId,
        decimal Quantity,
        string ProductName,
        string? VariantName,
        string UnitName);
}
