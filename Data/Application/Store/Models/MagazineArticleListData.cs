namespace Shop.Data.Application.Store.Models;

public sealed record MagazineArticleListData(
    decimal Id,
    string ArticleKey,
    string Title,
    string Category,
    bool IsPublished,
    int SectionCount);
