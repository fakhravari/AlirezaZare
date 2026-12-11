namespace Shop.Data.Application.Store.Models;

public sealed record PaymentInstitutionAdminData(long Id, string Code, string Name, string? LogoPath, bool IsActive);
