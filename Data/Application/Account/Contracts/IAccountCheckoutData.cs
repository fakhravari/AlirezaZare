using Shop.Data.Application.Account.Models;

namespace Shop.Data.Application.Account.Contracts;

public interface IAccountCheckoutData
{
    Task<CheckoutResult> QuoteCouponAsync(long profileId, string? couponCode, CancellationToken ct);

    Task<CheckoutResult> CheckoutAsync(long profileId, long addressId, string paymentMethod, string? couponCode, CancellationToken ct, Guid? idRequest = null, IReadOnlyList<AccountCartLineData>? expectedCart = null);
}
