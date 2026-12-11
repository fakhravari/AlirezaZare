using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Application.Store.Models;

public sealed record CatalogFeatureMutationResult(CatalogFeatureMutationStatus Status, long Id, string Name, byte Kind);
