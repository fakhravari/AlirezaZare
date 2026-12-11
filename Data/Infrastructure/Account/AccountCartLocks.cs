using Microsoft.EntityFrameworkCore;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Account;

internal static class AccountCartLocks
{
    public static IQueryable<AccountCart> ForUpdate(ShopDbContext db, long profileId) => ForUpdateCore(db, profileId);

    public static IQueryable<AccountCart> ForUpdate(ShopDbContext db, decimal profileId) =>
        ForUpdateCore(db, profileId);

    private static IQueryable<AccountCart> ForUpdateCore<T>(ShopDbContext db, T profileId) where T : struct =>
        db.AccountCarts.FromSqlInterpolated(
            $"SELECT * FROM [Account].[Cart] WITH (UPDLOCK, HOLDLOCK) WHERE [IdProfile] = {profileId}");
}