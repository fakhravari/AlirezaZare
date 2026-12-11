using Shop.Data.Application.Admin.Contracts;
using System.Text.Json;

namespace Shop.Data.Application.Warehouse.Models;

public sealed record SalesPlanMappingInput(
    long CompanyId,
    long WarehouseId,
    long SalesPlanId,
    bool IsDefault = false);
