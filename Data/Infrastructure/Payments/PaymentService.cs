using System.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Payments;

public sealed class PaymentService(ShopDbContext db, IPaymentGateway gateway, ILogger<PaymentService> logger)
{
    public async Task<PaymentStartResult> StartAsync(long orderId, long profileId, CancellationToken ct)
    {
        if (orderId < 1 || profileId < 1) return new("not-found");

        decimal attemptId;
        decimal amount;
        StoreOrderPayment paymentAttempt;
        await using (var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct))
        {
            var order = await db.StoreCustomerOrders.FromSqlInterpolated($"SELECT * FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {orderId} AND [IdProfile] = {profileId}")
                .Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
            if (order is null) return new("not-found");

            if (order.StatusReference.NameEn != StoreOrderStatusNames.PendingPayment || order.TotalAmount <= 0) return new("invalid-order");
            var paymentBank = await db.StoreBanks.AsNoTracking().SingleOrDefaultAsync(x => x.Code == "zarinpal" && x.IsActive, ct);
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

            var payments = db.StoreOrderPayments.FromSqlInterpolated($"SELECT * FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK) WHERE [IdOrder] = {orderId}");
            if (await payments.AnyAsync(x => x.GatewayRequestPending || x.IdTransaction != null || x.IdStatus == OrderPaymentStatus.Paid, ct)) return new("already-started");
            paymentAttempt = await payments.Where(x => x.IdStatus == OrderPaymentStatus.Created && x.Bank.Code != "manualapproval").OrderByDescending(x => x.Id).FirstOrDefaultAsync(ct)
                ?? new StoreOrderPayment { IdOrder = orderId, IdBank = paymentBank.Id, Amount = order.TotalAmount, IdStatus = OrderPaymentStatus.Created, CreatedAtUtc = DateTime.UtcNow };
            if (paymentAttempt.IdBank != paymentBank.Id || paymentAttempt.Amount != order.TotalAmount) return new("invalid-order");
            if (paymentAttempt.Id == 0) db.StoreOrderPayments.Add(paymentAttempt);
            paymentAttempt.GatewayRequestPending = true;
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
            await db.StoreOrderPayments.Where(x => x.Id == attemptId && x.IdStatus == OrderPaymentStatus.Created && x.GatewayRequestPending)
                .ExecuteUpdateAsync(update => update.SetProperty(x => x.GatewayRequestPending, false).SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), ct);
            return new("unavailable");
        }

        if (string.IsNullOrWhiteSpace(requested.GatewayReference) || requested.GatewayReference.Length > 200 ||
            requested.RedirectUri is not { IsAbsoluteUri: true, Scheme: "https" } redirect ||
            !string.IsNullOrEmpty(redirect.UserInfo))
            return new("request-unknown");

        int updated = await db.StoreOrderPayments.Where(x => x.Id == attemptId && x.IdStatus == OrderPaymentStatus.Created && x.GatewayRequestPending)
            .ExecuteUpdateAsync(update => update.SetProperty(x => x.GatewayRequestPending, false).SetProperty(x => x.IdTransaction, requested.GatewayReference).SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), ct);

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

        if (attempt.IdStatus == OrderPaymentStatus.Paid) return "verified";

        if (attempt.IdStatus != OrderPaymentStatus.Created || string.IsNullOrEmpty(attempt.GatewayReference)) return "not-ready";

        PaymentGatewayVerification verification;
        try
        {
            verification = await gateway.VerifyAsync(attempt.GatewayReference, attempt.Amount, callback, ct);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Payment verification failed for attempt {AttemptId}", attemptId);
            return "unverified";
        }

        if (PaymentVerificationRules.IsDefinitiveFailure(attempt.GatewayReference, verification))
        {
            int failed = await db.StoreOrderPayments.Where(x => x.Id == attemptId && x.IdStatus == OrderPaymentStatus.Created && x.IdTransaction == attempt.GatewayReference)
                .ExecuteUpdateAsync(update => update.SetProperty(x => x.IdTransaction, (string?)null).SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow), ct);

            return failed == 1 ? "failed" : "not-ready";
        }

        if (!PaymentVerificationRules.Matches(attempt.Amount, attempt.GatewayReference, verification))
            return "unverified";

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var order = await db.StoreCustomerOrders.FromSqlInterpolated($"SELECT * FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {attempt.IdOrder}")
            .Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
        var locked = await db.StoreOrderPayments.FromSqlInterpolated($"SELECT * FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {attemptId}")
            .Include(x => x.StatusReference).SingleAsync(ct);
        if (locked.IdStatus == OrderPaymentStatus.Paid) return "verified";

        if (locked.IdStatus != OrderPaymentStatus.Created ||
            !PaymentVerificationRules.Matches(locked.Amount, locked.IdTransaction, verification)) return "not-ready";

        if (order is null || order.Id != locked.IdOrder || order.StatusReference.NameEn != StoreOrderStatusNames.PendingPayment ||
            order.TotalAmount != locked.Amount)
            return "order-conflict";

        var items = await db.StoreCustomerOrderItems.Where(x => x.IdOrder == order.Id).ToListAsync(ct);
        if (items.Count == 0) return "order-conflict";

        DateTime now = DateTime.UtcNow;
        DateTime paidAtUtc = verification.PaidAtUtc!.Value.UtcDateTime;
        order.IdStatus = await db.OrderStatuses.Where(x => x.NameEn == StoreOrderStatusNames.PaymentConfirmed)
            .Select(x => x.Id)
            .SingleAsync(ct);
        locked.IdStatus = OrderPaymentStatus.Paid;
        locked.IdRef = verification.ReceiptReference;
        locked.PaidAtUtc = paidAtUtc;
        locked.UpdatedAtUtc = now;
        await db.SaveChangesAsync(ct);

        await transaction.CommitAsync(ct);

        return "verified";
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
        return verification.Verified && !verification.DefinitivelyFailed && amount > 0 && verification.AmountToman == amount &&
        !string.IsNullOrWhiteSpace(reference) &&
        string.Equals(reference, verification.GatewayReference, StringComparison.Ordinal) &&
        !string.IsNullOrWhiteSpace(verification.ReceiptReference) && verification.ReceiptReference.Length <= 200 &&
        verification.PaidAtUtc is { } paidAt && paidAt <= DateTimeOffset.UtcNow.AddMinutes(5) &&
        paidAt > DateTimeOffset.UnixEpoch;
    }
}
