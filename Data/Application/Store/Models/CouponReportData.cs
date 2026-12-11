namespace Shop.Data.Application.Store.Models;

public sealed record CouponReportData(
    decimal Id,
    string Code,
    int UsageLimit,
    int Uses,
    decimal Subtotal,
    decimal Discount,
    decimal Total,
    int Page,
    List<CouponOrderRowData> Orders);
