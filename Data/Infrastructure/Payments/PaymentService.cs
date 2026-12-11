using Shop.Data.Application.Store.Models;
using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Application.Warehouse.Contracts;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Infrastructure.Store;

namespace Shop.Data.Infrastructure.Payments;

public sealed class PaymentService(
    ShopDbContext db,
    IPaymentGateway gateway,
    IWarehouseStockLedger stockLedger,
    ILogger<PaymentService> logger)
{
    private const string PendingReferencePrefix = "__gateway_pending__:";

    public async Task<PaymentStartResult> StartAsync(long orderId, long profileId, Guid idRequest, CancellationToken ct)
    {
        if (orderId < 1 || profileId < 1) return new("not-found");
        if (idRequest == Guid.Empty) return new("invalid-request");

        decimal attemptId;
        decimal amount;
        string pendingReference = PendingReferencePrefix + idRequest.ToString("D");
        decimal? couponId = await db.StoreCustomerOrders.AsNoTracking()
            .Where(x => x.Id == orderId && x.IdProfile == profileId).Select(x => x.IdCoupon).SingleOrDefaultAsync(ct);
        StoreOrderPayment paymentAttempt;
        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            var coupon = couponId.HasValue ? await CouponPaymentUsage.LockAsync(db, couponId.Value, ct) : null;
            var order = await db.StoreCustomerOrders.FromSqlInterpolated(
                    $"SELECT * FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {orderId} AND [IdProfile] = {profileId}")
                .Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
            if (order is null) return new("not-found");
            if (order.IdCoupon != couponId) return new("invalid-order");

            if (order.StatusReference.NameEn != StoreOrderStatusNames.PendingPayment || order.TotalAmount <= 0)
                return new("invalid-order");
            if (couponId.HasValue &&
                !CouponPaymentUsage.IsEligible(coupon, order.IdProfile, DateOnly.FromDateTime(DateTime.UtcNow)))
                return new("coupon-unavailable");
            if (couponId.HasValue &&
                await CouponPaymentUsage.PaidOrders(db).CountAsync(x => x.IdCoupon == couponId, ct) >=
                coupon!.UsageLimit) return new("coupon-limit-reached");
            var paymentBank = await db.StoreBanks.AsNoTracking()
                .SingleOrDefaultAsync(x => x.Code == "zarinpal" && x.IsActive, ct);
            if (paymentBank is null) return new("invalid-order");

            bool hasItems = await db.StoreCustomerOrderItems.AnyAsync(x => x.IdOrder == orderId, ct);
            if (!hasItems) return new("invalid-order");

            decimal itemSubtotal = await db.StoreCustomerOrderItems
                .AsNoTracking()
                .Where(item => item.IdOrder == orderId)
                .Select(item =>
                    (item.PriceVersion.FinalPriceAmount +
                     (db.StoreOrderAccessories
                         .Where(accessory => accessory.IdOrder == item.IdOrder &&
                                             accessory.IdProduct == item.IdProduct &&
                                             accessory.IdSalesPlan == item.IdSalesPlan)
                         .Select(accessory => (decimal?)accessory.PriceVersion.FinalPriceAmount)
                         .Sum() ?? 0m)) * item.Quantity)
                .SumAsync(ct);
            if (itemSubtotal != order.SubtotalAmount) return new("amount-mismatch");

            var payments = OrderPaymentLocks.ForOrder(db, orderId);
            if (await payments.AnyAsync(x => x.IdTransaction != null || x.IdStatus == OrderPaymentStatus.Paid, ct))
                return new("already-started");
            if (await db.StoreOrderPayments
                    .FromSqlInterpolated(
                        $"SELECT * FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK) WHERE [IdRequest] = {idRequest}")
                    .AnyAsync(ct)) return new("invalid-request");
            paymentAttempt = await payments
                                 .Where(x => x.IdStatus == OrderPaymentStatus.Created &&
                                             x.Bank.Code != "manualapproval").OrderByDescending(x => x.Id)
                                 .FirstOrDefaultAsync(ct)
                             ?? new StoreOrderPayment
                             {
                                 IdOrder = orderId, IdBank = paymentBank.Id, Amount = order.TotalAmount,
                                 IdStatus = OrderPaymentStatus.Created, CreatedAtUtc = DateTime.UtcNow
                             };
            if (paymentAttempt.IdBank != paymentBank.Id || paymentAttempt.Amount != order.TotalAmount)
                return new("invalid-order");
            if (paymentAttempt.Id == 0) db.StoreOrderPayments.Add(paymentAttempt);
            paymentAttempt.IdRequest = idRequest;
            paymentAttempt.IdTransaction = pendingReference;
            paymentAttempt.VerificationFailureReason = null;
            paymentAttempt.UpdatedAtUtc = DateTime.UtcNow;
            amount = order.TotalAmount;
            await db.SaveChangesAsync(ct);
            attemptId = paymentAttempt.Id;

            await transaction.CommitAsync(ct);
        }

        PaymentGatewayRequestResult requested;
        try
        {
            requested = await gateway.RequestAsync(attemptId, amount, ct);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Payment request outcome is unknown for attempt {AttemptId}", attemptId);
            return new("request-unknown");
        }

        if (!requested.Available)
        {
            await db.StoreOrderPayments.Where(x =>
                    x.Id == attemptId && x.IdStatus == OrderPaymentStatus.Created && x.IdRequest == idRequest && x.IdTransaction == pendingReference)
                .ExecuteUpdateAsync(
                    update => update.SetProperty(x => x.IdTransaction, (string?)null)
                        .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), ct);
            return new("unavailable");
        }

        if (string.IsNullOrWhiteSpace(requested.GatewayReference) || requested.GatewayReference.Length > 200 ||
            requested.GatewayReference.StartsWith(PendingReferencePrefix, StringComparison.OrdinalIgnoreCase) ||
            requested.RedirectUri is not { IsAbsoluteUri: true, Scheme: "https" } redirect ||
            !string.IsNullOrEmpty(redirect.UserInfo))
            return new("request-unknown");

        int updated = await db.StoreOrderPayments.Where(x =>
                x.Id == attemptId && x.IdStatus == OrderPaymentStatus.Created && x.IdRequest == idRequest && x.IdTransaction == pendingReference)
            .ExecuteUpdateAsync(
                update => update.SetProperty(x => x.IdTransaction, requested.GatewayReference)
                    .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), ct);

        return updated == 1 ? new("redirect", redirect) : new("request-unknown");
    }

    public async Task<string> VerifyAsync(decimal attemptId,
        IReadOnlyDictionary<string, IReadOnlyList<string>> callback, CancellationToken ct)
    {
        var attempt = await db.StoreOrderPayments.AsNoTracking().Where(x => x.Id == attemptId).Select(x =>
            new PaymentAttemptRow
            {
                Id = x.Id, IdOrder = x.IdOrder, Amount = x.Amount, IdStatus = x.IdStatus,
                GatewayReference = x.IdTransaction
            }).SingleOrDefaultAsync(ct);
        if (attempt is null) return "not-found";

        if (attempt.IdStatus == OrderPaymentStatus.Paid)
            return await db.StoreCustomerOrders.AsNoTracking().AnyAsync(
                x => x.Id == attempt.IdOrder && x.StatusReference.NameEn == StoreOrderStatusNames.PendingPayment, ct)
                ? "coupon-review-required"
                : "verified";

        decimal? couponId = await db.StoreCustomerOrders.AsNoTracking().Where(x => x.Id == attempt.IdOrder)
            .Select(x => x.IdCoupon).SingleOrDefaultAsync(ct);
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var coupon = couponId.HasValue ? await CouponPaymentUsage.LockAsync(db, couponId.Value, ct) : null;
        var order = await StoreOrderLocks.ForUpdate(db, attempt.IdOrder)
            .Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
        var locked = await db.StoreOrderPayments
            .FromSqlInterpolated(
                $"SELECT * FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {attemptId}")
            .Include(x => x.StatusReference).SingleAsync(ct);
        if (locked.IdStatus == OrderPaymentStatus.Paid)
            return order?.StatusReference.NameEn == StoreOrderStatusNames.PendingPayment
                ? "coupon-review-required"
                : "verified";

        async Task<string> RejectAsync(string result, string reason)
        {
            locked.VerificationFailureReason = reason;
            locked.UpdatedAtUtc = DateTime.UtcNow;
            await db.SaveChangesAsync(ct);
            await transaction.CommitAsync(ct);
            return result;
        }

        if (locked.IdStatus != OrderPaymentStatus.Created || locked.IdOrder != attempt.IdOrder ||
            locked.Amount != attempt.Amount ||
            !string.Equals(locked.IdTransaction, attempt.GatewayReference, StringComparison.Ordinal) ||
            locked.IdRequest == Guid.Empty ||
            string.IsNullOrWhiteSpace(locked.IdTransaction) ||
            locked.IdTransaction.StartsWith(PendingReferencePrefix, StringComparison.OrdinalIgnoreCase))
            return await RejectAsync("not-ready", "اطلاعات درخواست پرداخت یا شناسه درگاه معتبر و آماده تأیید نیست.");

        if (order is null || order.Id != locked.IdOrder ||
            order.StatusReference.NameEn != StoreOrderStatusNames.PendingPayment ||
            order.TotalAmount <= 0 || order.TotalAmount != locked.Amount || order.IdCoupon != couponId ||
            order.IdVoucher is not null ||
            order.CouponDiscountAmount < 0 || (!couponId.HasValue && order.CouponDiscountAmount != 0) ||
            order.SubtotalAmount - order.CouponDiscountAmount != order.TotalAmount)
            return await RejectAsync("order-conflict", "وضعیت، مبلغ، تخفیف یا اطلاعات سفارش با پرداخت سازگار نیست.");

        if (!await db.StoreCustomerOrderItems.AnyAsync(x => x.IdOrder == order.Id, ct) ||
            await db.StoreCustomerOrderItems.AnyAsync(x => x.IdOrder == order.Id && x.Quantity <= 0, ct) ||
            await db.StoreOrderPayments.AnyAsync(x => x.IdOrder == order.Id && x.IdStatus == OrderPaymentStatus.Paid,
                ct))
            return await RejectAsync("order-conflict", "اقلام سفارش معتبر نیست یا پرداخت تأییدشده دیگری وجود دارد.");
        decimal subtotal = await db.StoreCustomerOrderItems.Where(item => item.IdOrder == order.Id).Select(item =>
                (item.PriceVersion.FinalPriceAmount + (db.StoreOrderAccessories
                    .Where(accessory => accessory.IdOrder == item.IdOrder && accessory.IdProduct == item.IdProduct &&
                                        accessory.IdSalesPlan == item.IdSalesPlan)
                    .Select(accessory => (decimal?)accessory.PriceVersion.FinalPriceAmount).Sum() ?? 0m)) *
                item.Quantity)
            .SumAsync(ct);
        if (subtotal != order.SubtotalAmount)
            return await RejectAsync("order-conflict", "جمع قیمت اقلام با مبلغ ثبت‌شده سفارش مطابقت ندارد.");
        if (couponId.HasValue &&
            !CouponPaymentUsage.IsEligible(coupon, order.IdProfile, DateOnly.FromDateTime(DateTime.UtcNow)))
            return await RejectAsync("precheck-coupon-unavailable", "کوپن غیرفعال، منقضی یا برای مشتری نامعتبر است.");
        if (couponId.HasValue && await CouponPaymentUsage.PaidOrders(db).CountAsync(x => x.IdCoupon == couponId, ct) >=
            coupon!.UsageLimit)
            return await RejectAsync("precheck-coupon-limit-reached", "ظرفیت استفاده از کوپن تکمیل شده است.");
        string? stockFailure = await CheckStockAsync(order.Id, ct);
        if (stockFailure is not null) return await RejectAsync("precheck-stock-unavailable", stockFailure);
        int? confirmedStatus = await db.OrderStatuses.Where(x => x.NameEn == StoreOrderStatusNames.PaymentConfirmed)
            .Select(x => (int?)x.Id).SingleOrDefaultAsync(ct);
        if (!confirmedStatus.HasValue)
            return await RejectAsync("order-conflict", "وضعیت تأیید پرداخت در تنظیمات سفارش موجود نیست.");

        PaymentGatewayVerification verification;
        try
        {
            verification = await gateway.VerifyAsync(locked.IdTransaction!, locked.Amount, callback, ct);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Payment verification failed for attempt {AttemptId}", attemptId);
            return await RejectAsync("unverified", "پاسخ استعلام درگاه دریافت نشد و نتیجه پرداخت نامشخص است.");
        }

        if (PaymentVerificationRules.IsDefinitiveFailure(attempt.GatewayReference, verification))
        {
            locked.IdTransaction = null;
            return await RejectAsync("failed", "درگاه شکست پرداخت را تأیید کرد.");
        }

        if (!PaymentVerificationRules.Matches(locked.Amount, locked.IdTransaction, verification))
            return await RejectAsync("unverified", "پاسخ درگاه با مبلغ یا اطلاعات پرداخت مطابقت ندارد یا کامل نیست.");

        order.IdStatus = confirmedStatus.Value;
        locked.IdStatus = OrderPaymentStatus.Paid;
        locked.IdRef = verification.ReceiptReference;
        locked.VerificationFailureReason = null;
        locked.PaidAtUtc = verification.PaidAtUtc!.Value.UtcDateTime;
        locked.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(ct);

        await transaction.CommitAsync(ct);

        return "verified";
    }

    private async Task<string?> CheckStockAsync(decimal orderId, CancellationToken ct)
    {
        long? warehouseId = await db.StoreSiteIdentities.Where(x => x.Id == 1).Select(x => x.IdWarehouse)
            .SingleOrDefaultAsync(ct);
        if (!warehouseId.HasValue || !await db.Warehouses.AnyAsync(x => x.Id == warehouseId && x.IsActive, ct))
            return "انبار فعال فروشگاه تنظیم نشده است.";
        var items = await db.StoreCustomerOrderItems.AsNoTracking().Where(x => x.IdOrder == orderId).ToListAsync(ct);
        decimal[] productIds = items.Select(x => x.IdProduct).Distinct().ToArray();
        long[] planIds = items.Select(x => x.IdSalesPlan).Distinct().ToArray();
        int assignedPlans = await db.WarehouseStockOwners
            .Where(x => x.IdWarehouse == warehouseId && planIds.Contains(x.IdSalesPlan)).Select(x => x.IdSalesPlan)
            .Distinct().CountAsync(ct);
        if (assignedPlans != planIds.Length) return "طرح فروش سفارش به انبار فروشگاه متصل نیست.";
        var inventory = await db.InventoryItems.AsNoTracking().Where(x =>
                productIds.Contains(x.IdProduct) && x.IsActive && x.Product.IsWarehouseEnabled &&
                x.Product.IsStoreEnabled)
            .Select(x => new
            {
                x.Id, x.IdProduct, x.IdVariant,
                Minimum = x.StorePurchaseLimit == null ? 0 : x.StorePurchaseLimit.MinimumRemainingQuantity
            }).ToListAsync(ct);
        var required = new Dictionary<(decimal InventoryItemId, long SalesPlanId), (decimal Quantity, int Minimum)>();
        foreach (var item in items)
        {
            var matches = inventory.Where(x => x.IdProduct == item.IdProduct && x.IdVariant == item.IdVariant)
                .ToArray();
            if (matches.Length != 1) return "کالا یا تنوع سفارش در موجودی انبار فعال و قابل شناسایی نیست.";
            var key = (matches[0].Id, item.IdSalesPlan);
            required[key] = (required.GetValueOrDefault(key).Quantity + item.Quantity, matches[0].Minimum);
        }

        await stockLedger.LockBalancesAsync(warehouseId.Value, required.Keys.ToArray(), ct);
        foreach (var (key, value) in required)
        {
            decimal balance = await db.StockBalances
                .Where(x => x.IdWarehouse == warehouseId && x.IdInventoryItem == key.InventoryItemId &&
                            x.IdSalesPlanReference == key.SalesPlanId).Select(x => (decimal?)x.Quantity)
                .SingleOrDefaultAsync(ct) ?? 0;
            if (balance - value.Minimum < value.Quantity)
                return $"موجودی قابل فروش کالای انبار {key.InventoryItemId} در طرح فروش {key.SalesPlanId} کافی نیست.";
        }

        return null;
    }

    public sealed class PaymentAttemptRow
    {
        public decimal Id { get; set; }
        public decimal IdOrder { get; set; }
        public decimal Amount { get; set; }
        public int IdStatus { get; set; }
        public string? GatewayReference { get; set; }
    }
}

public static class PaymentVerificationRules
{
    public static bool IsDefinitiveFailure(string? reference, PaymentGatewayVerification verification)
    {
        return !verification.Verified && verification.DefinitivelyFailed && !string.IsNullOrWhiteSpace(reference) &&
               string.Equals(reference, verification.GatewayReference, StringComparison.Ordinal);
    }

    public static bool Matches(decimal amount, string? reference, PaymentGatewayVerification verification)
    {
        return verification.Verified && !verification.DefinitivelyFailed && amount > 0 &&
               verification.AmountToman == amount &&
               !string.IsNullOrWhiteSpace(reference) &&
               string.Equals(reference, verification.GatewayReference, StringComparison.Ordinal) &&
               !string.IsNullOrWhiteSpace(verification.ReceiptReference) &&
               verification.ReceiptReference.Length <= 200 &&
               verification.PaidAtUtc is { } paidAt && paidAt <= DateTimeOffset.UtcNow.AddMinutes(5) &&
               paidAt > DateTimeOffset.UnixEpoch;
    }
}
