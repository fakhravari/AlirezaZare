namespace Shop.Data.Application.Admin.Models;

public sealed record AdminRoleData(string RoleKey, bool IsActive, IReadOnlyList<AdminRolePermissionData> Permissions);
