using Shop.Data.Application.Warehouse.Models;
namespace Shop.Data.Application.Warehouse.Contracts;

public interface IStorePaidOrderDispatchData
{
    Task<long?> ReadSalesWarehouseIdAsync(CancellationToken cancellationToken);

    Task<PaidOrderPageData> ReadPaidOrdersAsync(string search, int page, int pageSize,
        CancellationToken cancellationToken);

    Task<StoreDispatchResult> CreateAsync(decimal[] orderIds, string actor, CancellationToken cancellationToken);
}
