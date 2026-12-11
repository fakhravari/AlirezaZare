namespace Shop.Data.Application.Store.Models;

public sealed record ProfileCouponData(
    string Id,
    string Code,
    int DiscountPercent,
    bool Enabled,
    DateOnly ExpiresOn,
    int UsageLimit,
    int UsageCount,
    IReadOnlyList<ProfileCouponOrderData> Orders);
