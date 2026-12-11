using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record ProductEditorInput(
    string? Key,
    string? Name,
    string? EnglishName,
    long BrandId,
    long CategoryId,
    long UnitId,
    decimal PriceAmount,
    decimal DiscountPercent,
    ProductUnitConversionInput[]? UnitConversions = null);
