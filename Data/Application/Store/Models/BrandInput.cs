using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record BrandInput(
    string? Key,
    string? NameFa,
    string? NameEn,
    string? CountryCode,
    bool? ShowInStore,
    int SortOrder,
    string? LogoPath);
