namespace Shop.Data.Application.Store.Models;

public sealed record CouponIndexData(
    List<CouponRowData> Coupons,
    string Query,
    string Status,
    int Page,
    int Total,
    int Uses,
    decimal Discount,
    DateOnly Today);
