using Microsoft.EntityFrameworkCore;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Store;

public static class CouponPaymentUsage
{
    public static bool IsEligible(AccountCoupon? coupon, decimal profileId, DateOnly today)
    {
        return coupon is not null && coupon.Enabled && coupon.ExpiresOn >= today && (!coupon.IdProfile.HasValue || coupon.IdProfile == profileId);
    }

    public static IQueryable<StoreCustomerOrderReference> PaidOrders(ShopDbContext db)
    {
        return db.StoreCustomerOrders.Where(order => db.StoreOrderPayments.Any(payment =>
            payment.IdOrder == order.Id && payment.StatusReference.NameEn == StoreOrderStatusNames.PaymentConfirmed &&
            payment.Amount == order.TotalAmount && payment.PaidAtUtc != null && payment.IdRef != null &&
            payment.IdTransaction != null));
    }

    public static Task<AccountCoupon?> LockAsync(ShopDbContext db, decimal couponId, CancellationToken ct)
    {
        return db.AccountCoupons
            .FromSqlInterpolated($"SELECT * FROM [Store].[Coupon] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {couponId}")
            .SingleOrDefaultAsync(ct);
    }
}
