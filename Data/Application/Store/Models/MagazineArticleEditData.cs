namespace Shop.Data.Application.Store.Models;

public sealed record MagazineArticleEditData(
    string ArticleKey,
    string Category,
    string Title,
    string Summary,
    string? Author,
    string? Kicker,
    string Branch,
    string Topic,
    string Area,
    string? HeroImagePath,
    string? ContentImagePath,
    int? ReadTimeMinutes,
    string? ReadTimeText,
    string? Lead,
    string? Conclusion,
    bool IsPublished,
    IReadOnlyList<MagazineArticleSectionData> Sections);
