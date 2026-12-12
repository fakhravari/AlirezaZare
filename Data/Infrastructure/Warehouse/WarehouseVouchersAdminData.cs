using Shop.Data.Application.Admin.Models;
using Shop.Data.Application.Warehouse.Models;
using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Application.Warehouse.Contracts;
using Shop.Data.Domain.Warehouse.Entities;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Helpers;
using Shop.Data.Application.Admin.Contracts;
using static Shop.Data.Application.Admin.Models.AdminOperationResult;

namespace Shop.Data.Infrastructure.Warehouse;

public sealed class WarehouseVouchersAdminData(
    ShopDbContext db,
    IWarehouseStockLedger stockLedger,
    System.Security.Claims.ClaimsPrincipal User) : IWarehouseVouchersAdminData
{
    public async Task<AdminOperationResult> List(long? warehouseId, string? status,
        string? q, DateOnly? from, DateOnly? to,
        int page = 1, int pageSize = AdminListQuery.DefaultPageSize, string? direction = null,
        CancellationToken cancellationToken = default)
    {
        if (!AdminListQuery.TryCreate(page, pageSize, q, out AdminPageRequest paging)
            || status is not (null or "D" or "F"))
            return Validation("فیلتر صفحه یا وضعیت سند معتبر نیست.");
        short? directionMultiplier = direction is null ? null : await db.Set<WarehouseVoucherDirection>().Where(item => item.Code == direction).Select(item => (short?)item.StockMultiplier).SingleOrDefaultAsync(cancellationToken);
        if (direction is not null && !directionMultiplier.HasValue) return Validation("جهت سند معتبر نیست.");
        if (from.HasValue && to.HasValue && from.Value > to.Value)
            return Validation("تاریخ شروع نمی‌تواند بعد از تاریخ پایان باشد.");
        bool canReceive = CanAccessDirection(1);
        bool canIssue = CanAccessDirection(-1);
        if ((!canReceive && !canIssue) || (directionMultiplier.HasValue && !CanAccessDirection(directionMultiplier.Value)))
            return Denied();

        long[] allowed = await AllowedWarehouseIdsAsync(cancellationToken);
        if (!User.IsInRole("system.full-access") && warehouseId.HasValue && !allowed.Contains(warehouseId.Value))
            return Denied();

        var query = db.Vouchers
            .AsNoTracking()
            .Select(document => new { document, warehouse = document.Warehouse, type = document.VoucherType, party = document.Party, plan = document.SalesPlanReference });

        if (direction is not null) query = query.Where(x => x.type.Direction == direction);
        else if (!canReceive) query = query.Where(x => x.type.DirectionReference.StockMultiplier == -1);
        else if (!canIssue) query = query.Where(x => x.type.DirectionReference.StockMultiplier == 1);
        if (warehouseId.HasValue) query = query.Where(x => x.document.IdWarehouse == warehouseId.Value);
        else if (!User.IsInRole("system.full-access"))
            query = query.Where(x => allowed.Contains(x.document.IdWarehouse));
        if (!string.IsNullOrWhiteSpace(status)) query = query.Where(x => x.document.StatusReference.Code == status);
        if (from.HasValue) query = query.Where(x => x.document.VoucherDate >= from.Value);
        if (to.HasValue) query = query.Where(x => x.document.VoucherDate <= to.Value);
        if (paging.Search.Length > 0)
            query = query.WhereSearch(x => (x.document.ExternalReference ?? "").Contains(paging.Search)
                                           || (x.document.CustomerOrderKey ?? "").Contains(paging.Search)
                                           || x.warehouse.Name.Contains(paging.Search) ||
                                           x.warehouse.Code.Contains(paging.Search)
                                           || x.warehouse.Company.Name.Contains(paging.Search) ||
                                           x.type.Name.Contains(paging.Search)
                                           || x.party.Name.Contains(paging.Search) ||
                                           x.plan.DisplayName.Contains(paging.Search));
        int total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(x => x.document.VoucherDate)
            .ThenByDescending(x => x.document.Id).Skip(paging.Offset).Take(paging.PageSize).Select(x =>
                new VoucherListItem(x.document.Id, x.document.IdWarehouse, x.document.IdVoucherType,
                    x.document.IdParty, x.document.IdSalesPlanReference, x.document.Id,
                    x.document.VoucherDate, x.document.CreatedAtUtc,
                    x.document.StatusReference.Code, x.document.StatusReference.NameFa,
                    x.warehouse.Company.Name + " / " + x.warehouse.Name,
                    x.type.Name, x.type.Direction, x.type.AffectsStock, x.type.IsSystemSalesDispatch,
                    x.type.IsSystemSalesDispatch &&
                    db.StoreCustomerOrders.Count(order => order.IdVoucher == x.document.Id) == db.StoreCustomerOrders.Count(order => order.IdVoucher == x.document.Id && order.StatusReference.NameEn == StoreOrderStatusNames.WarehouseConfirmed) &&
                    !db.StoreCustomerOrders.Any(order => order.IdVoucher == x.document.Id && (
                        !db.StoreOrderPayments.Any(payment => payment.IdOrder == order.Id && payment.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed && payment.Amount == order.TotalAmount && payment.PaidAtUtc != null))),
                    x.party.Name, x.plan.DisplayName, x.document.Reason, x.document.ExternalReference,
                    x.document.CustomerOrderKey)).ToListAsync(cancellationToken);

        return Success(AdminListQuery.CreateResult(items, total, paging));
    }

    public async Task<AdminOperationResult> Lookups(CancellationToken cancellationToken)
    {
        bool canReceive = CanAccessDirection(1);
        bool canIssue = CanAccessDirection(-1);
        if (!canReceive && !canIssue) return Denied();
        long[] allowed = await AllowedWarehouseIdsAsync(cancellationToken);
        var warehouseQuery = db.Warehouses.AsNoTracking().Where(x => x.IsActive);
        if (!User.IsInRole("system.full-access")) warehouseQuery = warehouseQuery.Where(x => allowed.Contains(x.Id));
        var warehouses = await warehouseQuery.OrderBy(x => x.Company.Name).ThenBy(x => x.Name)
            .Select(x => new
            {
                x.Id, x.Code, x.Name, x.IdCompany, CompanyName = x.Company.Name, x.IsSalesWarehouse,
                DefaultOwnerSalesPlanId = db.WarehouseStockOwners
                    .Where(link => link.IdWarehouse == x.Id && link.IsDefault).Select(link => (long?)link.IdSalesPlan)
                    .FirstOrDefault()
            }).ToListAsync(cancellationToken);
        var types = await db.VoucherTypes.AsNoTracking().Where(x =>
                x.IsActive && !x.IsSystemSalesDispatch &&
                ((canReceive && x.DirectionReference.StockMultiplier == 1) || (canIssue && x.DirectionReference.StockMultiplier == -1)))
            .OrderBy(x => x.Name)
            .Select(x => new { x.Id, x.Name, x.Direction, x.DirectionReference.StockMultiplier, x.AffectsStock, x.IsSystemSalesDispatch })
            .ToListAsync(cancellationToken);
        var partyQuery = db.WarehouseParties.AsNoTracking().Where(x => x.IsActive);
        if (!User.IsInRole("system.full-access"))
            partyQuery = partyQuery.Where(x => x.IdWarehouse == null || allowed.Contains(x.IdWarehouse.Value));
        var parties = await partyQuery.OrderBy(x => x.Name)
            .Select(x => new { x.Id, x.Name, PartyType = x.Type.Code, PartyTypeName = x.Type.Name, x.IdWarehouse }).ToListAsync(cancellationToken);
        var plans = await db.SalesPlanReferences.AsNoTracking().Where(x => x.IsActive).OrderBy(x => x.DisplayName)
            .Select(x => new { x.Id, x.StoreSalesPlanKey, x.DisplayName, x.IsRegular }).ToListAsync(cancellationToken);
        var units = await db.WarehouseProductUnits
            .AsNoTracking()
            .Select(productUnit => new { productUnit, unit = productUnit.Unit })
            .Where(productUnit => productUnit.productUnit.IsActive && productUnit.unit.IsActive)
            .Select(productUnit => new
            {
                productUnit.productUnit.IdProduct,
                productUnit.unit.Id,
                productUnit.unit.NameFa,
                productUnit.productUnit.ConversionFactor,
                productUnit.productUnit.IsBaseUnit
            })
            .ToListAsync(cancellationToken);
        var unitGroups = units.GroupBy(x => x.IdProduct).ToDictionary(group => group.Key,
            group => group.Select(x => new { x.Id, Name = x.NameFa, x.ConversionFactor, x.IsBaseUnit }).ToArray());
        var items = await db.InventoryItems
            .AsNoTracking()
            .SelectMany(inventoryItem => inventoryItem.Product.Units.Where(link => link.IsActive && link.IsBaseUnit),
                (inventoryItem, baseUnit) => new { inventoryItem, baseUnit })
            .Where(inventoryItem => inventoryItem.inventoryItem.IsActive &&
                                    inventoryItem.inventoryItem.Product.IsWarehouseEnabled &&
                                    (inventoryItem.inventoryItem.IdVariant == null
                                        ? !db.ProductVariants.Any(variant =>
                                            variant.IdProduct == inventoryItem.inventoryItem.IdProduct &&
                                            variant.IsActive)
                                        : inventoryItem.inventoryItem.ProductVariant != null &&
                                          inventoryItem.inventoryItem.ProductVariant.IsActive))
            .Select(inventoryItem => new
            {
                inventoryItem.inventoryItem.Id,
                inventoryItem.inventoryItem.IdProduct,
                IdProductVariant = inventoryItem.inventoryItem.IdVariant,
                ProductName = inventoryItem.inventoryItem.Product.NameFa,
                VariantName = inventoryItem.inventoryItem.ProductVariant == null
                    ? null
                    : inventoryItem.inventoryItem.ProductVariant.VariantName.Name,
                IdBaseUnit = inventoryItem.baseUnit.IdUnit
            })
            .OrderBy(item => item.ProductName)
            .ThenBy(item => item.VariantName)
            .ToListAsync(cancellationToken);
        long[] variantIds = items.Where(item => item.IdProductVariant.HasValue)
            .Select(item => item.IdProductVariant!.Value).Distinct().ToArray();
        var variantAttributes = await db.ProductVariantAttributeValues
            .AsNoTracking()
            .Select(link => new { link, value = link.AttributeValue, attribute = link.AttributeValue.Attribute })
            .Where(linkValueAttribute => variantIds.Contains(linkValueAttribute.link.IdProductVariant))
            .OrderBy(linkValueAttribute => linkValueAttribute.attribute.SortOrder)
            .ThenBy(linkValueAttribute => linkValueAttribute.attribute.Id)
            .Select(linkValueAttribute => new
            {
                linkValueAttribute.link.IdProductVariant,
                linkValueAttribute.attribute.Label,
                linkValueAttribute.value.DisplayValue
            })
            .ToListAsync(cancellationToken);
        var attributesByVariant = variantAttributes.GroupBy(item => item.IdProductVariant)
            .ToDictionary(group => group.Key,
                group => group.Select(item => new { label = item.Label, value = item.DisplayValue }).ToArray());
        var inventoryItems = items.Select(item => new
        {
            item.Id,
            item.IdProduct,
            item.IdProductVariant,
            item.ProductName,
            item.VariantName,
            VariantAttributes = item.IdProductVariant.HasValue
                ? attributesByVariant.GetValueOrDefault(item.IdProductVariant.Value) ?? []
                : [],
            item.IdBaseUnit,
            Units = unitGroups.GetValueOrDefault(item.IdProduct) ?? []
        });
        long[] warehouseIds = warehouses.Select(w => w.Id).ToArray();
        var ownerLinks = await db.WarehouseStockOwners.AsNoTracking().Where(x => warehouseIds.Contains(x.IdWarehouse))
            .ToListAsync(cancellationToken);

        var statuses = await db.VoucherStatuses.AsNoTracking().OrderBy(x => x.Code)
            .Select(x => new { x.Code, x.NameFa, x.NameEn }).ToListAsync(cancellationToken);
        var directions = await db.Set<WarehouseVoucherDirection>().AsNoTracking().Where(x => (canReceive && x.StockMultiplier == 1) || (canIssue && x.StockMultiplier == -1)).OrderBy(x => x.SortOrder).Select(x => new { x.Code, x.StockMultiplier }).ToListAsync(cancellationToken);
        return Success(new { warehouses, types, parties, plans, inventoryItems, ownerLinks, statuses, directions });
    }

    public async Task<AdminOperationResult> Detail(decimal id, CancellationToken cancellationToken)
    {
        Voucher? document = await db.Vouchers.AsNoTracking().Include(x => x.Lines).Include(x => x.StatusReference)
            .SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (document is null) return Missing();

        if (!await CanAccessWarehouseAsync(document.IdWarehouse, cancellationToken) ||
            !await CanAccessVoucherTypeAsync(document.IdVoucherType, cancellationToken)) return Denied();

        return Success(new VoucherDetail(document.Id, document.IdWarehouse, document.IdVoucherType, document.IdParty,
            document.IdSalesPlanReference, document.Id, document.VoucherDate, document.StatusReference.Code,
            document.Reason, document.ExternalReference, document.CustomerOrderKey, document.CreatedByUserKey,
            document.CreatedAtUtc,
            document.UpdatedByUserKey, document.UpdatedAtUtc,
            document.Lines.OrderBy(x => { return x.Id; })
                .Select(x => { return new VoucherLineDetail(x.IdInventoryItem, x.IdUnit,
                        x.IdSalesPlanReference ?? document.IdSalesPlanReference,
                        x.Quantity, x.ConversionFactor, x.BaseQuantity, x.ProductNameSnapshot, x.VariantNameSnapshot,
                        x.UnitNameSnapshot); }).ToArray()));
    }

    public async Task<AdminOperationResult> Create(SaveVoucherInput input,
        CancellationToken cancellationToken)
    {
        return await ExecuteWithDeadlockHandlingAsync(() => CreateCore(input, cancellationToken));
    }

    private async Task<AdminOperationResult> CreateCore(SaveVoucherInput input, CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken);
        if (!await CanAccessWarehouseAsync(input.WarehouseId, cancellationToken)) return Denied();

        AdminOperationResult? lineFailure = ValidateLines(input.Lines);
        if (lineFailure is not null) return lineFailure;

        AdminOperationResult? failure = await ValidateHeaderAsync(input, cancellationToken);
        if (failure is not null) return failure;

        if (!await ValidLinePlansAsync(input, cancellationToken))
            return Validation("طرح یکی از اقلام به انبار اختصاص ندارد یا غیرفعال است.");

        PreparedLine[] lines = await PrepareLinesAsync(input.Lines!, cancellationToken);
        if (lines.Length != input.Lines!.Count)
            return Validation("کالا یا واحد انتخاب‌شده برای یکی از اقلام معتبر نیست.");

        if (input.Status == "F")
            await stockLedger.LockBalancesAsync(input.WarehouseId,
                lines.Select(line => (line.InventoryItemId, line.SalesPlanId ?? input.SalesPlanId)).ToArray(),
                cancellationToken);
        var document = new Voucher
        {
            IdWarehouse = input.WarehouseId,
            IdVoucherType = input.VoucherTypeId,
            IdParty = input.PartyId,
            IdSalesPlanReference = input.SalesPlanId,
            VoucherDate = input.VoucherDate,
            IdVoucherStatus = await db.VoucherStatuses.Where(x => x.Code == input.Status).Select(x => x.Id)
                .SingleAsync(cancellationToken),
            ExternalReference = input.ExternalReference?.Trim(),
            Reason = string.IsNullOrWhiteSpace(input.Reason) ? null : input.Reason.Trim(),
            CreatedByUserKey = CurrentUserKey(),
            CreatedAtUtc = DateTime.UtcNow
        };
        db.Vouchers.Add(document);
        await db.SaveChangesAsync(cancellationToken);

        AddLines(document.Id, lines);
        await db.SaveChangesAsync(cancellationToken);

        try
        {
            await RebuildStockAsync(document.Id, cancellationToken);
            db.VoucherAudits.Add(new VoucherAudit
            {
                VoucherId = checked((long)document.Id),
                VoucherNumber = checked((long)document.Id),
                WarehouseId = document.IdWarehouse,
                Action = "Created",
                ActorUserKey = CurrentActorKey(),
                OccurredAtUtc = DateTime.UtcNow,
                Reason = document.Reason,
                AfterJson = await WarehouseVoucherSnapshot.CaptureAsync(db, document.Id, cancellationToken)
            });
            await db.SaveChangesAsync(cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            return Success(new { document.Id, VoucherNumber = document.Id, message = "سند انبار ثبت شد." });
        }
        catch (InsufficientWarehouseStockException)
        {
            return Conflict(new { detail = "موجودی این عملیات منفی می‌شود و سند ذخیره نشد." });
        }
    }

    public async Task<AdminOperationResult> Update(decimal id, SaveVoucherInput input,
        CancellationToken cancellationToken)
    {
        return await ExecuteWithDeadlockHandlingAsync(() => UpdateCore(id, input, cancellationToken));
    }

    private async Task<AdminOperationResult> UpdateCore(decimal id, SaveVoucherInput input,
        CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken);
        int claimed = await db.Vouchers.Where(x => x.Id == id)
            .ExecuteUpdateAsync(
                update =>
                {
                    update.SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow);
                }, cancellationToken);
        if (claimed == 0) return Missing();

        Voucher? document = await db.Vouchers.SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (document is null) return Missing();

        if (!await CanAccessVoucherTypeAsync(document.IdVoucherType, cancellationToken) ||
            !await CanAccessWarehouseAsync(document.IdWarehouse, cancellationToken)
            || !await CanAccessWarehouseAsync(input.WarehouseId, cancellationToken)) return Denied();

        if (await db.VoucherTypes.AnyAsync(x => x.Id == document.IdVoucherType && x.IsSystemSalesDispatch, cancellationToken))
            return Conflict(new { detail = "حوالهٔ فروش قابل ویرایش نیست." });

        AdminOperationResult? lineFailure = ValidateLines(input.Lines);
        if (lineFailure is not null) return lineFailure;

        if (await IsPaidOrderLinkedAsync(id, cancellationToken))
            return Conflict(new { detail = "سند متصل به سفارش از مسیر مدیریت سفارش تغییر می‌کند." });

        AdminOperationResult? failure = await ValidateHeaderAsync(input, cancellationToken);
        if (failure is not null) return failure;

        if (!await ValidLinePlansAsync(input, cancellationToken))
            return Validation("طرح یکی از اقلام به انبار اختصاص ندارد یا غیرفعال است.");

        PreparedLine[] lines = await PrepareLinesAsync(input.Lines!, cancellationToken);
        if (lines.Length != input.Lines!.Count)
            return Validation("کالا یا واحد انتخاب‌شده برای یکی از اقلام معتبر نیست.");

        try
        {
            string before = await WarehouseVoucherSnapshot.CaptureAsync(db, id, cancellationToken);
            long[] previousLineIds = await db.VoucherLines.Where(x => x.IdVoucher == id).Select(x => x.Id)
                .ToArrayAsync(cancellationToken);
            document.IdWarehouse = input.WarehouseId;
            document.IdVoucherType = input.VoucherTypeId;
            document.IdParty = input.PartyId;
            document.IdSalesPlanReference = input.SalesPlanId;
            document.VoucherDate = input.VoucherDate;
            document.IdVoucherStatus = await db.VoucherStatuses.Where(x => x.Code == input.Status).Select(x => x.Id)
                .SingleAsync(cancellationToken);
            document.ExternalReference = input.ExternalReference?.Trim();
            document.Reason = string.IsNullOrWhiteSpace(input.Reason) ? null : input.Reason.Trim();
            document.UpdatedByUserKey = CurrentUserKey();
            document.UpdatedAtUtc = DateTime.UtcNow;
            AddLines(id, lines);
            await db.SaveChangesAsync(cancellationToken);

            await stockLedger.RebuildVoucherAsync(id, cancellationToken, previousLineIds);
            await db.VoucherLines.Where(x => x.IdVoucher == id && previousLineIds.Contains(x.Id))
                .ExecuteDeleteAsync(cancellationToken);
            db.VoucherAudits.Add(new VoucherAudit
            {
                VoucherId = checked((long)document.Id),
                VoucherNumber = checked((long)document.Id),
                WarehouseId = document.IdWarehouse,
                Action = "Updated",
                ActorUserKey = CurrentActorKey(),
                OccurredAtUtc = DateTime.UtcNow,
                Reason = document.Reason,
                BeforeJson = before,
                AfterJson = await WarehouseVoucherSnapshot.CaptureAsync(db, id, cancellationToken)
            });
            await db.SaveChangesAsync(cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            return Success(new
                { document.Id, VoucherNumber = document.Id, message = "سند و گردش موجودی باهم به‌روزرسانی شدند." });
        }
        catch (InsufficientWarehouseStockException)
        {
            return Conflict(new { detail = "ویرایش سند باعث منفی‌شدن موجودی می‌شود؛ تغییر ثبت نشد." });
        }
    }

    public async Task<AdminOperationResult> Delete(decimal id, CancellationToken cancellationToken)
    {
        return await ExecuteWithDeadlockHandlingAsync(() => DeleteCore(id, cancellationToken));
    }

    private async Task<AdminOperationResult> DeleteCore(decimal id, CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, cancellationToken);
        int claimed = await db.Vouchers.Where(x => x.Id == id)
            .ExecuteUpdateAsync(
                update =>
                {
                    update.SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow);
                }, cancellationToken);
        if (claimed == 0) return Missing();

        Voucher? document = await db.Vouchers.SingleOrDefaultAsync(x => x.Id == id, cancellationToken);
        if (document is null) return Missing();

        if (!await CanAccessWarehouseAsync(document.IdWarehouse, cancellationToken) ||
            !await CanAccessVoucherTypeAsync(document.IdVoucherType, cancellationToken)) return Denied();

        bool salesDispatch = await db.VoucherTypes.AnyAsync(x => x.Id == document.IdVoucherType && x.IsSystemSalesDispatch, cancellationToken);
        var orders = await db.StoreCustomerOrders.FromSqlInterpolated($"SELECT * FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK) WHERE [IdVoucher] = {id}").OrderBy(x => x.Id).ToListAsync(cancellationToken);
        int? paidOrderStatusId = null;
        if (salesDispatch)
        {
            int? confirmedStatusId = await db.OrderStatuses.Where(status => status.NameEn == StoreOrderStatusNames.WarehouseConfirmed).Select(status => (int?)status.Id).SingleOrDefaultAsync(cancellationToken);
            if (orders.Any(order => order.IdStatus != confirmedStatusId))
                return Conflict(new { detail = "حذف حواله فقط وقتی مجاز است که همهٔ سفارش‌های مرتبط در وضعیت تأیید انبار باشند." });
            decimal[] orderIds = orders.Select(order => order.Id).ToArray();
            var payments = await db.StoreOrderPayments.Where(payment => orderIds.Contains(payment.IdOrder) && payment.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed && payment.PaidAtUtc != null).ToListAsync(cancellationToken);
            if (orders.Any(order => !payments.Any(payment => payment.IdOrder == order.Id && payment.Amount == order.TotalAmount)))
                return Conflict(new { detail = "پرداخت تأییدشده و هم‌مبلغ برای همهٔ سفارش‌های حواله لازم است." });
            paidOrderStatusId = await db.OrderStatuses.Where(status => status.NameEn == StoreOrderStatusNames.PaymentConfirmed).Select(status => (int?)status.Id).SingleOrDefaultAsync(cancellationToken);
            if (!paidOrderStatusId.HasValue)
                return Conflict(new { detail = "وضعیت پرداخت تأییدشده معتبر نیست." });
        }
        else
        {
            if (!await db.VoucherStatuses.AnyAsync(x => x.Id == document.IdVoucherStatus && x.Code == "D", cancellationToken))
                return Conflict(new { detail = "برای حذف سند، ابتدا وضعیت آن را به موقت تغییر دهید." });
            if (orders.Count != 0) return Conflict(new { detail = "سند متصل به سفارش از مسیر مدیریت سفارش تغییر می‌کند." });
        }

        try
        {
            string before = await WarehouseVoucherSnapshot.CaptureAsync(db, id, cancellationToken, salesDispatch ? orders.Select(order => order.Id).ToArray() : null);
            await ReverseMovementsAndClearLinesAsync(id, cancellationToken);
            foreach (var order in orders) { order.IdVoucher = null; order.IdStatus = paidOrderStatusId!.Value; }
            if (salesDispatch) await db.SaveChangesAsync(cancellationToken);
            db.VoucherAudits.Add(new VoucherAudit
            {
                VoucherId = checked((long)document.Id),
                VoucherNumber = checked((long)document.Id),
                WarehouseId = document.IdWarehouse,
                Action = "Deleted",
                ActorUserKey = CurrentActorKey(),
                OccurredAtUtc = DateTime.UtcNow,
                Reason = document.Reason,
                BeforeJson = before
            });
            db.Vouchers.Remove(document);
            await db.SaveChangesAsync(cancellationToken);

            await transaction.CommitAsync(cancellationToken);

            return Success(new { deleted = true });
        }
        catch (InsufficientWarehouseStockException)
        {
            return Conflict(new { detail = "بازگردانی گردش این سند موجودی منفی ایجاد می‌کند؛ حذف نشد." });
        }
    }

    private static async Task<AdminOperationResult> ExecuteWithDeadlockHandlingAsync(
        Func<Task<AdminOperationResult>> operation)
    {
        try
        {
            return await operation();
        }
        catch (Exception exception) when (IsDeadlock(exception))
        {
            return Conflict(new { detail = "عملیات هم‌زمان دیگری در حال تغییر اطلاعات انبار است. لطفاً دوباره تلاش کنید." });
        }
    }

    private static bool IsDeadlock(Exception exception)
    {
        for (Exception? current = exception; current is not null; current = current.InnerException)
            if (current is Microsoft.Data.SqlClient.SqlException { Number: 1205 })
                return true;
        return false;
    }

    private async Task<AdminOperationResult?> ValidateHeaderAsync(SaveVoucherInput input,
        CancellationToken cancellationToken)
    {
        if (input.WarehouseId < 1 || input.VoucherTypeId < 1 || input.PartyId < 1 || input.SalesPlanId < 1
            || input.VoucherDate == default || input.VoucherDate > DateOnly.FromDateTime(DateTime.Today)
            || input.Status is not ("D" or "F") || (input.Reason?.Trim().Length ?? 0) > 1000
            || (input.ExternalReference?.Trim().Length ?? 0) > 128)
        {
            return Validation(
                "انبار، نوع سند، مرجع، طرح، تاریخ و وضعیت را درست تکمیل کنید؛ توضیحات نمی‌تواند بیش از ۱۰۰۰ نویسه باشد.");
        }

        bool valid = await db.Warehouses.AnyAsync(x => x.Id == input.WarehouseId && x.IsActive, cancellationToken)
                     && await db.VoucherTypes.AnyAsync(x => x.Id == input.VoucherTypeId && x.IsActive,
                         cancellationToken)
                     && await db.WarehouseParties.AnyAsync(x => x.Id == input.PartyId && x.IsActive, cancellationToken)
                     && await db.SalesPlanReferences.AnyAsync(x => x.Id == input.SalesPlanId && x.IsActive,
                         cancellationToken);
        if (!valid)
        {
            return Validation("یکی از انبار، نوع سند، مرجع یا طرح فروش غیرفعال است.");
        }

        if (!await db.WarehouseStockOwners.AnyAsync(
                x => x.IdWarehouse == input.WarehouseId && x.IdSalesPlan == input.SalesPlanId, cancellationToken))
            return Validation("مالک انتخاب‌شده به این انبار اختصاص داده نشده است.");

        long? linkedWarehouseId = await db.WarehouseParties.AsNoTracking().Where(x => x.Id == input.PartyId)
            .Select(x => x.IdWarehouse).SingleOrDefaultAsync(cancellationToken);
        if (linkedWarehouseId.HasValue && !await CanAccessWarehouseAsync(linkedWarehouseId.Value, cancellationToken))
            return Denied();

        var selectedType = await db.VoucherTypes.AsNoTracking().Where(x => x.Id == input.VoucherTypeId)
            .Select(x => new { x.IsSystemSalesDispatch, x.DirectionReference.StockMultiplier }).SingleAsync(cancellationToken);
        if (!CanAccessDirection(selectedType.StockMultiplier)) return Denied();
        if (selectedType.IsSystemSalesDispatch)
            return Validation("حوالهٔ فروش فقط از صفحهٔ صدور حوالهٔ سفارش‌ها صادر می‌شود.");

        return null;
    }

    private AdminOperationResult? ValidateLines(IReadOnlyList<VoucherLineInput>? lines)
    {
        if (lines is null || lines.Count is < 1 or > 200 || lines.Any(
                x => { return x.InventoryItemId < 1 || x.UnitId < 1 || x.Quantity <= 0 ||
                           x.Quantity > 999999999999999.999m; }))
            return Validation("سند باید یک تا ۲۰۰ قلم با مقدار مثبت داشته باشد.");

        return null;
    }

    private async Task<bool> ValidLinePlansAsync(SaveVoucherInput input, CancellationToken cancellationToken)
    {
        long[] plans = input.Lines!
            .Select(line => { return line.SalesPlanId ?? input.SalesPlanId; }).Distinct().ToArray();
        int count = await db.WarehouseStockOwners
            .AsNoTracking()
            .Select(owner => new { owner, plan = owner.SalesPlan })
            .Where(ownerPlan => ownerPlan.owner.IdWarehouse == input.WarehouseId && ownerPlan.plan.IsActive &&
                                plans.Contains(ownerPlan.plan.Id))
            .Select(ownerPlan => ownerPlan.plan.Id)
            .CountAsync(cancellationToken);

        return count == plans.Length;
    }

    private async Task<PreparedLine[]> PrepareLinesAsync(IReadOnlyList<VoucherLineInput> input,
        CancellationToken cancellationToken)
    {
        var itemIds = input.Select(x => { return x.InventoryItemId; }).ToArray();
        var inventoryItems = await db.InventoryItems.AsNoTracking().Include(x => x.Product)
            .Include(x => x.ProductVariant).ThenInclude(x => x!.VariantName).Where(x => itemIds.Contains(x.Id) &&
                x.IsActive && x.Product.IsWarehouseEnabled &&
                (x.IdVariant == null
                    ? !db.ProductVariants.Any(variant => variant.IdProduct == x.IdProduct && variant.IsActive)
                    : x.ProductVariant != null && x.ProductVariant.IsActive))
            .ToDictionaryAsync(x => { return x.Id; },
                cancellationToken);
        var productIds = inventoryItems.Values
            .Select(x => { return x.IdProduct; })
            .Distinct().ToArray();
        var selectedUnits = await db.WarehouseProductUnits
            .AsNoTracking()
            .Select(productUnit => new { productUnit, unit = productUnit.Unit })
            .Where(productUnit => productIds.Contains(productUnit.productUnit.IdProduct) &&
                                  productUnit.productUnit.IsActive && productUnit.unit.IsActive)
            .Select(productUnit => new
            {
                productUnit.productUnit.IdProduct,
                productUnit.productUnit.IdUnit,
                productUnit.productUnit.ConversionFactor,
                productUnit.unit.NameFa
            })
            .ToListAsync(cancellationToken);

        var result = new List<PreparedLine>();
        foreach (VoucherLineInput line in input)
        {
            if (!inventoryItems.TryGetValue(line.InventoryItemId, out InventoryItem? item) || item is null) return [];

            var unit = selectedUnits.SingleOrDefault(x => x.IdProduct == item.IdProduct && x.IdUnit == line.UnitId);
            if (unit is null) return [];

            decimal quantity = decimal.Truncate(line.Quantity * 1000m) / 1000m;
            decimal baseQuantity = decimal.Truncate(quantity * unit.ConversionFactor * 1000m) / 1000m;
            if (quantity <= 0 || baseQuantity <= 0 || baseQuantity > 999999999999999.999m) return [];

            result.Add(new PreparedLine(item.Id, unit.IdUnit, line.SalesPlanId, quantity, unit.ConversionFactor,
                baseQuantity,
                item.Product.NameFa, item.ProductVariant?.VariantName.Name, unit.NameFa));
        }

        return result.ToArray();
    }

    private void AddLines(decimal voucherId, IEnumerable<PreparedLine> lines)
    {
        foreach (PreparedLine line in lines)
            db.VoucherLines.Add(new VoucherLine
            {
                IdVoucher = voucherId,
                IdInventoryItem = line.InventoryItemId,
                IdUnit = line.UnitId,
                IdSalesPlanReference = line.SalesPlanId,
                Quantity = line.Quantity,
                ConversionFactor = line.ConversionFactor,
                BaseQuantity = line.BaseQuantity,
                ProductNameSnapshot = line.ProductName,
                VariantNameSnapshot = line.VariantName,
                UnitNameSnapshot = line.UnitName
            });
    }

    private Task RebuildStockAsync(decimal voucherId, CancellationToken cancellationToken)
    {
        return stockLedger.RebuildVoucherAsync(voucherId, cancellationToken);
    }

    private async Task ReverseMovementsAndClearLinesAsync(decimal voucherId, CancellationToken cancellationToken)
    {
        await stockLedger.ReverseMovementsAsync(voucherId, cancellationToken);
        await db.VoucherLines.Where(x => x.IdVoucher == voucherId).ExecuteDeleteAsync(cancellationToken);
    }

    private bool CanAccessDirection(short multiplier)
    {
        if (User.IsInRole("system.full-access")) return true;
        string? feature = multiplier switch { 1 => "receipts", -1 => "dispatches", _ => null };
        return feature is not null && User.HasClaim("admin_permission", $"Warehouse:Features:Index:{feature}");
    }

    private async Task<bool> CanAccessVoucherTypeAsync(long id, CancellationToken cancellationToken)
    {
        short? multiplier = await db.VoucherTypes.AsNoTracking().Where(type => type.Id == id)
            .Select(type => (short?)type.DirectionReference.StockMultiplier).SingleOrDefaultAsync(cancellationToken);
        return multiplier.HasValue && CanAccessDirection(multiplier.Value);
    }

    private async Task<bool> CanAccessWarehouseAsync(long id, CancellationToken cancellationToken)
    {
        return User.IsInRole("system.full-access") || await db.AdminSystemUserWarehouses.AsNoTracking()
            .AnyAsync(x => x.IdUser == CurrentUserId() && x.IdWarehouse == id, cancellationToken);
    }

    private Task<bool> IsPaidOrderLinkedAsync(decimal voucherId, CancellationToken cancellationToken)
    {
        return db.StoreCustomerOrders.AnyAsync(x => x.IdVoucher == voucherId, cancellationToken);
    }

    private async Task<long[]> AllowedWarehouseIdsAsync(CancellationToken cancellationToken)
    {
        if (User.IsInRole("system.full-access"))
            return (await db.Warehouses.AsNoTracking().Select(warehouse => warehouse.Id).ToListAsync(cancellationToken))
                .ToArray();

        return (await db.AdminSystemUserWarehouses
                .AsNoTracking()
                .Where(access => access.IdUser == CurrentUserId())
                .Select(access => access.IdWarehouse)
                .ToListAsync(cancellationToken))
            .ToArray();
    }

    private long CurrentUserId()
    {
        return long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out long id) ? id : 0;
    }

    private string CurrentUserKey()
    {
        return User.FindFirstValue(ClaimTypes.NameIdentifier) ?? User.Identity?.Name ?? "system";
    }

    private string CurrentActorKey()
    {
        return $"{CurrentUserKey()}:{User.Identity?.Name ?? "system"}";
    }

    private sealed record PreparedLine(
        decimal InventoryItemId,
        long UnitId,
        long? SalesPlanId,
        decimal Quantity,
        decimal ConversionFactor,
        decimal BaseQuantity,
        string ProductName,
        string? VariantName,
        string UnitName);

    private sealed record VoucherListItem(
        decimal Id,
        long WarehouseId,
        long VoucherTypeId,
        long PartyId,
        long SalesPlanId,
        decimal VoucherNumber,
        DateOnly VoucherDate,
        DateTime CreatedAtUtc,
        string Status,
        string StatusName,
        string Warehouse,
        string VoucherType,
        string Direction,
        bool AffectsStock,
        bool IsSystemSalesDispatch,
        bool CanCancelSalesDispatch,
        string Party,
        string SalesPlan,
        string? Reason,
        string? ExternalReference,
        string? OrderKey);

    private sealed record VoucherDetail(
        decimal Id,
        long WarehouseId,
        long VoucherTypeId,
        long PartyId,
        long SalesPlanId,
        decimal VoucherNumber,
        DateOnly VoucherDate,
        string Status,
        string? Reason,
        string? ExternalReference,
        string? OrderKey,
        string CreatedBy,
        DateTime CreatedAt,
        string? UpdatedBy,
        DateTime? UpdatedAt,
        IReadOnlyList<VoucherLineDetail> Lines);

    private sealed record VoucherLineDetail(
        decimal InventoryItemId,
        long UnitId,
        long SalesPlanId,
        decimal Quantity,
        decimal ConversionFactor,
        decimal BaseQuantity,
        string ProductName,
        string? VariantName,
        string UnitName);
}
