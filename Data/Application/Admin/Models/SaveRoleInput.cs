namespace Shop.Data.Application.Admin.Models;

public sealed record SaveRoleInput(string? Name, bool IsActive, long[]? PermissionIds);
