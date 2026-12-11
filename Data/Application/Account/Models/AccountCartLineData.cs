namespace Shop.Data.Application.Account.Models;

public sealed record AccountCartLineData(decimal ProductId, string SalesPlanKey, long? VariantId, int Quantity, IReadOnlyList<decimal> AccessoryIds);
