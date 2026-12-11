namespace Shop.Data.Application.Warehouse.Models;

public sealed record PaidOrderData(
    decimal Id,
    string OrderNumber,
    decimal TotalAmount,
    int ItemCount,
    DateTime PaidAtUtc,
    string CustomerName);
