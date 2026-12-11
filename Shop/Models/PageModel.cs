namespace Shop.Models;

public record PageModel(SeoModel Seo, string? ViewName = null, bool IsHome = false)
{
    public string? ContentKey { get; init; }
    public ManagedPageContent? ManagedContent { get; init; }
}

public sealed record ManagedPageContent(
    long Id,
    string PageKey,
    string RoutePath,
    string Title,
    string Description,
    bool IsPublished,
    IReadOnlyList<ManagedPageSection> Sections);

public sealed record ManagedPageSection(
    long Id,
    string SectionKey,
    string? Heading,
    string? Body,
    int SortOrder,
    bool IsPublished);

public sealed record PageModel<TModel>(TModel Data, SeoModel Seo, string? ViewName = null, bool IsHome = false)
    : PageModel(Seo, ViewName, IsHome);

public sealed record SeoModel(
    string Title,
    string Description,
    string? Keywords = null,
    string? CanonicalUrl = null,
    string Robots = "index, follow",
    string? ImageUrl = null,
    object? StructuredData = null,
    string OpenGraphType = "website",
    string? SocialImageAlt = null,
    string? ArticleSection = null,
    IReadOnlyList<SeoBreadcrumb>? Breadcrumbs = null);

public sealed record SeoBreadcrumb(string Name, string Url);

public sealed record FaqEntry(string Question, string Answer, string? LinkText = null, string? LinkUrl = null)
{
    public string StructuredAnswer
    {
        get { return LinkText is null ? Answer : $"{Answer} {LinkText}"; }
    }
}

public sealed record ProductDetailsModel(int? Id, string? Name = null);

public sealed record ProfilePageViewModel(
    string Section,
    string Title,
    string Description,
    string Icon,
    IReadOnlyList<AccountOrder> Orders,
    IReadOnlyList<ProfileCouponViewModel> Coupons,
    IReadOnlyList<ProfileGenderOption> Genders);

public sealed record ProfileGenderOption(int Id, string Code, string NameFa);

public sealed record ProfileOrdersViewModel(bool IsActive, IReadOnlyList<AccountOrder> Orders);

public sealed record ProfileCouponViewModel(
    string Id,
    string Code,
    int DiscountPercent,
    int UsageLimit,
    int UsageCount,
    bool Active,
    string StateLabel,
    string ExpiresOn,
    IReadOnlyList<ProfileCouponUseViewModel> Uses);

public sealed record ProfileCouponUseViewModel(string Invoice, string Date, string DateTime);

public sealed record MagazineDetailsModel(
    string Slug,
    string Category,
    string Kicker,
    string Title,
    string Summary,
    string Author,
    string PublishedAt,
    string ReadTime,
    string HeroImage,
    string ContentImage,
    string Lead,
    IReadOnlyList<MagazineSectionModel> Sections,
    string Conclusion,
    IReadOnlyList<MagazineSourceModel>? Sources = null,
    IReadOnlyList<MagazineTagModel>? Tags = null,
    IReadOnlyList<MagazineRelatedArticleModel>? RelatedArticles = null,
    JournalArticleMetrics? Metrics = null);

public sealed record MagazineSectionModel(string Id, string Title, string Content);

public sealed record MagazineSourceModel(string Title, string Url);

public sealed record MagazineTagModel(string Label, string Filter);

public sealed record MagazineRelatedArticleModel(string Slug, string Category, string Title, string Image);

public sealed record JournalArticleMetrics(int Views, int Likes, double AverageRating, int Comments);