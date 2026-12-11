namespace Shop.Data.Application.Store.Models;

public sealed record HomeCollectionProductData(
    decimal Id,
    decimal ProductId,
    string Name,
    string Category,
    string Code,
    int SortOrder,
    bool IsStoreEnabled);
