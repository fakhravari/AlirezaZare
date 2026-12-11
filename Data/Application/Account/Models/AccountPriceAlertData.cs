namespace Shop.Data.Application.Account.Models;

public sealed record AccountPriceAlertData(long ProductId, string Scope, string VariantSignature, string? VariantsJson, decimal PriceAtRegistration, string? StockAtRegistration, DateTime CreatedAtUtc);
