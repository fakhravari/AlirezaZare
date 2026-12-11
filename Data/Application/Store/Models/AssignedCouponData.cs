namespace Shop.Data.Application.Store.Models;

public sealed record AssignedCouponData(
    string Id,
    string Code,
    int DiscountPercent,
    bool Enabled,
    DateOnly ExpiresOn,
    int UsageLimit);
