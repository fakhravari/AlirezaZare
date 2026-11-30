namespace Shop.Data.Application.Store.Contracts;

public interface IStoreHomeCollectionAdminData
{
    Task<HomeCollectionAdminData> ReadAsync(CancellationToken cancellationToken);
    Task<HomeCollectionCandidatesPage> ReadCandidatesAsync(string search, int page,
        CancellationToken cancellationToken);
    Task<HomeCollectionMutationResult> AddProductsAsync(IReadOnlyCollection<decimal> productIds,
        CancellationToken cancellationToken);
    Task<HomeCollectionMutationResult> UpdateProductAsync(long id, int sortOrder, string operation,
        CancellationToken cancellationToken);
    Task<HomeCollectionMutationResult> UpdateProductsOrderAsync(IReadOnlyList<decimal> itemIds,
        IReadOnlyList<int> sortOrders, CancellationToken cancellationToken);
    Task<HomeCollectionMutationResult> AddCategoriesAsync(IReadOnlyCollection<long> categoryIds,
        CancellationToken cancellationToken);
    Task<HomeCollectionMutationResult> UpdateCategoryAsync(long id, int sortOrder, bool isActive, string operation,
        CancellationToken cancellationToken);
}

public sealed record HomeCollectionProductData(decimal Id, decimal ProductId, string Name, string Category, string Code,
    int SortOrder, bool IsStoreEnabled);
public sealed record HomeCollectionCategoryData(long Id, string Name, int ProductCount);
public sealed record HomeCollectionTabData(long Id, long CategoryId, string Name, int SortOrder, bool IsActive,
    bool CategoryActive, int ProductCount);
public sealed record HomeCollectionCandidateData(decimal Id, string Name, string Code);
public sealed record HomeCollectionAdminData(IReadOnlyList<HomeCollectionProductData> Products,
    IReadOnlyList<HomeCollectionTabData> Tabs, IReadOnlyList<HomeCollectionCategoryData> Categories,
    bool TabsReady);
public sealed record HomeCollectionCandidatesPage(IReadOnlyList<HomeCollectionCandidateData> Items, bool More);
public enum HomeCollectionMutationResult { Saved, NotFound, InvalidProduct, InvalidCategory, SortOrderLimit, InvalidOperation }
