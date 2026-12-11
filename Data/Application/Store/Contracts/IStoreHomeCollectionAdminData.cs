using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreHomeCollectionAdminData
{
    Task<HomeCollectionAdminData> ReadAsync(CancellationToken cancellationToken);

    Task<HomeCollectionCandidatesPage> ReadCandidatesAsync(string search, int page,
        CancellationToken cancellationToken);

    Task<HomeCollectionMutationStatus> AddProductsAsync(IReadOnlyCollection<decimal> productIds,
        CancellationToken cancellationToken);

    Task<HomeCollectionMutationStatus> UpdateProductAsync(long id, int sortOrder, string operation,
        CancellationToken cancellationToken);

    Task<HomeCollectionMutationStatus> UpdateProductsOrderAsync(IReadOnlyList<decimal> itemIds,
        IReadOnlyList<int> sortOrders, CancellationToken cancellationToken);

    Task<HomeCollectionMutationStatus> AddCategoriesAsync(IReadOnlyCollection<long> categoryIds,
        CancellationToken cancellationToken);

    Task<HomeCollectionMutationStatus> UpdateCategoryAsync(long id, int sortOrder, bool isActive, string operation,
        CancellationToken cancellationToken);
}
