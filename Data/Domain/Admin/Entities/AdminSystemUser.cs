using WarehouseEntity = Shop.Data.Domain.Warehouse.Entities.Warehouse;

using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Admin.Entities;

public sealed class AdminSystemUser
{
    public long Id { get; set; }
    public string UserName { get; set; } = string.Empty;
    public string NormalizedUserName { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public Guid SecurityStamp { get; set; } = Guid.NewGuid();
    public bool IsActive { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public DateTime? LastLoginAtUtc { get; set; }
    public ICollection<AdminUserRole> Roles { get; set; } = [];
    public ICollection<AdminSystemUserWarehouse> Warehouses { get; set; } = [];
}

public sealed class AdminRole
{
    public long Id { get; set; }
    public string RoleKey { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public ICollection<AdminUserRole> Users { get; set; } = [];
    public ICollection<AdminRolePermission> Permissions { get; set; } = [];
}

public sealed class AdminPermission
{
    [JsonIgnore]
    public AdminPermission? Parent { get; set; }

    public long Id { get; set; }
    public string PermissionKey { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public string? ParentPermissionKey { get; set; }
    public string Area { get; set; } = string.Empty;
    public string Controller { get; set; } = string.Empty;
    public string Action { get; set; } = string.Empty;
    public string? FeatureKey { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

public sealed class AdminUserRole
{
    public long IdUser { get; set; }
    public long IdRole { get; set; }
    public AdminSystemUser User { get; set; } = null!;
    public AdminRole Role { get; set; } = null!;
}

public sealed class AdminRolePermission
{
    public long IdRole { get; set; }
    public long IdPermission { get; set; }
    public AdminRole Role { get; set; } = null!;
    public AdminPermission Permission { get; set; } = null!;
}

public sealed class AdminSystemUserWarehouse
{
    [JsonIgnore]
    public WarehouseEntity Warehouse { get; set; } = null!;

    public long Id { get; set; }
    public long IdUser { get; set; }
    public long IdWarehouse { get; set; }
    public AdminSystemUser User { get; set; } = null!;
    public DateTime GrantedAtUtc { get; set; }
}
