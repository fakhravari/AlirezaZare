using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Application.Store.Models;

public sealed record CatalogFeatureValueMutationResult(CatalogFeatureValueMutationStatus Status, long Id, string Name);
