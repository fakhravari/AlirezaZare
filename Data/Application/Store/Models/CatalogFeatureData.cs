namespace Shop.Data.Application.Store.Models;

public sealed record CatalogFeatureData(
    long Id,
    string Name,
    byte Kind,
    bool IsActive,
    string? IconClass,
    byte FilterColumns,
    string TreePathIds,
    string TreePathNames,
    IReadOnlyList<CatalogFeatureValueData> Values,
    bool CanDelete);
