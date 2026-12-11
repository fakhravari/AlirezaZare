using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Warehouse.Models;

public sealed record SaveVoucherInput(
    long WarehouseId,
    long VoucherTypeId,
    long PartyId,
    long SalesPlanId,
    DateOnly VoucherDate,
    string Status,
    string? Reason,
    string? ExternalReference,
    IReadOnlyList<VoucherLineInput>? Lines);
