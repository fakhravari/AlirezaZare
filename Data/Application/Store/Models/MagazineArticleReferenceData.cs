namespace Shop.Data.Application.Store.Models;

public sealed record MagazineArticleReferenceData(
    IReadOnlyList<string> Categories,
    IReadOnlyList<string> Branches,
    IReadOnlyList<string> Topics,
    IReadOnlyList<string> Areas);
