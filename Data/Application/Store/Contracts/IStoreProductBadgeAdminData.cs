using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreProductBadgeAdminData
{
    Task<IReadOnlyList<ProductBadgeData>> ReadBadgesAsync(CancellationToken cancellationToken);

    Task<(int Total, IReadOnlyList<ProductBadgeProductData> Items)> ReadProductsAsync(string search, long? badgeId,
        bool withoutBadge, int offset, int pageSize, CancellationToken cancellationToken);

    Task<ProductBadgeSaveResult> SaveBadgeAsync(long? id, string title, string backgroundColor, string textColor,
        string borderColor, CancellationToken cancellationToken);

    Task<ProductBadgeDeleteStatus> DeleteBadgeAsync(long id, CancellationToken cancellationToken);

    Task<ProductBadgeAssignmentStatus> AssignAsync(long productId, long? badgeId,
        CancellationToken cancellationToken);

    Task<ProductBadgeAssignmentStatus> AssignManyAsync(IReadOnlyCollection<ProductBadgeAssignment> assignments,
        CancellationToken cancellationToken);

    Task<int> RemoveFilteredAssignmentsAsync(string search, long badgeId, CancellationToken cancellationToken);
}
