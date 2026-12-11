namespace Shop.Data.Application.Admin.Models;

public sealed record AdminIdentityState(
    long Id,
    string UserName,
    string DisplayName,
    Guid SecurityStamp,
    IReadOnlyList<long> WarehouseIds,
    IReadOnlyList<AdminRoleData> Roles,
    IReadOnlyList<AdminPermissionData> AllPermissions);
