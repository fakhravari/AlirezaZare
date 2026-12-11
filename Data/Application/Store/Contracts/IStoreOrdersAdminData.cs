using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreOrdersAdminData
{
    Task<IReadOnlyList<OrderStatusData>> ReadStatusesAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<PaymentBankData>> ReadPaymentBanksAsync(CancellationToken cancellationToken);

    Task<ManualPaymentStatus> ConfirmManualPaymentAsync(decimal orderId, ManualPaymentInput input,
        CancellationToken cancellationToken);

    Task<ManualPaymentStatus> RejectPaymentAsync(decimal orderId, CancellationToken cancellationToken);

    Task<ShippingStatusUpdateStatus> UpdateShippingStatusAsync(decimal orderId, string expectedStatus, string status,
        CancellationToken cancellationToken);

    Task<OrderListData> ReadOrdersAsync(string search, string status, DateTime? fromUtc, DateTime? untilUtc,
        int offset, int pageSize, CancellationToken cancellationToken);

    Task<OrderDetailsData?> ReadOrderDetailsAsync(decimal orderId, CancellationToken cancellationToken);
}
