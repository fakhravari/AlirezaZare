namespace Shop.Data.Application.Store.Models;

public sealed record CatalogFeatureKindData(byte Id, string Name, bool IsPriceVariant, int MaxFeatureNameLength, int MaxValueNameLength);
