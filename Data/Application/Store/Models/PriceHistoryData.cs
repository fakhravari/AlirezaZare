namespace Shop.Data.Application.Store.Models;

public sealed record PriceHistoryData(
    decimal Id,
    long? VariantId,
    decimal? AccessoryId,
    decimal PriceAmount,
    decimal DiscountPercent,
    decimal FinalPriceAmount,
    bool IsActive,
    DateTime CreatedAtUtc);
