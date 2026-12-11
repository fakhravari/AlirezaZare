namespace Shop.Data.Application.Store.Models;

public sealed record CustomerAdminUpdate(
    string Email,
    string FirstName,
    string LastName,
    string? Phone,
    string ExpectedEmail,
    string ExpectedFirstName,
    string ExpectedLastName,
    string? ExpectedPhone,
    string? Password);
