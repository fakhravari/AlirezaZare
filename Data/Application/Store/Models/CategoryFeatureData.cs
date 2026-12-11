namespace Shop.Data.Application.Store.Models;

public sealed record CategoryFeatureData(
    bool ValidHierarchy,
    IReadOnlyList<long> Direct,
    IReadOnlyList<long> Inherited,
    IReadOnlyList<CategoryFeatureFilterSettingData> FilterSettings,
    IReadOnlyList<CategoryFeatureFilterSettingData> InheritedFilterSettings);
