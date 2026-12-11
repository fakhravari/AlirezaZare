namespace Shop.Data.Application.Admin.Models;

public sealed record SaveSystemUserInput(
    long? Id,
    string UserName,
    string DisplayName,
    string? Password,
    bool IsActive,
    long[]? RoleIds,
    long[]? WarehouseIds);
