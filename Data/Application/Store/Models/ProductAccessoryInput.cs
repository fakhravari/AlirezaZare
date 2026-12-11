using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record ProductAccessoryInput(
    string Name,
    string? Description,
    decimal PriceAmount,
    bool IsRequired,
    int SortOrder,
    bool IsActive,
    decimal? DisplayDiscountPercent = null);
