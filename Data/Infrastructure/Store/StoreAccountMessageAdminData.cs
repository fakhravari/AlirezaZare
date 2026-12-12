using Shop.Data.Application.Store.Models;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreAccountMessageAdminData(ShopDbContext db) : IStoreAccountMessageAdminData
{
    public async Task<IReadOnlyList<AccountMessageCategoryData>> ReadCategoriesAsync(CancellationToken cancellationToken)
    {
        return await db.AccountMessageCategories.AsNoTracking().OrderBy(category => category.SortOrder).ThenBy(category => category.Code).Select(category => new AccountMessageCategoryData(category.Code, category.Name)).ToListAsync(cancellationToken);
    }

    public Task<bool> CategoryExistsAsync(string category, CancellationToken cancellationToken)
    {
        return db.AccountMessageCategories.AnyAsync(item => item.Code == category, cancellationToken);
    }

    public async Task<IReadOnlyList<AdminCustomerMatchData>> FindCustomersAsync(string search,
        CancellationToken cancellationToken)
    {
        return await db.AccountProfiles.AsNoTracking()
            .WhereSearch(profile => profile.Email.Contains(search) || profile.FirstName.Contains(search) ||
                                    profile.LastName.Contains(search))
            .OrderBy(profile => profile.FirstName).ThenBy(profile => profile.LastName).Take(20)
            .Select(profile =>
                new AdminCustomerMatchData(profile.Id, profile.Email, profile.FirstName, profile.LastName))
            .ToListAsync(cancellationToken);
    }

    public async Task<(int Total, IReadOnlyList<AdminAccountMessageData> Items)> ReadMessagesAsync(string search,
        DateTime? fromUtc, DateTime? untilUtc, int offset, int pageSize, CancellationToken cancellationToken)
    {
        var query = db.AccountMessages.AsNoTracking();
        if (fromUtc.HasValue) query = query.Where(message => message.CreatedAtUtc >= fromUtc.Value);
        if (untilUtc.HasValue) query = query.Where(message => message.CreatedAtUtc < untilUtc.Value);
        if (search.Length > 0)
            query = query.WhereSearch(message =>
                message.Profile.Email.Contains(search) || message.Profile.FirstName.Contains(search) ||
                message.Profile.LastName.Contains(search));
        int total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(message => message.CreatedAtUtc)
            .ThenByDescending(message => message.Id).Skip(offset).Take(pageSize)
            .Select(message => new AdminAccountMessageData(message.Id, message.Title, message.Category,
                message.Body, message.IsRead, message.CreatedAtUtc, message.Profile.Id, message.Profile.Email,
                message.Profile.FirstName, message.Profile.LastName)).ToListAsync(cancellationToken);
        return (total, items);
    }

    public async Task<bool> SendMessageAsync(decimal profileId, string title, string category, string body,
        CancellationToken cancellationToken)
    {
        if (!await db.AccountProfiles.AnyAsync(profile => profile.Id == profileId, cancellationToken)) return false;
        db.AccountMessages.Add(new AccountMessage
        {
            IdProfile = profileId, Title = title, Category = category, Body = body, IsRead = false,
            CreatedAtUtc = DateTime.UtcNow
        });
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }
}
