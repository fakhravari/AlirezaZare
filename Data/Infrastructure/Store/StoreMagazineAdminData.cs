using Microsoft.EntityFrameworkCore;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreMagazineAdminData(ShopDbContext db) : IStoreMagazineAdminData
{
    public async Task<bool> HasReferenceAsync(string kind, string value, CancellationToken cancellationToken)
    {
        return kind switch
        {
            "category" => await db.MagazineArticleCategories.AnyAsync(item => item.CategoryKey == value, cancellationToken),
            "branch" => await db.MagazineArticleBranches.AnyAsync(item => item.BranchKey == value, cancellationToken),
            "topic" => await db.MagazineArticleTopics.AnyAsync(item => item.TopicKey == value, cancellationToken),
            "area" => await db.MagazineArticleAreas.AnyAsync(item => item.AreaKey == value, cancellationToken),
            _ => false
        };
    }

    public async Task<bool> AddReferenceAsync(string kind, string value, CancellationToken cancellationToken)
    {
        if (await HasReferenceAsync(kind, value, cancellationToken)) return false;
        switch (kind)
        {
            case "category": db.MagazineArticleCategories.Add(new MagazineArticleCategory { CategoryKey = value }); break;
            case "branch": db.MagazineArticleBranches.Add(new MagazineArticleBranch { BranchKey = value }); break;
            case "topic": db.MagazineArticleTopics.Add(new MagazineArticleTopic { TopicKey = value }); break;
            case "area": db.MagazineArticleAreas.Add(new MagazineArticleArea { AreaKey = value }); break;
            default: return false;
        }
        await db.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<MagazineReferenceDeleteResult> DeleteReferenceAsync(string kind, string value, CancellationToken cancellationToken)
    {
        switch (kind)
        {
            case "category":
                var category = await db.MagazineArticleCategories.SingleOrDefaultAsync(item => item.CategoryKey == value, cancellationToken);
                if (category is null) return MagazineReferenceDeleteResult.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdCategory == category.Id, cancellationToken)) return MagazineReferenceDeleteResult.InUse;
                db.MagazineArticleCategories.Remove(category);
                break;
            case "branch":
                var branch = await db.MagazineArticleBranches.SingleOrDefaultAsync(item => item.BranchKey == value, cancellationToken);
                if (branch is null) return MagazineReferenceDeleteResult.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdBranch == branch.Id, cancellationToken)) return MagazineReferenceDeleteResult.InUse;
                db.MagazineArticleBranches.Remove(branch);
                break;
            case "topic":
                var topic = await db.MagazineArticleTopics.SingleOrDefaultAsync(item => item.TopicKey == value, cancellationToken);
                if (topic is null) return MagazineReferenceDeleteResult.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdTopic == topic.Id, cancellationToken)) return MagazineReferenceDeleteResult.InUse;
                db.MagazineArticleTopics.Remove(topic);
                break;
            case "area":
                var area = await db.MagazineArticleAreas.SingleOrDefaultAsync(item => item.AreaKey == value, cancellationToken);
                if (area is null) return MagazineReferenceDeleteResult.NotFound;
                if (await db.MagazineArticles.AnyAsync(item => item.IdArea == area.Id, cancellationToken)) return MagazineReferenceDeleteResult.InUse;
                db.MagazineArticleAreas.Remove(area);
                break;
            default: return MagazineReferenceDeleteResult.InvalidKind;
        }
        await db.SaveChangesAsync(cancellationToken);
        return MagazineReferenceDeleteResult.Deleted;
    }

    public async Task<MagazineArticleReferenceData> ReadReferencesAsync(CancellationToken cancellationToken)
    {
        return new(
            await db.MagazineArticleCategories.AsNoTracking().OrderBy(item => item.CategoryKey).Select(item => item.CategoryKey).ToListAsync(cancellationToken),
            await db.MagazineArticleBranches.AsNoTracking().OrderBy(item => item.BranchKey).Select(item => item.BranchKey).ToListAsync(cancellationToken),
            await db.MagazineArticleTopics.AsNoTracking().OrderBy(item => item.TopicKey).Select(item => item.TopicKey).ToListAsync(cancellationToken),
            await db.MagazineArticleAreas.AsNoTracking().OrderBy(item => item.AreaKey).Select(item => item.AreaKey).ToListAsync(cancellationToken));
    }

    public async Task<IReadOnlyList<MagazineArticleListData>> ReadArticlesAsync(CancellationToken cancellationToken)
    {
        return await db.MagazineArticles.AsNoTracking().OrderByDescending(article => article.UpdatedAtUtc ?? article.CreatedAtUtc)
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
        if (await db.MagazineArticles.AnyAsync(article => article.ArticleKey == update.ArticleKey &&
                article.Id != (id ?? 0), cancellationToken))
            return new(MagazineArticleSaveResultKind.DuplicateKey);
        var category = await db.MagazineArticleCategories.SingleOrDefaultAsync(item => item.CategoryKey == update.Category, cancellationToken);
        var branch = await db.MagazineArticleBranches.SingleOrDefaultAsync(item => item.BranchKey == update.Branch, cancellationToken);
        var topic = await db.MagazineArticleTopics.SingleOrDefaultAsync(item => item.TopicKey == update.Topic, cancellationToken);
        var area = await db.MagazineArticleAreas.SingleOrDefaultAsync(item => item.AreaKey == update.Area, cancellationToken);
        if (category is null || branch is null || topic is null || area is null) return new(MagazineArticleSaveResultKind.InvalidReference);
        var article = id is null
            ? new MagazineArticle { CreatedAtUtc = DateTime.UtcNow }
            : await db.MagazineArticles.Include(item => item.Sections)
                .SingleOrDefaultAsync(item => item.Id == id.Value, cancellationToken);
        if (article is null) return new(MagazineArticleSaveResultKind.NotFound);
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
        return new(MagazineArticleSaveResultKind.Saved, article.Id);
    }

    public async Task<MagazineArticleDeleteResult> DeleteArticleAsync(long id, CancellationToken cancellationToken)
    {
        var article = await db.MagazineArticles.Include(item => item.Sections)
            .SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (article is null) return MagazineArticleDeleteResult.NotFound;
        if (await db.AccountArticleInteractions.AnyAsync(item => item.IdMagazineArticle == id, cancellationToken))
            return MagazineArticleDeleteResult.HasInteractions;
        db.MagazineArticles.Remove(article);
        await db.SaveChangesAsync(cancellationToken);
        return MagazineArticleDeleteResult.Deleted;
    }

    private static string? Clean(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
