namespace Shop.Data.Application.Store.Models;

public sealed record CouponOrderRowData(
    decimal Id,
    string OrderNumber,
    string Customer,
    string Status,
    DateTime CreatedAtUtc,
    decimal Subtotal,
    decimal Discount,
    decimal Total);
