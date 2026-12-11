using Shop.Data.Application.Store.Models;
using System.Data;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreProductBadgeAdminData(ShopDbContext db) : IStoreProductBadgeAdminData
{
    public async Task<IReadOnlyList<ProductBadgeData>> ReadBadgesAsync(CancellationToken cancellationToken)
    {
        return await db.StoreProductBadges.AsNoTracking().OrderBy(badge => badge.Title)
            .Select(badge => new ProductBadgeData(badge.Id, badge.Title, badge.BackgroundColor, badge.TextColor,
                badge.BorderColor, db.Products.Count(product => product.IdBadge == badge.Id)))
            .ToListAsync(cancellationToken);
    }

    public async Task<(int Total, IReadOnlyList<ProductBadgeProductData> Items)> ReadProductsAsync(string search,
        long? badgeId, bool withoutBadge, int offset, int pageSize, CancellationToken cancellationToken)
    {
        var query = db.Products.AsNoTracking().WhereSearch(product => search == "" || product.NameFa.Contains(search) ||
                                                                      product.ProductKey.Contains(search));
        if (badgeId.HasValue) query = query.Where(product => product.IdBadge == badgeId.Value);
        if (withoutBadge) query = query.Where(product => product.IdBadge == null);
        int total = await query.CountAsync(cancellationToken);
        var items = await query.OrderBy(product => product.NameFa).ThenBy(product => product.Id).Skip(offset)
            .Take(pageSize).Select(product => new ProductBadgeProductData(product.Id, product.NameFa,
                product.ProductKey, product.IdBadge)).ToListAsync(cancellationToken);
        return (total, items);
    }

    public async Task<ProductBadgeSaveResult> SaveBadgeAsync(long? id, string title, string backgroundColor,
        string textColor, string borderColor, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,
            cancellationToken);
        if (await db.StoreProductBadges.AnyAsync(badge => badge.Id != id && badge.Title == title,
                cancellationToken)) return new(ProductBadgeSaveResultKind.Duplicate);
        StoreProductBadge? badge = id.HasValue
            ? await db.StoreProductBadges.SingleOrDefaultAsync(item => item.Id == id.Value, cancellationToken)
            : new StoreProductBadge();
        if (badge is null) return new(ProductBadgeSaveResultKind.NotFound);
        badge.Title = title;
        badge.BackgroundColor = backgroundColor;
        badge.TextColor = textColor;
        badge.BorderColor = borderColor;
        if (!id.HasValue) db.StoreProductBadges.Add(badge);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(ProductBadgeSaveResultKind.Saved,
            new(badge.Id, badge.Title, badge.BackgroundColor, badge.TextColor, badge.BorderColor));
    }

    public async Task<ProductBadgeDeleteStatus> DeleteBadgeAsync(long id, CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,
            cancellationToken);
        var badge = await db.StoreProductBadges.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (badge is null) return ProductBadgeDeleteStatus.NotFound;
        if (await db.Products.AnyAsync(product => product.IdBadge == id, cancellationToken))
            return ProductBadgeDeleteStatus.Assigned;
        db.StoreProductBadges.Remove(badge);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ProductBadgeDeleteStatus.Deleted;
    }

    public async Task<ProductBadgeAssignmentStatus> AssignAsync(long productId, long? badgeId,
        CancellationToken cancellationToken)
    {
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,
            cancellationToken);
        var product = await db.Products.SingleOrDefaultAsync(item => item.Id == productId, cancellationToken);
        if (product is null) return ProductBadgeAssignmentStatus.ProductNotFound;
        if (badgeId.HasValue && !await db.StoreProductBadges.AnyAsync(item => item.Id == badgeId.Value,
                cancellationToken)) return ProductBadgeAssignmentStatus.BadgeNotFound;
        product.IdBadge = badgeId;
        product.UpdatedAtUtc = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ProductBadgeAssignmentStatus.Saved;
    }

    public async Task<ProductBadgeAssignmentStatus> AssignManyAsync(
        IReadOnlyCollection<ProductBadgeAssignment> assignments, CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        decimal[] productIds = assignments.Select(item => (decimal)item.ProductId).ToArray();
        decimal[] badgeIds = assignments.Where(item => item.BadgeId.HasValue)
            .Select(item => (decimal)item.BadgeId!.Value).Distinct().ToArray();
        var products = await db.Products.Where(product => productIds.Contains(product.Id))
            .ToListAsync(cancellationToken);
        if (products.Count != productIds.Length) return ProductBadgeAssignmentStatus.ProductNotFound;
        if (await db.StoreProductBadges.CountAsync(badge => badgeIds.Contains(badge.Id), cancellationToken) !=
            badgeIds.Length)
            return ProductBadgeAssignmentStatus.BadgeNotFound;
        var byProductId = assignments.ToDictionary(item => (decimal)item.ProductId);
        var updatedAt = DateTime.UtcNow;
        foreach (var product in products)
        {
            product.IdBadge = byProductId[product.Id].BadgeId;
            product.UpdatedAtUtc = updatedAt;
        }

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return ProductBadgeAssignmentStatus.Saved;
    }

    public async Task<int> RemoveFilteredAssignmentsAsync(string search, long badgeId,
        CancellationToken cancellationToken)
    {
        var now = DateTime.UtcNow;
        return await db.Products.WhereSearch(product =>
                product.IdBadge == badgeId && (search == "" || product.NameFa.Contains(search) ||
                                               product.ProductKey.Contains(search)))
            .ExecuteUpdateAsync(
                update => update.SetProperty(product => product.IdBadge, (decimal?)null)
                    .SetProperty(product => product.UpdatedAtUtc, now), cancellationToken);
    }
}
