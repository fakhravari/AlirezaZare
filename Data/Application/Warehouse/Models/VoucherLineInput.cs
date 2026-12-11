using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Warehouse.Models;

public sealed record VoucherLineInput(decimal InventoryItemId, long UnitId, decimal Quantity, long? SalesPlanId);
