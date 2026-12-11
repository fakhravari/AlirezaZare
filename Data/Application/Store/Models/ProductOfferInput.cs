using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record ProductOfferInput(
    decimal PriceAmount,
    decimal DiscountPercent,
    int MaxPurchaseQuantity,
    bool IsEnabled);
