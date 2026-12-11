namespace Shop.Data.Application.Warehouse.Models;

public sealed record StoreDispatchResult(bool Success, string? Error, decimal VoucherId, decimal? VoucherNumber);
