using Shop.Data.Application.Store.Models;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;
using System.Text.Json;
using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreOrdersAdminData(ShopDbContext db) : IStoreOrdersAdminData
{
    private sealed record OrderItemRow(
        decimal Id,
        decimal IdOrder,
        decimal IdProduct,
        long IdSalesPlan,
        string ProductName,
        string? VariantName,
        int Quantity,
        long? IdVariant,
        decimal IdPriceVersion,
        decimal PriceAmount,
        decimal DiscountPercent,
        decimal FinalPriceAmount,
        bool IsActive,
        DateTime CreatedAtUtc,
        string? ChangeReason,
        string SalesPlanName);

    private sealed record AccessoryReferenceRow(
        decimal IdOrder,
        decimal IdProduct,
        long IdSalesPlan,
        decimal IdPriceVersion,
        long? IdVariant,
        decimal IdAccessory,
        decimal PriceAmount,
        decimal BaseAmount,
        decimal DiscountPercent,
        decimal FinalPriceAmount,
        bool IsActive,
        DateTime CreatedAtUtc,
        string? ChangeReason,
        string AccessoryName);

    public async Task<IReadOnlyList<OrderStatusData>> ReadStatusesAsync(CancellationToken ct)
    {
        var statuses = await db.OrderStatuses.AsNoTracking().OrderBy(x => x.Id)
            .Select(x => new { x.Id, x.NameFa, x.NameEn }).ToListAsync(ct);
        return statuses.Select(x =>
            new OrderStatusData(x.Id, StoreOrderStatusNames.CodeFromNameEn(x.NameEn), x.NameFa, x.NameEn)).ToArray();
    }

    public async Task<IReadOnlyList<PaymentBankData>> ReadPaymentBanksAsync(CancellationToken ct)
    {
        return await db.StoreBanks.AsNoTracking().Where(x => x.IsActive)
            .OrderBy(x => x.Id).Select(x => new PaymentBankData(x.Id, x.NameFa)).ToArrayAsync(ct);
    }

    public async Task<ManualPaymentStatus> ConfirmManualPaymentAsync(decimal id, ManualPaymentInput input,
        CancellationToken ct)
    {
        string reference = input.IdRef?.Trim() ?? "";
        string transactionId = input.IdTransaction?.Trim() ?? "";
        if (input.IdBank <= 0 || reference.Length is < 3 or > 200 || transactionId.Length is < 3 or > 200 ||
            reference.Any(char.IsControl) || transactionId.Any(char.IsControl) || input.Amount <= 0 ||
            decimal.Truncate(input.Amount) != input.Amount || input.PaidAt <= DateTimeOffset.UnixEpoch ||
            input.PaidAt > DateTimeOffset.UtcNow.AddMinutes(5)) return ManualPaymentStatus.Invalid;

        decimal? couponId = await db.StoreCustomerOrders.AsNoTracking().Where(x => x.Id == id).Select(x => x.IdCoupon)
            .SingleOrDefaultAsync(ct);
        await using var transaction =
            await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        var coupon = couponId.HasValue ? await CouponPaymentUsage.LockAsync(db, couponId.Value, ct) : null;
        var order = await StoreOrderLocks.ForUpdate(db, id).Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
        if (order is null || order.IdCoupon != couponId ||
            order.StatusReference.NameEn != StoreOrderStatusNames.PendingPayment || order.TotalAmount != input.Amount ||
            !await db.StoreCustomerOrderItems.AnyAsync(x => x.IdOrder == id, ct)) return ManualPaymentStatus.Conflict;
        var payments = OrderPaymentLocks.ForOrder(db, id);
        var recordedPayment = await payments.SingleOrDefaultAsync(x => x.IdStatus == OrderPaymentStatus.Paid, ct);
        if (recordedPayment is not null)
        {
            if (!couponId.HasValue || recordedPayment.IdBank != input.IdBank || recordedPayment.IdRef != reference ||
                recordedPayment.IdTransaction != transactionId || recordedPayment.Amount != input.Amount ||
                recordedPayment.PaidAtUtc is null) return ManualPaymentStatus.Conflict;
            if (!CouponPaymentUsage.IsEligible(coupon, order.IdProfile, DateOnly.FromDateTime(DateTime.UtcNow)))
                return ManualPaymentStatus.CouponUnavailable;
            if (await CouponPaymentUsage.PaidOrders(db).CountAsync(x => x.IdCoupon == couponId, ct) >
                coupon!.UsageLimit) return ManualPaymentStatus.CouponLimitReached;
            order.IdStatus = await db.OrderStatuses.Where(x => x.NameEn == StoreOrderStatusNames.PaymentConfirmed)
                .Select(x => x.Id).SingleAsync(ct);
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return ManualPaymentStatus.Updated;
        }

        if (!await db.StoreBanks.AnyAsync(x => x.Id == input.IdBank && x.IsActive, ct))
            return ManualPaymentStatus.Invalid;
        bool activeAttempt = await payments.AnyAsync(x => x.IdTransaction != null, ct);
        if (activeAttempt) return ManualPaymentStatus.Conflict;
        if (await db.StoreOrderPayments.AnyAsync(x => x.IdRef == reference || x.IdTransaction == transactionId, ct))
            return ManualPaymentStatus.DuplicateReference;
        decimal subtotal = await db.StoreCustomerOrderItems.Where(item => item.IdOrder == id).Select(item =>
                (item.PriceVersion.FinalPriceAmount + (db.StoreOrderAccessories
                    .Where(accessory => accessory.IdOrder == id && accessory.IdProduct == item.IdProduct &&
                                        accessory.IdSalesPlan == item.IdSalesPlan)
                    .Select(accessory => (decimal?)accessory.PriceVersion.FinalPriceAmount).Sum() ?? 0m)) *
                item.Quantity)
            .SumAsync(ct);
        if (subtotal != order.SubtotalAmount) return ManualPaymentStatus.Conflict;

        DateTime now = DateTime.UtcNow;
        ManualPaymentStatus couponResult = ManualPaymentStatus.Updated;
        if (couponId.HasValue && !CouponPaymentUsage.IsEligible(coupon, order.IdProfile, DateOnly.FromDateTime(now)))
            couponResult = ManualPaymentStatus.CouponUnavailable;
        else if (couponId.HasValue &&
                 await CouponPaymentUsage.PaidOrders(db).CountAsync(x => x.IdCoupon == couponId, ct) >=
                 coupon!.UsageLimit) couponResult = ManualPaymentStatus.CouponLimitReached;
        var attempt = new StoreOrderPayment
        {
            IdOrder = id, IdBank = input.IdBank, IdRequest = Guid.NewGuid(), Amount = input.Amount,
            IdStatus = OrderPaymentStatus.Paid, IdTransaction = transactionId, IdRef = reference,
            PaidAtUtc = input.PaidAt.UtcDateTime, CreatedAtUtc = now, UpdatedAtUtc = now
        };
        db.StoreOrderPayments.Add(attempt);
        if (couponResult == ManualPaymentStatus.Updated)
            order.IdStatus = await db.OrderStatuses.Where(x => x.NameEn == StoreOrderStatusNames.PaymentConfirmed)
                .Select(x => x.Id).SingleAsync(ct);
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);

        return couponResult;
    }

    public async Task<ManualPaymentStatus> RejectPaymentAsync(decimal id, CancellationToken ct)
    {
        decimal? couponId = await db.StoreCustomerOrders.AsNoTracking().Where(x => x.Id == id).Select(x => x.IdCoupon)
            .SingleOrDefaultAsync(ct);
        await using var transaction =
            await db.Database.BeginTransactionAsync(System.Data.IsolationLevel.Serializable, ct);
        if (couponId.HasValue) await CouponPaymentUsage.LockAsync(db, couponId.Value, ct);
        var order = await StoreOrderLocks.ForUpdate(db, id).Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
        if (order is null || order.IdCoupon != couponId ||
            order.StatusReference.NameEn != StoreOrderStatusNames.PaymentConfirmed ||
            order.IdVoucher is not null) return ManualPaymentStatus.Conflict;
        var attempt = await OrderPaymentLocks.ForOrder(db, id).SingleOrDefaultAsync(
            x => x.IdStatus == OrderPaymentStatus.Paid && x.Amount == order.TotalAmount && x.PaidAtUtc != null, ct);
        if (attempt is null) return ManualPaymentStatus.Conflict;
        if (!await db.StoreBanks.AnyAsync(x => x.Id == 56 && x.Code == "manualapproval", ct))
            return ManualPaymentStatus.Conflict;
        int orderStatus = await db.OrderStatuses.Where(x => x.NameEn == StoreOrderStatusNames.PendingPayment)
            .Select(x => x.Id).SingleAsync(ct);
        attempt.IdStatus = OrderPaymentStatus.Created;
        attempt.IdBank = 56;
        attempt.IdRef = null;
        attempt.IdTransaction = null;
        attempt.PaidAtUtc = null;
        attempt.UpdatedAtUtc = DateTime.UtcNow;
        order.IdStatus = orderStatus;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return ManualPaymentStatus.Updated;
    }

    public async Task<ShippingStatusUpdateStatus> UpdateShippingStatusAsync(decimal id, string expectedStatus,
        string status, CancellationToken ct)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(ct);
        var order = await db.StoreCustomerOrders
            .FromSqlInterpolated($"SELECT * FROM [Store].[Order] WITH (UPDLOCK, ROWLOCK) WHERE [Id] = {id}")
            .Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
        string? expectedStatusName = StoreOrderStatusNames.NameEnFromCode(expectedStatus);
        string? nextStatusName = StoreOrderStatusNames.NameEnFromCode(status);
        if (expectedStatusName is null || nextStatusName is null || order is null ||
            order.StatusReference.NameEn != expectedStatusName || order.IdVoucher is null ||
            !await db.StoreOrderPayments.AnyAsync(p => p.IdOrder == id &&
                                                       p.IdStatus == OrderPaymentStatus.Paid && p.Amount == order.TotalAmount && p.PaidAtUtc != null, ct))
            return ShippingStatusUpdateStatus.Conflict;
        var next = await db.OrderStatuses.SingleOrDefaultAsync(x => x.NameEn == nextStatusName, ct);
        if (next is null) return ShippingStatusUpdateStatus.MissingStatus;
        order.IdStatus = next.Id;
        await db.SaveChangesAsync(ct);
        await transaction.CommitAsync(ct);
        return ShippingStatusUpdateStatus.Updated;
    }

    public async Task<OrderListData> ReadOrdersAsync(string search, string status, DateTime? fromUtc,
        DateTime? untilUtc, int offset, int pageSize, CancellationToken ct)
    {
        char[] orderNumberChars = search.ToCharArray();
        for (int index = 0; index < orderNumberChars.Length; index++)
        {
            if (orderNumberChars[index] >= '۰' && orderNumberChars[index] <= '۹')
                orderNumberChars[index] = (char)('0' + orderNumberChars[index] - '۰');
            else if (orderNumberChars[index] >= '٠' && orderNumberChars[index] <= '٩')
                orderNumberChars[index] = (char)('0' + orderNumberChars[index] - '٠');
        }

        decimal? orderIdSearch = decimal.TryParse(new string(orderNumberChars), System.Globalization.NumberStyles.None,
            System.Globalization.CultureInfo.InvariantCulture, out decimal parsedOrderId)
            ? parsedOrderId
            : null;
        string? statusName = status == "" ? null : StoreOrderStatusNames.NameEnFromCode(status);
        var query = db.StoreCustomerOrders.AsNoTracking()
            .WhereSearch(x => (search == "" || (orderIdSearch.HasValue && x.Id == orderIdSearch.Value) ||
                               (x.Profile.FirstName + " " + x.Profile.LastName).Contains(search) ||
                               x.Profile.Email.Contains(search)) &&
                              (statusName == null || x.StatusReference.NameEn == statusName) &&
                              (!fromUtc.HasValue || x.CreatedAtUtc >= fromUtc.Value) &&
                              (!untilUtc.HasValue || x.CreatedAtUtc < untilUtc.Value))
            .OrderByDescending(x => x.Id)
            .Select(x => new
            {
                x.Id,
                x.IdStatus,
                StatusNameEn = x.StatusReference.NameEn,
                StatusName = x.StatusReference.NameFa,
                PaymentMethod = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => p.Bank.Code).FirstOrDefault() ?? "",
                IdBank = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => (long?)p.IdBank).FirstOrDefault(),
                BankName = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => p.Bank.NameFa).FirstOrDefault(),
                ItemCount = db.StoreCustomerOrderItems.Where(item => item.IdOrder == x.Id)
                    .Sum(item => (int?)item.Quantity) ?? 0,
                x.TotalAmount,
                x.CreatedAtUtc,
                CustomerId = x.IdProfile,
                PaidAtUtc = db.StoreOrderPayments
                    .Where(p => p.IdOrder == x.Id && p.IdStatus == OrderPaymentStatus.Paid &&
                                p.Amount == x.TotalAmount).OrderByDescending(p => p.Id).Select(p => p.PaidAtUtc)
                    .FirstOrDefault(),
                CustomerName = (x.Profile.FirstName + " " + x.Profile.LastName).Trim()
            });
        int total = await query.CountAsync(ct);
        var rawRows = await query.Skip(offset).Take(pageSize).ToListAsync(ct);
        var rows = rawRows.Select(x => new OrderListRowData(x.Id, x.IdStatus,
                x.Id.ToString(System.Globalization.CultureInfo.InvariantCulture),
                StoreOrderStatusNames.CodeFromNameEn(x.StatusNameEn), x.StatusName, x.PaymentMethod, x.IdBank,
                x.BankName, x.ItemCount, x.TotalAmount, x.CreatedAtUtc, x.CustomerName, x.CustomerId, x.PaidAtUtc))
            .ToArray();
        return new OrderListData(rows, total);
    }

    public async Task<OrderDetailsData?> ReadOrderDetailsAsync(decimal id, CancellationToken ct)
    {
        var order = await db.StoreCustomerOrders.AsNoTracking().Where(x => x.Id == id)
            .Select(x => new OrderDetailsData
            {
                Id = x.Id, IdStatus = x.IdStatus, OrderNumber = "", Status = x.StatusReference.NameEn,
                StatusName = x.StatusReference.NameFa,
                PaymentStatusId = db.StoreOrderPayments.Where(payment => payment.IdOrder == x.Id)
                    .OrderByDescending(payment => payment.IdStatus == OrderPaymentStatus.Paid)
                    .ThenByDescending(payment => payment.Id).Select(payment => (int?)payment.IdStatus).FirstOrDefault(),
                VerificationFailureReason = db.StoreOrderPayments.Where(payment => payment.IdOrder == x.Id)
                    .OrderByDescending(payment => payment.IdStatus == OrderPaymentStatus.Paid)
                    .ThenByDescending(payment => payment.Id).Select(payment => payment.VerificationFailureReason)
                    .FirstOrDefault(),
                PaymentMethod = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => p.Bank.Code).FirstOrDefault() ?? "",
                IdBank = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id).Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => (long?)p.IdBank).FirstOrDefault(),
                BankName = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => p.Bank.NameFa).FirstOrDefault(),
                ItemCount = db.StoreCustomerOrderItems.Where(item => item.IdOrder == x.Id)
                    .Sum(item => (int?)item.Quantity) ?? 0,
                TotalAmount = x.TotalAmount, SubtotalAmount = x.SubtotalAmount,
                CouponDiscountAmount = x.CouponDiscountAmount, CreatedAtUtc = x.CreatedAtUtc,
                CustomerName = (x.Profile.FirstName + " " + x.Profile.LastName).Trim(), IdVoucher = x.IdVoucher,
                IdAddress = x.IdAddress,
                AddressJson = "{}"
            }).SingleOrDefaultAsync(ct);
        if (order is null) return null;
        order.Payment = await db.StoreOrderPayments.AsNoTracking()
            .Where(p => p.IdOrder == id && p.IdStatus == OrderPaymentStatus.Paid).Select(p => new PaymentDetails
            {
                BankName = p.Bank.NameFa, Amount = p.Amount, IdRef = p.IdRef, IdTransaction = p.IdTransaction,
                CreatedAtUtc = p.CreatedAtUtc, PaidAtUtc = p.PaidAtUtc
            }).SingleOrDefaultAsync(ct);
        var address = await db.AccountAddresses.AsNoTracking().Where(x => x.Id == order.IdAddress)
            .Select(x => new
            {
                recipient = x.Recipient,
                phone = x.Phone,
                street = x.Street,
                postal = x.PostalCode,
                province = db.GeoProvinces.Where(row => row.Id == x.IdProvince).Select(row => row.NameFa)
                    .FirstOrDefault() ?? "",
                city = db.GeoCities.Where(row => row.Id == x.IdCity).Select(row => row.NameFa).FirstOrDefault() ?? ""
            }).SingleOrDefaultAsync(ct);
        order.AddressJson = JsonSerializer.Serialize(address ?? new
            { recipient = "", phone = "", street = "", postal = "", province = "", city = "" });
        order.OrderNumber = order.Id.ToString(System.Globalization.CultureInfo.InvariantCulture);
        order.Status = StoreOrderStatusNames.CodeFromNameEn(order.Status);

        var itemRows = await db.StoreCustomerOrderItems.AsNoTracking().Where(x => x.IdOrder == id)
            .OrderBy(item => item.Id)
            .Select(item => new OrderItemRow(item.Id, item.IdOrder, item.IdProduct, item.IdSalesPlan,
                item.Product.NameFa,
                db.ProductVariants.Where(variant => variant.Id == item.IdVariant)
                    .Select(variant => variant.VariantName.TreePathNames).FirstOrDefault(),
                item.Quantity, item.IdVariant, item.IdPriceVersion,
                item.PriceVersion.PriceBeforeDiscountAmount, item.PriceVersion.DiscountPercent,
                item.PriceVersion.FinalPriceAmount, item.PriceVersion.IsActive,
                item.PriceVersion.CreatedAtUtc, item.PriceVersion.ChangeReason,
                item.SalesPlan.DisplayName)).ToListAsync(ct);
        var references = await db.StoreOrderAccessories.AsNoTracking()
            .Where(x => x.IdOrder == id).OrderBy(x => x.IdProduct).ThenBy(x => x.IdSalesPlan)
            .ThenBy(x => x.IdAccessory)
            .Select(x => new AccessoryReferenceRow(x.IdOrder, x.IdProduct, x.IdSalesPlan,
                x.IdPriceVersion, x.PriceVersion.IdVariant, x.IdAccessory, x.PriceVersion.FinalPriceAmount,
                x.PriceVersion.PriceBeforeDiscountAmount, x.PriceVersion.DiscountPercent, x.PriceVersion.FinalPriceAmount,
                x.PriceVersion.IsActive, x.PriceVersion.CreatedAtUtc, x.PriceVersion.ChangeReason, x.Accessory.Name))
            .ToListAsync(ct);
        decimal[] productIds = references
            .Select(x => { return x.IdProduct; }).Distinct().ToArray();
        decimal[] accessoryIds = references
            .Select(x => { return x.IdAccessory; }).Distinct().ToArray();
        var requirements = accessoryIds.Length == 0
            ? []
            : await db.StoreProductAccessories.AsNoTracking()
                .Where(x => productIds.Contains(x.IdProduct) && accessoryIds.Contains(x.IdAccessory))
                .Select(x => new { x.IdProduct, x.IdAccessory, x.IsRequired }).ToListAsync(ct);
        var requirementMap = requirements.ToDictionary(x => (x.IdProduct, x.IdAccessory), x => x.IsRequired);

        var components = new List<object>();
        foreach (var item in itemRows)
            components.Add(new
            {
                productName = item.ProductName, componentType = item.IdVariant.HasValue ? "تنوع" : "کالا",
                accessoryRequirement = (string?)null, componentId = item.IdVariant ?? item.IdProduct,
                priceVersionId = item.IdPriceVersion,
                treePathNames = item.IdVariant.HasValue ? item.VariantName : null,
                accessoryName = (string?)null, salesPlan = item.SalesPlanName, quantity = item.Quantity,
                baseAmount = item.PriceAmount, discountPercent = item.DiscountPercent,
                discountAmount = item.PriceAmount - item.FinalPriceAmount,
                finalUnitAmount = item.FinalPriceAmount, lineTotal = item.FinalPriceAmount * item.Quantity
            });
        foreach (var group in references.GroupBy(
                     x =>
                     {
                         return new { x.IdProduct, x.IdSalesPlan, x.IdAccessory };
                     }))
        {
            var matching = itemRows
                .Where(x => { return x.IdProduct == group.Key.IdProduct && x.IdSalesPlan == group.Key.IdSalesPlan; }).ToArray();
            var reference = group.First();
            bool hasRequirement = requirementMap.TryGetValue((group.Key.IdProduct, group.Key.IdAccessory),
                out bool required);
            components.Add(new
            {
                productName = matching.FirstOrDefault()?.ProductName, componentType = "متعلقه",
                accessoryRequirement =
                    hasRequirement ? required ? "الزامی (تعریف فعلی)" : "اختیاری (تعریف فعلی)" : null,
                componentId = group.Key.IdAccessory, priceVersionId = reference.IdPriceVersion,
                treePathNames = (string?)null, accessoryName = reference.AccessoryName,
                salesPlan = matching.FirstOrDefault()?.SalesPlanName,
                quantity = matching.Sum(
                    x => { return x.Quantity; }),
                baseAmount = reference.BaseAmount, discountPercent = reference.DiscountPercent,
                discountAmount = reference.BaseAmount - reference.PriceAmount,
                finalUnitAmount = reference.PriceAmount,
                lineTotal = reference.PriceAmount *
                            matching.Sum(
                                x => { return x.Quantity; })
            });
        }

        var items = itemRows.Select(
            item =>
            {
                return new
                {
                    name = item.ProductName,
                    variantName = item.VariantName,
                    quantity = item.Quantity,
                    unitAmount = item.FinalPriceAmount + references
                        .Where(
                            x => { return x.IdOrder == item.IdOrder && x.IdProduct == item.IdProduct &&
                                       x.IdSalesPlan == item.IdSalesPlan; }).Sum(x => { return x.PriceAmount; }),
                    salesPlan = item.SalesPlanName,
                    options = new
                    {
                        accessories = references.Where(
                                x => { return x.IdOrder == item.IdOrder && x.IdProduct == item.IdProduct &&
                                           x.IdSalesPlan == item.IdSalesPlan; })
                            .Select(x =>
                            {
                                return new { id = x.IdAccessory.ToString(), selected = true };
                            }).ToArray()
                    },
                    priceReferences = references
                        .Where(
                            x => { return x.IdOrder == item.IdOrder && x.IdProduct == item.IdProduct &&
                                       x.IdSalesPlan == item.IdSalesPlan; }).Select(x =>
                        {
                            return new
                            {
                                priceVersionId = x.IdPriceVersion,
                                component = StorePriceVersionReference.GetComponent(x.IdVariant, x.IdAccessory),
                                name = x.AccessoryName,
                                calculatedUnitAmount = x.PriceAmount,
                                recordedPriceAmount = x.PriceAmount,
                                discountPercent = x.DiscountPercent,
                                isCurrent = x.IsActive,
                                recordedAtUtc = x.CreatedAtUtc,
                                reason = x.ChangeReason
                            };
                        }).Prepend(new
                        {
                            priceVersionId = item.IdPriceVersion,
                            component = item.IdVariant.HasValue ? "variant" : "product",
                            name = item.VariantName ?? item.ProductName,
                            calculatedUnitAmount = item.FinalPriceAmount,
                            recordedPriceAmount = item.PriceAmount,
                            discountPercent = item.DiscountPercent,
                            isCurrent = item.IsActive,
                            recordedAtUtc = item.CreatedAtUtc,
                            reason = item.ChangeReason
                        }).ToArray()
                };
            }).ToList();
        order.CalculatedItemSubtotal = items.Sum(x => x.unitAmount * x.quantity);
        order.HasItemSubtotalMismatch = items.Count > 0 && order.CalculatedItemSubtotal != order.SubtotalAmount;
        order.ItemsJson = System.Text.Json.JsonSerializer.Serialize(items);
        order.ComponentsJson = System.Text.Json.JsonSerializer.Serialize(components);
        return order;
    }
}
