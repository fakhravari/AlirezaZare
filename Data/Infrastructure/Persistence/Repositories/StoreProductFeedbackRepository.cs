using System.Data;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Application.Store.Models;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Persistence.Repositories;

public sealed class StoreProductFeedbackRepository(ShopDbContext dbContext) : IProductFeedbackRepository
{
    public Task<ProductFeedbackTypeData?> ReadTypeAsync(string code, CancellationToken cancellationToken)
    {
        return dbContext.Set<ProductFeedbackType>().AsNoTracking().Where(type => type.Code == code).Select(type => new ProductFeedbackTypeData(type.Code, type.Name, type.MaxTextLength, type.RequiresRating)).SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<ProductFeedbackSnapshot?> ReadAsync(int productId, string type, long? profileId,
        CancellationToken cancellationToken)
    {
        long? idProduct = await ActiveProductIdAsync(productId, cancellationToken);
        if (idProduct is null) return null;

        IQueryable<ProductFeedback> approved = dbContext.ProductFeedback.AsNoTracking().Where(x =>
            x.IdProduct == idProduct && x.FeedbackType == type && x.IdStatus == ProductFeedbackStatus.Approved);
        long totalCount = await approved.LongCountAsync(cancellationToken);
        bool requiresRating = await dbContext.Set<ProductFeedbackType>().AsNoTracking().Where(item => item.Code == type).Select(item => item.RequiresRating).SingleAsync(cancellationToken);
        decimal? averageRating = requiresRating
            ? await approved.Where(x => x.Rating.HasValue).Select(x => (decimal?)x.Rating!.Value)
                .AverageAsync(cancellationToken)
            : null;

        List<ProductFeedback> rows = await dbContext.ProductFeedback.AsNoTracking().Where(x =>
                x.IdProduct == idProduct && x.FeedbackType == type &&
                (x.IdStatus == ProductFeedbackStatus.Approved ||
                 (x.IdStatus == ProductFeedbackStatus.Pending && profileId.HasValue && x.IdProfile == profileId)))
            .OrderByDescending(x => x.CreatedAtUtc).ThenByDescending(x => x.Id).Take(500)
            .ToListAsync(cancellationToken);

        ProductFeedbackItem[] items = rows.Select(x => { return new ProductFeedbackItem(
                x.Id, x.DisplayName, x.FeedbackText, x.Rating, x.IdStatus, x.AdminReply,
                new DateTimeOffset(DateTime.SpecifyKind(x.CreatedAtUtc, DateTimeKind.Utc)),
                x.RepliedAtUtc is DateTime repliedAt
                    ? new DateTimeOffset(DateTime.SpecifyKind(repliedAt, DateTimeKind.Utc))
                    : null); }).ToArray();

        return new ProductFeedbackSnapshot(items, totalCount, averageRating);
    }

    public async Task<decimal?> AddAsync(int productId, long? profileId, string type, string name, string text,
        byte? rating, CancellationToken cancellationToken)
    {
        long? idProduct = await ActiveProductIdAsync(productId, cancellationToken);
        if (idProduct is null) return null;

        var feedback = new ProductFeedback
        {
            IdProduct = idProduct.Value,
            IdProfile = profileId,
            FeedbackType = type,
            DisplayName = name,
            FeedbackText = text,
            Rating = rating,
            IdStatus = ProductFeedbackStatus.Pending,
            CreatedAtUtc = DateTime.UtcNow
        };
        dbContext.ProductFeedback.Add(feedback);
        await dbContext.SaveChangesAsync(cancellationToken);

        return feedback.Id;
    }

    public async Task<int?> ImportLegacyAsync(int productId, long? profileId, string type,
        IReadOnlyList<ProductFeedbackLegacyItem> items, CancellationToken cancellationToken)
    {
        await using var transaction =
            await dbContext.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        long? idProduct = await ActiveProductIdAsync(productId, cancellationToken);
        if (idProduct is null)
        {
            await transaction.RollbackAsync(cancellationToken);

            return null;
        }

        bool requiresRating = await dbContext.Set<ProductFeedbackType>().AsNoTracking().Where(item => item.Code == type).Select(item => item.RequiresRating).SingleAsync(cancellationToken);
        List<ProductFeedback> existing = await dbContext.ProductFeedback
            .Where(x => x.IdProduct == idProduct && x.FeedbackType == type).ToListAsync(cancellationToken);
        var known = existing.Select(x => { return (x.DisplayName, x.FeedbackText, x.CreatedAtUtc); }).ToHashSet();
        var knownWithoutDate = existing.Select(x => { return (x.DisplayName, x.FeedbackText); }).ToHashSet();
        var imported = new List<ProductFeedback>();

        foreach (ProductFeedbackLegacyItem item in items)
        {
            DateTime? sourceDate = item.CreatedAt?.UtcDateTime;
            DateTime createdAt = sourceDate is null ? DateTime.UtcNow : TruncateToMilliseconds(sourceDate.Value);
            bool duplicate = sourceDate is null
                ? knownWithoutDate.Contains((item.Name, item.Text))
                : known.Contains((item.Name, item.Text, createdAt));
            if (duplicate) continue;

            var feedback = new ProductFeedback
            {
                IdProduct = idProduct.Value,
                IdProfile = profileId,
                FeedbackType = type,
                DisplayName = item.Name,
                FeedbackText = item.Text,
                Rating = requiresRating ? item.Rating : null,
                IdStatus = ProductFeedbackStatus.Pending,
                CreatedAtUtc = createdAt
            };
            imported.Add(feedback);
            known.Add((feedback.DisplayName, feedback.FeedbackText, feedback.CreatedAtUtc));
            if (sourceDate is null) knownWithoutDate.Add((feedback.DisplayName, feedback.FeedbackText));
        }

        if (imported.Count > 0)
        {
            dbContext.ProductFeedback.AddRange(imported);
            await dbContext.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);

        return imported.Count;
    }

    public Task<bool> StatusExistsAsync(int statusId, CancellationToken cancellationToken)
    {
        return dbContext.ProductFeedbackStatuses.AsNoTracking()
            .AnyAsync(status => status.Id == statusId, cancellationToken);
    }

    public async Task<IReadOnlyList<ProductFeedbackStatusData>> ReadStatusesAsync(
        CancellationToken cancellationToken)
    {
        return await dbContext.ProductFeedbackStatuses.AsNoTracking()
            .OrderBy(status => status.Id).Select(status => new ProductFeedbackStatusData(status.Id, status.Name,
                status.NameEn)).ToListAsync(cancellationToken);
    }

    public async Task<(int Total, IReadOnlyList<ProductFeedbackAdminItem> Items)> ReadAdminAsync(string type,
        int? statusId, string search, DateTime? fromUtc, DateTime? untilUtc, int offset, int pageSize,
        CancellationToken cancellationToken)
    {
        var query = dbContext.ProductFeedback.AsNoTracking().Where(feedback => feedback.FeedbackType == type);
        if (statusId.HasValue) query = query.Where(feedback => feedback.IdStatus == statusId.Value);
        if (fromUtc.HasValue) query = query.Where(feedback => feedback.CreatedAtUtc >= fromUtc.Value);
        if (untilUtc.HasValue) query = query.Where(feedback => feedback.CreatedAtUtc < untilUtc.Value);
        if (search.Length > 0)
            query = query.WhereSearch(feedback => feedback.Product.ProductKey.Contains(search) ||
                                                  feedback.Product.NameFa.Contains(search) ||
                                                  feedback.DisplayName.Contains(search) ||
                                                  feedback.FeedbackText.Contains(search));
        int total = await query.CountAsync(cancellationToken);
        var items = await query.OrderByDescending(feedback => feedback.CreatedAtUtc)
            .ThenByDescending(feedback => feedback.Id)
            .Skip(offset).Take(pageSize)
            .Select(feedback => new ProductFeedbackAdminItem(feedback.Id, feedback.IdProduct,
                feedback.Product.ProductKey, feedback.Product.NameFa, feedback.DisplayName, feedback.FeedbackText,
                feedback.Rating, feedback.IdStatus, feedback.Status.Name, feedback.AdminReply,
                feedback.CreatedAtUtc, feedback.RepliedAtUtc)).ToListAsync(cancellationToken);
        return (total, items);
    }

    public async Task<bool> ModerateAsync(long id, string type, int statusId, string? reply,
        CancellationToken cancellationToken)
    {
        var feedback = await dbContext.ProductFeedback.SingleOrDefaultAsync(item => item.Id == id &&
            item.FeedbackType == type, cancellationToken);
        if (feedback is null) return false;
        feedback.IdStatus = statusId;
        feedback.AdminReply = reply;
        feedback.RepliedAtUtc = reply is null ? null : DateTime.UtcNow;
        await dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    private Task<long?> ActiveProductIdAsync(int productId, CancellationToken cancellationToken)
    {
        return dbContext.Products.AsNoTracking().Where(x => x.Id == productId && x.IsStoreEnabled)
            .Select(x => (long?)x.Id).SingleOrDefaultAsync(cancellationToken);
    }

    private static DateTime TruncateToMilliseconds(DateTime value)
    {
        return new(value.Ticks - value.Ticks % TimeSpan.TicksPerMillisecond, DateTimeKind.Utc);
    }
}
