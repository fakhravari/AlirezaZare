using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreCatalogFeaturesAdminData
{
    Task<IReadOnlyList<CatalogFeatureKindData>> ReadKindsAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<CatalogFeatureData>> ReadFeaturesAsync(CancellationToken cancellationToken);
    Task<CategoryFeatureData?> ReadCategoryFeaturesAsync(string key, CancellationToken cancellationToken);
    Task<ProductFeatureData> ReadProductFeaturesAsync(long productId, CancellationToken cancellationToken);

    Task<CatalogFeatureMutationResult> CreateFeatureAsync(string name, byte kind, string? iconClass,
        CancellationToken cancellationToken);

    Task<bool> UpdateFeatureIconAsync(long featureId, string iconClass, byte? filterColumns, CancellationToken cancellationToken);

    Task<CatalogFeatureValueMutationResult> CreateValueAsync(long featureId, string name, string? valueKey,
        string? nameEn, string? hexCode,
        CancellationToken cancellationToken);

    Task<CatalogFeatureDeleteStatus> DeleteFeatureAsync(long featureId, CancellationToken cancellationToken);

    Task<CatalogFeatureDeleteStatus>
        DeleteValueAsync(long featureId, long valueId, CancellationToken cancellationToken);

    Task<CatalogFeatureRenameStatus> RenameFeatureAsync(long featureId, string name,
        CancellationToken cancellationToken);

    Task<CatalogFeatureRenameStatus> RenameValueAsync(long featureId, long valueId, string name,
        string? valueKey, string? nameEn, string? hexCode,
        CancellationToken cancellationToken);

    Task<SaveCategoryFeaturesStatus> SaveCategoryFeaturesAsync(string key, IReadOnlyList<long> featureIds,
        CancellationToken cancellationToken);

    Task<SaveCategoryFeaturesStatus> SaveCategoryFilterSettingsAsync(string key,
        IReadOnlyList<CategoryFeatureFilterSettingData> settings, CancellationToken cancellationToken);

    Task<SaveProductFeaturesStatus> SaveProductFeaturesAsync(long productId,
        IReadOnlyList<ProductFeatureSelectionData> selections, CancellationToken cancellationToken);
}
