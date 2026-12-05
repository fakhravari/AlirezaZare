namespace Shop.Data.Application.Store.Contracts;

public interface IStoreCatalogFeaturesAdminData
{
    Task<IReadOnlyList<CatalogFeatureData>> ReadFeaturesAsync(CancellationToken cancellationToken);
    Task<CategoryFeatureData?> ReadCategoryFeaturesAsync(string key, CancellationToken cancellationToken);
    Task<ProductFeatureData> ReadProductFeaturesAsync(long productId, CancellationToken cancellationToken);
    Task<CatalogFeatureMutationResult> CreateFeatureAsync(string name, byte kind, string? iconClass,
        CancellationToken cancellationToken);
    Task<bool> UpdateFeatureIconAsync(long featureId, string iconClass, CancellationToken cancellationToken);
    Task<CatalogFeatureValueMutationResult> CreateValueAsync(long featureId, string name, string? valueKey,
        string? nameEn, string? hexCode,
        CancellationToken cancellationToken);
    Task<CatalogFeatureDeleteStatus> DeleteFeatureAsync(long featureId, CancellationToken cancellationToken);
    Task<CatalogFeatureDeleteStatus> DeleteValueAsync(long featureId, long valueId, CancellationToken cancellationToken);
    Task<CatalogFeatureRenameStatus> RenameFeatureAsync(long featureId, string name,
        CancellationToken cancellationToken);
    Task<CatalogFeatureRenameStatus> RenameValueAsync(long featureId, long valueId, string name,
        string? valueKey, string? nameEn, string? hexCode,
        CancellationToken cancellationToken);
    Task<SaveCategoryFeaturesStatus> SaveCategoryFeaturesAsync(string key, IReadOnlyList<long> featureIds,
        CancellationToken cancellationToken);
    Task<SaveCategoryFeaturesStatus> SaveCategoryFilterSettingsAsync(string key, IReadOnlyList<CategoryFeatureFilterSettingData> settings, CancellationToken cancellationToken);
    Task<SaveProductFeaturesStatus> SaveProductFeaturesAsync(long productId,
        IReadOnlyList<ProductFeatureSelectionData> selections, CancellationToken cancellationToken);
}

public sealed record CatalogFeatureData(long Id, string Name, byte Kind, bool IsActive, string? IconClass,
    string TreePathIds, string TreePathNames,
    IReadOnlyList<CatalogFeatureValueData> Values, bool CanDelete);

public sealed record CatalogFeatureValueData(long Id, string Name, bool IsActive,
    string TreePathIds, string TreePathNames, string? ValueKey = null, string? NameEn = null, string? HexCode = null,
    bool CanDelete = false);
public sealed record CategoryFeatureData(bool ValidHierarchy, IReadOnlyList<long> Direct,
    IReadOnlyList<long> Inherited, IReadOnlyList<CategoryFeatureFilterSettingData> FilterSettings,
    IReadOnlyList<CategoryFeatureFilterSettingData> InheritedFilterSettings);
public sealed record CategoryFeatureFilterSettingData(long FeatureId, bool IsVisible);
public sealed record ProductFeatureData(bool Exists, bool ValidHierarchy, IReadOnlyList<long> FeatureIds,
    IReadOnlyList<ProductFeatureSelectionData> Selections);
public sealed record ProductFeatureSelectionData(long FeatureId, long ValueId);
public enum CatalogFeatureMutationStatus { Created, Duplicate }
public sealed record CatalogFeatureMutationResult(CatalogFeatureMutationStatus Status, long Id, string Name, byte Kind);
public enum CatalogFeatureValueMutationStatus { Created, NotFound, TooLong, InvalidMetadata, Duplicate }
public sealed record CatalogFeatureValueMutationResult(CatalogFeatureValueMutationStatus Status, long Id, string Name);
public enum CatalogFeatureRenameStatus { Saved, NotFound, InvalidName, InvalidMetadata, Duplicate }
public enum CatalogFeatureDeleteStatus { Deleted, NotFound, InUse }
public enum SaveCategoryFeaturesStatus { Saved, NotFound, InvalidHierarchy, InvalidFeatures, InUse }
public enum SaveProductFeaturesStatus { Saved, NotFound, InvalidHierarchy, InvalidSelections }
