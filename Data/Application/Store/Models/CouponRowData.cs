namespace Shop.Data.Application.Store.Models;

public sealed record CouponRowData(
    decimal Id,
    string Code,
    int DiscountPercent,
    int UsageLimit,
    bool Enabled,
    DateOnly ExpiresOn,
    int Uses,
    decimal Discount,
    bool HasOrders,
    decimal? IdProfile,
    string? CustomerEmail);
