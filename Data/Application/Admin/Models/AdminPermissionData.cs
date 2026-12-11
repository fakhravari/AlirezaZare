namespace Shop.Data.Application.Admin.Models;

public sealed record AdminPermissionData(
    long Id,
    string PermissionKey,
    string? ParentPermissionKey,
    string? Area,
    string? Controller,
    string? Action,
    string? FeatureKey,
    string Name,
    int SortOrder,
    bool IsActive);
