using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreCouponAdminData
{
    Task<CouponIndexData> ReadAsync(string query, string status, int page, DateOnly today,
        CancellationToken cancellationToken);

    Task<CouponReportData?> ReadReportAsync(decimal id, int page, CancellationToken cancellationToken);
    Task<CouponMutationStatus> DeleteAsync(decimal id, CancellationToken cancellationToken);

    Task<CouponMutationStatus> SaveAsync(long? id, string code, int discountPercent, int usageLimit,
        DateOnly expiresOn, bool enabled, string audience, string? customerEmail,
        CancellationToken cancellationToken);
}
