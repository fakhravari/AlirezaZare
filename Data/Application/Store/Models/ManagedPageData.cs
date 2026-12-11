namespace Shop.Data.Application.Store.Models;

public sealed record ManagedPageData(
    long Id,
    string PageKey,
    string RoutePath,
    string Title,
    string? Description,
    IReadOnlyList<ManagedPageSectionData> Sections);
