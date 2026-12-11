namespace Shop.Data.Application.Store.Models;

public sealed record ProductFeatureData(
    bool Exists,
    bool ValidHierarchy,
    IReadOnlyList<long> FeatureIds,
    IReadOnlyList<ProductFeatureSelectionData> Selections);
