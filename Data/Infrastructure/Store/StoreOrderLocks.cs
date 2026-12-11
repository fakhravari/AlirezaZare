using Microsoft.EntityFrameworkCore;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Store;

internal static class StoreOrderLocks
{
    public static IQueryable<StoreCustomerOrderReference> ForUpdate(ShopDbContext db, decimal id) =>
        db.StoreCustomerOrders.FromSqlInterpolated(
            $"SELECT * FROM [Store].[Order] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = {id}");
}