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
        StorePaymentAttempt paymentAttempt;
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

            bool active = await db.StorePaymentAttempts
                .FromSqlInterpolated($"SELECT * FROM [Store].[PaymentAttempt] WITH (UPDLOCK, HOLDLOCK) WHERE [IdOrder] = {orderId}")
                .AnyAsync(x => x.StatusReference.Code == "initiated" || x.StatusReference.Code == "awaiting", ct);
            if (active) return new("already-started");

            int initiatedStatus = await db.PaymentAttemptStatuses.Where(x => x.Code == "initiated").Select(x => x.Id).SingleAsync(ct);
            if (initiatedStatus is not (4 or 5)) return new("unavailable");

            amount = order.TotalAmount;
            DateTime now = DateTime.UtcNow;
            paymentAttempt = new StorePaymentAttempt
            {
                IdOrder = orderId,
                IdBank = paymentBank.Id,
                Amount = amount,
                IdStatus = initiatedStatus,
                CreatedAtUtc = now,
                UpdatedAtUtc = now
            };
            db.StorePaymentAttempts.Add(paymentAttempt);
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
            int unavailableId = await db.PaymentAttemptStatuses.Where(x => x.Code == "unavailable").Select(x => x.Id)
                .SingleAsync(ct);
            await db.StorePaymentAttempts.Where(x => x.Id == attemptId && x.StatusReference.Code == "initiated")
                .ExecuteUpdateAsync(
                    delegate (global::Microsoft.EntityFrameworkCore.Query.UpdateSettersBuilder<global::Shop.Data.Domain.Account.Entities.StorePaymentAttempt> update)
                    {
                        update.SetProperty(x => x.IdStatus, unavailableId)
                        .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow);
                    }, ct);

            return new("unavailable");
        }

        if (string.IsNullOrWhiteSpace(requested.GatewayReference) || requested.GatewayReference.Length > 200 ||
            requested.RedirectUri is not { IsAbsoluteUri: true, Scheme: "https" } redirect ||
            !string.IsNullOrEmpty(redirect.UserInfo))
            return new("request-unknown");

        int awaitingId = await db.PaymentAttemptStatuses.Where(x => x.Code == "awaiting").Select(x => x.Id)
            .SingleAsync(ct);
        int updated = await db.StorePaymentAttempts
            .Where(x => x.Id == attemptId && x.StatusReference.Code == "initiated")
            .ExecuteUpdateAsync(
                delegate (global::Microsoft.EntityFrameworkCore.Query.UpdateSettersBuilder<global::Shop.Data.Domain.Account.Entities.StorePaymentAttempt> update)
                {
                    update.SetProperty(x => x.IdStatus, awaitingId)
                    .SetProperty(x => x.IdTransaction, requested.GatewayReference)
                    .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow);
                }, ct);

        return updated == 1 ? new("redirect", redirect) : new("request-unknown");
    }

    public async Task<string> VerifyAsync(decimal attemptId,
        IReadOnlyDictionary<string, IReadOnlyList<string>> callback, CancellationToken ct)
    {
        var attempt = await db.StorePaymentAttempts.AsNoTracking().Where(x => x.Id == attemptId).Select(x =>
            new PaymentAttemptRow
            {
                Id = x.Id, IdOrder = x.IdOrder, Amount = x.Amount, Status = x.StatusReference.Code,
                GatewayReference = x.IdTransaction
            }).SingleOrDefaultAsync(ct);
        if (attempt is null) return "not-found";

        if (attempt.Status == "verified") return "verified";

        if (attempt.Status != "awaiting" || string.IsNullOrEmpty(attempt.GatewayReference)) return "not-ready";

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
            int failedId = await db.PaymentAttemptStatuses.Where(x => x.Code == "failed").Select(x => x.Id)
                .SingleAsync(ct);
            int failed = await db.StorePaymentAttempts
                .Where(x => x.Id == attemptId && x.StatusReference.Code == "awaiting")
                .ExecuteUpdateAsync(
                    delegate (global::Microsoft.EntityFrameworkCore.Query.UpdateSettersBuilder<global::Shop.Data.Domain.Account.Entities.StorePaymentAttempt> update)
                    {
                        update.SetProperty(x => x.IdStatus, failedId)
                        .SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow);
                    }, ct);

            return failed == 1 ? "failed" : "not-ready";
        }

        if (!PaymentVerificationRules.Matches(attempt.Amount, attempt.GatewayReference, verification))
            return "unverified";

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, ct);
        var order = await db.StoreCustomerOrders.FromSqlInterpolated($"SELECT * FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {attempt.IdOrder}")
            .Include(x => x.StatusReference).SingleOrDefaultAsync(ct);
        var locked = await db.StorePaymentAttempts.FromSqlInterpolated($"SELECT * FROM [Store].[PaymentAttempt] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {attemptId}")
            .Include(x => x.StatusReference).SingleAsync(ct);
        if (locked.StatusReference.Code == "verified") return "verified";

        if (locked.StatusReference.Code != "awaiting" ||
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
        locked.IdStatus = await db.PaymentAttemptStatuses.Where(x => x.Code == "verified").Select(x => x.Id)
            .SingleAsync(ct);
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
        public string Status { get; set; } = "";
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
