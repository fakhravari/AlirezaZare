using Microsoft.EntityFrameworkCore;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Store;

internal static class OrderPaymentLocks
{
    public static IQueryable<StoreOrderPayment> ForOrder(ShopDbContext db, long orderId) => ForOrderCore(db, orderId);

    public static IQueryable<StoreOrderPayment> ForOrder(ShopDbContext db, decimal orderId) =>
        ForOrderCore(db, orderId);

    private static IQueryable<StoreOrderPayment> ForOrderCore<T>(ShopDbContext db, T orderId) where T : struct =>
        db.StoreOrderPayments.FromSqlInterpolated(
            $"SELECT * FROM [Store].[OrderPayment] WITH (UPDLOCK, HOLDLOCK) WHERE [IdOrder] = {orderId}");
}