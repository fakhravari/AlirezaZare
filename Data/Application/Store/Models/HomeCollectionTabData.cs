namespace Shop.Data.Application.Store.Models;

public sealed record HomeCollectionTabData(
    long Id,
    long CategoryId,
    string Name,
    int SortOrder,
    bool IsActive,
    bool CategoryActive,
    int ProductCount);
