using Shop.Data.Application.Store.Models;
using Microsoft.EntityFrameworkCore;
using System.Data;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreMagazineAdminData(ShopDbContext db) : IStoreMagazineAdminData
{
    public async Task<MagazineReferenceAddStatus> AddReferenceAsync(string kind, string value, decimal articleId,
        CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var article = await db.MagazineArticles.SingleOrDefaultAsync(item => item.Id == articleId, cancellationToken);
        if (article is null) return MagazineReferenceAddStatus.ArticleNotFound;
        long oldId;
        switch (kind)
        {
            case "category":
                oldId = article.IdCategory;
                article.Category =
                    await db.MagazineArticleCategories.SingleOrDefaultAsync(item => item.CategoryKey == value,
                        cancellationToken) ?? new MagazineArticleCategory { CategoryKey = value };
                if (article.Category.Id == 0) db.MagazineArticleCategories.Add(article.Category);
                break;
            case "branch":
                oldId = article.IdBranch;
                article.Branch =
                    await db.MagazineArticleBranches.SingleOrDefaultAsync(item => item.BranchKey == value,
                        cancellationToken) ?? new MagazineArticleBranch { BranchKey = value };
                if (article.Branch.Id == 0) db.MagazineArticleBranches.Add(article.Branch);
                break;
            case "topic":
                oldId = article.IdTopic;
                article.Topic =
                    await db.MagazineArticleTopics.SingleOrDefaultAsync(item => item.TopicKey == value,
                        cancellationToken) ?? new MagazineArticleTopic { TopicKey = value };
                if (article.Topic.Id == 0) db.MagazineArticleTopics.Add(article.Topic);
                break;
            case "area":
                oldId = article.IdArea;
                article.Area =
                    await db.MagazineArticleAreas.SingleOrDefaultAsync(item => item.AreaKey == value,
                        cancellationToken) ?? new MagazineArticleArea { AreaKey = value };
                if (article.Area.Id == 0) db.MagazineArticleAreas.Add(article.Area);
                break;
            default: return MagazineReferenceAddStatus.InvalidKind;
        }

        await db.SaveChangesAsync(cancellationToken);
        await RemoveUnusedReferenceAsync(kind, oldId, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return MagazineReferenceAddStatus.AddedAndLinked;
    }

    private async Task RemoveUnusedReferenceAsync(string kind, long id, CancellationToken cancellationToken)
    {
        switch (kind)
        {
            case "category" when !await db.MagazineArticles.AnyAsync(item => item.IdCategory == id, cancellationToken):
                var category = await db.MagazineArticleCategories.FindAsync([id], cancellationToken);
                if (category is not null) db.MagazineArticleCategories.Remove(category);
                break;
            case "branch" when !await db.MagazineArticles.AnyAsync(item => item.IdBranch == id, cancellationToken):
                var branch = await db.MagazineArticleBranches.FindAsync([id], cancellationToken);
                if (branch is not null) db.MagazineArticleBranches.Remove(branch);
                break;
            case "topic" when !await db.MagazineArticles.AnyAsync(item => item.IdTopic == id, cancellationToken):
                var topic = await db.MagazineArticleTopics.FindAsync([id], cancellationToken);
                if (topic is not null) db.MagazineArticleTopics.Remove(topic);
                break;
            case "area" when !await db.MagazineArticles.AnyAsync(item => item.IdArea == id, cancellationToken):
                var area = await db.MagazineArticleAreas.FindAsync([id], cancellationToken);
                if (area is not null) db.MagazineArticleAreas.Remove(area);
                break;
        }
    }

    public async Task<MagazineReferenceDeleteStatus> DeleteReferenceAsync(string kind, string value,
        CancellationToken cancellationToken)
    {
        switch (kind)
        {
            case "category":
                var category =
                    await db.MagazineArticleCategories.SingleOrDefaultAsync(item => item.CategoryKey == value,
                        cancellationToken);
                if (category is null) return MagazineReferenceDeleteStatus.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdCategory == category.Id, cancellationToken))
                    return MagazineReferenceDeleteStatus.InUse;
                db.MagazineArticleCategories.Remove(category);
                break;
            case "branch":
                var branch =
                    await db.MagazineArticleBranches.SingleOrDefaultAsync(item => item.BranchKey == value,
                        cancellationToken);
                if (branch is null) return MagazineReferenceDeleteStatus.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdBranch == branch.Id, cancellationToken))
                    return MagazineReferenceDeleteStatus.InUse;
                db.MagazineArticleBranches.Remove(branch);
                break;
            case "topic":
                var topic = await db.MagazineArticleTopics.SingleOrDefaultAsync(item => item.TopicKey == value,
                    cancellationToken);
                if (topic is null) return MagazineReferenceDeleteStatus.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdTopic == topic.Id, cancellationToken))
                    return MagazineReferenceDeleteStatus.InUse;
                db.MagazineArticleTopics.Remove(topic);
                break;
            case "area":
                var area = await db.MagazineArticleAreas.SingleOrDefaultAsync(item => item.AreaKey == value,
                    cancellationToken);
                if (area is null) return MagazineReferenceDeleteStatus.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdArea == area.Id, cancellationToken))
                    return MagazineReferenceDeleteStatus.InUse;
                db.MagazineArticleAreas.Remove(area);
                break;
            default: return MagazineReferenceDeleteStatus.InvalidKind;
        }

        await db.SaveChangesAsync(cancellationToken);
        return MagazineReferenceDeleteStatus.Deleted;
    }

    public async Task<MagazineArticleReferenceData> ReadReferencesAsync(CancellationToken cancellationToken)
    {
        return new(
            await db.MagazineArticleCategories.AsNoTracking().OrderBy(item => item.CategoryKey)
                .Select(item => item.CategoryKey).ToListAsync(cancellationToken),
            await db.MagazineArticleBranches.AsNoTracking().OrderBy(item => item.BranchKey)
                .Select(item => item.BranchKey).ToListAsync(cancellationToken),
            await db.MagazineArticleTopics.AsNoTracking().OrderBy(item => item.TopicKey).Select(item => item.TopicKey)
                .ToListAsync(cancellationToken),
            await db.MagazineArticleAreas.AsNoTracking().OrderBy(item => item.AreaKey).Select(item => item.AreaKey)
                .ToListAsync(cancellationToken));
    }

    public async Task<IReadOnlyList<MagazineArticleListData>> ReadArticlesAsync(CancellationToken cancellationToken)
    {
        return await db.MagazineArticles.AsNoTracking()
            .OrderByDescending(article => article.UpdatedAtUtc ?? article.CreatedAtUtc)
            .Select(article => new MagazineArticleListData(article.Id, article.ArticleKey, article.Title,
                article.Category.CategoryKey, article.IsPublished, article.Sections.Count))
            .ToListAsync(cancellationToken);
    }

    public async Task<MagazineArticleEditData?> ReadArticleAsync(long id, CancellationToken cancellationToken)
    {
        return await db.MagazineArticles.AsNoTracking().Where(article => article.Id == id)
            .Select(article => new MagazineArticleEditData(article.ArticleKey, article.Category.CategoryKey,
                article.Title, article.Summary, article.Author, article.Kicker, article.Branch.BranchKey,
                article.Topic.TopicKey, article.Area.AreaKey, article.HeroImagePath, article.ContentImagePath,
                article.ReadTimeMinutes, article.ReadTimeText, article.Lead, article.Conclusion, article.IsPublished,
                article.Sections.OrderBy(section => section.SortOrder)
                    .Select(section => new MagazineArticleSectionData(section.Heading, section.Body)).ToArray()))
            .SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<MagazineArticleSaveResult> SaveArticleAsync(long? id, MagazineArticleUpdate update,
        CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        if (await db.MagazineArticles.AnyAsync(article => article.ArticleKey == update.ArticleKey &&
                                                          article.Id != (id ?? 0), cancellationToken))
            return new(MagazineArticleSaveResultKind.DuplicateKey);
        var category =
            await db.MagazineArticleCategories.SingleOrDefaultAsync(item => item.CategoryKey == update.Category,
                cancellationToken);
        var branch =
            await db.MagazineArticleBranches.SingleOrDefaultAsync(item => item.BranchKey == update.Branch,
                cancellationToken);
        var topic = await db.MagazineArticleTopics.SingleOrDefaultAsync(item => item.TopicKey == update.Topic,
            cancellationToken);
        var area = await db.MagazineArticleAreas.SingleOrDefaultAsync(item => item.AreaKey == update.Area,
            cancellationToken);
        if (category is null || branch is null || topic is null || area is null)
            return new(MagazineArticleSaveResultKind.InvalidReference);
        var article = id is null
            ? new MagazineArticle { CreatedAtUtc = DateTime.UtcNow }
            : await db.MagazineArticles.Include(item => item.Sections)
                .SingleOrDefaultAsync(item => item.Id == id.Value, cancellationToken);
        if (article is null) return new(MagazineArticleSaveResultKind.NotFound);
        long oldCategoryId = article.IdCategory,
            oldBranchId = article.IdBranch,
            oldTopicId = article.IdTopic,
            oldAreaId = article.IdArea;
        article.ArticleKey = update.ArticleKey;
        article.Category = category;
        article.Branch = branch;
        article.Topic = topic;
        article.Area = area;
        article.Title = update.Title;
        article.Summary = update.Summary;
        article.Author = Clean(update.Author);
        article.Kicker = Clean(update.Kicker);
        article.HeroImagePath = Clean(update.HeroImagePath);
        article.ContentImagePath = Clean(update.ContentImagePath);
        article.ReadTimeMinutes = update.ReadTimeMinutes;
        article.ReadTimeText = Clean(update.ReadTimeText);
        article.Lead = Clean(update.Lead);
        article.Conclusion = Clean(update.Conclusion);
        article.IsPublished = update.IsPublished;
        article.UpdatedAtUtc = DateTime.UtcNow;
        article.Sections.Clear();
        int order = 0;
        foreach (var section in update.Sections)
            article.Sections.Add(new MagazineArticleSection
                { Heading = section.Heading, Body = section.Body, SortOrder = order++ });
        if (id is null) db.MagazineArticles.Add(article);
        await db.SaveChangesAsync(cancellationToken);
        await RemoveUnusedReferenceAsync("category", oldCategoryId, cancellationToken);
        await RemoveUnusedReferenceAsync("branch", oldBranchId, cancellationToken);
        await RemoveUnusedReferenceAsync("topic", oldTopicId, cancellationToken);
        await RemoveUnusedReferenceAsync("area", oldAreaId, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return new(MagazineArticleSaveResultKind.Saved, article.Id);
    }

    public async Task<MagazineArticleDeleteStatus> DeleteArticleAsync(long id, CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var article = await db.MagazineArticles.Include(item => item.Sections)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (article is null) return MagazineArticleDeleteStatus.NotFound;
        if (await db.AccountArticleInteractions.AnyAsync(item => item.IdMagazineArticle == id, cancellationToken))
            return MagazineArticleDeleteStatus.HasInteractions;
        long categoryId = article.IdCategory,
            branchId = article.IdBranch,
            topicId = article.IdTopic,
            areaId = article.IdArea;
        db.MagazineArticles.Remove(article);
        await db.SaveChangesAsync(cancellationToken);
        await RemoveUnusedReferenceAsync("category", categoryId, cancellationToken);
        await RemoveUnusedReferenceAsync("branch", branchId, cancellationToken);
        await RemoveUnusedReferenceAsync("topic", topicId, cancellationToken);
        await RemoveUnusedReferenceAsync("area", areaId, cancellationToken);
        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return MagazineArticleDeleteStatus.Deleted;
    }

    private static string? Clean(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
