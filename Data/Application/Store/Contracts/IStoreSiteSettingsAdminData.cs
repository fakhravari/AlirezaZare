using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreSiteSettingsAdminData
{
    Task<StoreSiteSettingsData?> ReadAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<StoreSalesWarehouseData>> ReadSalesWarehousesAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<StoreFilterGroupData>> ReadFilterGroupsAsync(CancellationToken cancellationToken);

    Task<StoreSettingsSaveStatus> SaveAsync(StoreSiteSettingsData settings, string updatedByUserKey,
        CancellationToken cancellationToken);
}
