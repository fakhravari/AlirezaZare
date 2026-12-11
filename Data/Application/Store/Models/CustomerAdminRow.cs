namespace Shop.Data.Application.Store.Models;

public sealed record CustomerAdminRow(
    decimal Id,
    string FirstName,
    string LastName,
    string Email,
    string? Phone,
    DateTime CreatedAtUtc,
    int OrderCount,
    string? Password);
