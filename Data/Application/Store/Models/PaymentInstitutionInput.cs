using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record PaymentInstitutionInput(string? Code, string? NameFa, bool IsActive, string? LogoPath);
