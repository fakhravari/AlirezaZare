namespace Shop.Data.Application.Store.Models;

public sealed record CatalogFeatureValueData(
    long Id,
    string Name,
    bool IsActive,
    string TreePathIds,
    string TreePathNames,
    string? ValueKey = null,
    string? NameEn = null,
    string? HexCode = null,
    bool CanDelete = false);
