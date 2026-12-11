namespace Shop.Data.Application.Store.Models;

public sealed record OrderListRowData(
    decimal Id,
    int IdStatus,
    string OrderNumber,
    string Status,
    string StatusName,
    string PaymentMethod,
    long? IdBank,
    string? BankName,
    int ItemCount,
    decimal TotalAmount,
    DateTime CreatedAtUtc,
    string CustomerName,
    decimal CustomerId,
    DateTime? PaidAtUtc);
