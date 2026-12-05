using System.Text.Json.Nodes;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Application.Store;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;

namespace Shop.Data.Infrastructure.Persistence.Repositories;

public sealed class StoreRuntimeDatasetRepository(ShopDbContext dbContext, IMediaCdnBaseUrlProvider mediaCdn)
    : IStoreRuntimeDatasetRepository
{
    public async Task<string?> ReadCatalogJsonAsync(CancellationToken cancellationToken)
    {
        var groups = await dbContext.StoreSpecificationGroups.AsNoTracking().OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var specCategories = await dbContext.StoreSpecificationCategories.AsNoTracking().OrderBy(x => x.SortOrder)
            .ThenBy(x => x.Id).ToListAsync(cancellationToken);
        var features = await dbContext.StoreSpecificationFeatures.AsNoTracking().OrderBy(x => x.SortOrder)
            .ThenBy(x => x.Id).ToListAsync(cancellationToken);
        var attributes = await dbContext.StoreAttributeDefinitions.AsNoTracking().OrderBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var brands = await dbContext.StoreBrands.AsNoTracking().OrderBy(x => x.SortOrder).ThenBy(x => x.Id).ToListAsync(cancellationToken);
        var countries = await dbContext.GeoCountries.AsNoTracking().OrderBy(x => x.Id).ToListAsync(cancellationToken);
        var categories = await dbContext.StoreCategories.AsNoTracking().OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var categoryFilterSettings = await dbContext.StoreCategoryFeatureFilterSettings.AsNoTracking().ToListAsync(cancellationToken);
        var assets = await dbContext.StoreProductAssets.AsNoTracking().OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var badges = await dbContext.StoreProductBadges.AsNoTracking().ToDictionaryAsync(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductBadge x) { return x.Id; }, cancellationToken);
        var products = await dbContext.Products.AsNoTracking().Where(x => x.IsStoreEnabled).OrderBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var productIds = products.Select(delegate (global::Shop.Data.Domain.Warehouse.Entities.WarehouseProduct x) { return x.Id; }).ToArray();
        var regularPrices = await dbContext.StorePriceVersions
            .AsNoTracking()
            .Join(
                dbContext.SalesPlanReferences.AsNoTracking(),
                version => version.IdSalesPlan,
                plan => (long?)plan.Id,
                (version, plan) => new { version, plan })
            .Where(pricePlan =>
                productIds.Contains(pricePlan.version.IdProduct) && pricePlan.version.IsActive && pricePlan.plan.IsRegular &&
                pricePlan.plan.IdStockOwnerType == 1 && pricePlan.version.IdVariant == null &&
                pricePlan.version.IdAccessory == null)
            .OrderBy(pricePlan => pricePlan.plan.Id)
            .ThenByDescending(pricePlan => pricePlan.version.Id)
            .Select(pricePlan => pricePlan.version)
            .ToListAsync(cancellationToken);
        var regularPriceByProduct = regularPrices.GroupBy(delegate (global::Shop.Data.Domain.Store.Entities.StorePriceVersion x) { return x.IdProduct; }).ToDictionary(delegate (global::System.Linq.IGrouping<decimal, global::Shop.Data.Domain.Store.Entities.StorePriceVersion> x) { return x.Key; }, delegate (global::System.Linq.IGrouping<decimal, global::Shop.Data.Domain.Store.Entities.StorePriceVersion> x) { return x.First(); });
        var inventoryTotals = await dbContext.InventoryItems
            .AsNoTracking()
            .Join(
                dbContext.StockBalances.AsNoTracking(),
                inventory => inventory.Id,
                balance => balance.IdInventoryItem,
                (inventory, balance) => new { inventory, balance })
            .Where(inventoryBalance => productIds.Contains(inventoryBalance.inventory.IdProduct) &&
                                      inventoryBalance.inventory.Product.IsWarehouseEnabled)
            .GroupBy(inventoryBalance => inventoryBalance.inventory.IdProduct)
            .Select(productGroup => new
            {
                IdProduct = productGroup.Key,
                Quantity = productGroup.Sum(inventoryBalance => inventoryBalance.balance.Quantity)
            })
            .ToDictionaryAsync(x => x.IdProduct, x => x.Quantity, cancellationToken);
        var catalogFeatureValues = await dbContext.StoreProductCatalogFeatureValues
            .AsNoTracking()
            .Join(
                dbContext.StoreCatalogFeatures.AsNoTracking().Where(x => x.IdParent == null),
                assignment => assignment.IdFeature,
                feature => feature.Id,
                (assignment, feature) => new { assignment, feature })
            .Join(
                dbContext.StoreCatalogFeatures.AsNoTracking().Where(x => x.IdParent != null),
                assignmentFeature => assignmentFeature.assignment.IdFeatureValue,
                value => value.Id,
                (assignmentFeature, value) => new { assignmentFeature.assignment, assignmentFeature.feature, value })
            .Where(assignmentFeatureValue =>
                productIds.Contains(assignmentFeatureValue.assignment.IdProduct) &&
                assignmentFeatureValue.feature.IsActive && assignmentFeatureValue.value.IsActive)
            .Select(assignmentFeatureValue => new
            {
                assignmentFeatureValue.assignment.IdProduct,
                FeatureId = assignmentFeatureValue.feature.Id,
                FeatureName = assignmentFeatureValue.feature.Name,
                FeatureIcon = assignmentFeatureValue.feature.IconClass,
                ValueId = assignmentFeatureValue.value.Id,
                ValueName = assignmentFeatureValue.value.Name,
                assignmentFeatureValue.value.ValueKey,
                assignmentFeatureValue.value.NameEn,
                assignmentFeatureValue.value.HexCode
            })
            .ToListAsync(cancellationToken);
        var variantFeatureValues = await dbContext.StoreVariantCatalogFeatureValues
            .AsNoTracking()
            .Join(
                dbContext.ProductVariants.AsNoTracking(),
                assignment => assignment.IdProductVariant,
                variant => variant.Id,
                (assignment, variant) => new { assignment, variant })
            .Join(
                dbContext.StoreCatalogFeatures.AsNoTracking().Where(x => x.IdParent == null),
                assignmentVariant => assignmentVariant.assignment.IdFeature,
                feature => feature.Id,
                (assignmentVariant, feature) => new { assignmentVariant.assignment, assignmentVariant.variant, feature })
            .Join(
                dbContext.StoreCatalogFeatures.AsNoTracking().Where(x => x.IdParent != null),
                assignmentVariantFeature => assignmentVariantFeature.assignment.IdFeatureValue,
                value => value.Id,
                (assignmentVariantFeature, value) => new
                {
                    assignmentVariantFeature.variant,
                    assignmentVariantFeature.feature,
                    value
                })
            .Where(variantFeatureValue => productIds.Contains(variantFeatureValue.variant.IdProduct) &&
                                          variantFeatureValue.variant.IsActive &&
                                          variantFeatureValue.feature.IsActive && variantFeatureValue.value.IsActive)
            .Select(variantFeatureValue => new
            {
                variantFeatureValue.variant.IdProduct,
                FeatureId = variantFeatureValue.feature.Id,
                FeatureName = variantFeatureValue.feature.Name,
                ValueId = variantFeatureValue.value.Id,
                ValueName = variantFeatureValue.value.Name,
                variantFeatureValue.value.ValueKey,
                variantFeatureValue.value.NameEn,
                variantFeatureValue.value.HexCode
            })
            .ToListAsync(cancellationToken);
        var catalogFeatureOptions = await dbContext.StoreCatalogFeatures
            .AsNoTracking().Where(x => x.IdParent == null)
            .Join(
                dbContext.StoreCatalogFeatures.AsNoTracking().Where(x => x.IdParent != null),
                feature => (long?)feature.Id,
                value => value.IdParent,
                (feature, value) => new { feature, value })
            .Where(featureValue => featureValue.feature.IsActive && featureValue.value.IsActive)
            .Select(featureValue => new
            {
                FeatureId = featureValue.feature.Id,
                FeatureName = featureValue.feature.Name,
                ValueId = featureValue.value.Id,
                ValueName = featureValue.value.Name,
                featureValue.value.ValueKey,
                featureValue.value.NameEn,
                featureValue.value.HexCode,
                featureValue.feature.Kind
            })
            .ToListAsync(cancellationToken);
        var productAccessories = await dbContext.StoreProductAccessories
            .AsNoTracking()
            .Join(
                dbContext.StoreAccessories.AsNoTracking(),
                link => link.IdAccessory,
                accessory => accessory.Id,
                (link, accessory) => new { link, accessory })
            .Where(linkAccessory => productIds.Contains(linkAccessory.link.IdProduct) && linkAccessory.accessory.IsActive)
            .OrderBy(linkAccessory => linkAccessory.link.SortOrder)
            .ThenBy(linkAccessory => linkAccessory.link.Id)
            .Select(linkAccessory => new
            {
                linkAccessory.link.IdProduct,
                linkAccessory.link.Id,
                AccessoryId = linkAccessory.accessory.Id,
                linkAccessory.accessory.Name,
                linkAccessory.link.IsRequired,
                linkAccessory.link.DisplayDiscountPercent
            })
            .ToListAsync(cancellationToken);
        var regularAccessoryPrices = await dbContext.StorePriceVersions
            .AsNoTracking()
            .Join(
                dbContext.SalesPlanReferences.AsNoTracking(),
                version => version.IdSalesPlan,
                plan => (long?)plan.Id,
                (version, plan) => new { version, plan })
            .Where(pricePlan => productIds.Contains(pricePlan.version.IdProduct) && pricePlan.version.IsActive &&
                                pricePlan.version.IdAccessory != null && pricePlan.plan.IsRegular &&
                                pricePlan.plan.IdStockOwnerType == 1)
            .OrderBy(pricePlan => pricePlan.plan.Id)
            .ThenByDescending(pricePlan => pricePlan.version.Id)
            .Select(pricePlan => pricePlan.version)
            .ToListAsync(cancellationToken);
        var regularAccessoryPriceByTarget = regularAccessoryPrices.GroupBy(delegate (global::Shop.Data.Domain.Store.Entities.StorePriceVersion x) { return (x.IdProduct, x.IdAccessory!.Value); })
            .ToDictionary(delegate (global::System.Linq.IGrouping<(decimal IdProduct, decimal Value), global::Shop.Data.Domain.Store.Entities.StorePriceVersion> x) { return x.Key; }, delegate (global::System.Linq.IGrouping<(decimal IdProduct, decimal Value), global::Shop.Data.Domain.Store.Entities.StorePriceVersion> x) { return x.First().FinalPriceAmount; });
        var productBenefits = await dbContext.StoreProductBenefits.AsNoTracking()
            .Where(x => productIds.Contains(x.IdProduct) && x.IsActive).OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var collections = await dbContext.StoreProductCollections.AsNoTracking().OrderBy(x => x.Id)
            .ToListAsync(cancellationToken);
        bool homeTabsReady = await dbContext.Database
            .SqlQueryRaw<int>(
                "SELECT CASE WHEN OBJECT_ID(N'Store.HomeCategoryTab', N'U') IS NULL THEN 0 ELSE 1 END AS [Value]")
            .SingleAsync(cancellationToken) == 1;
        var homeCategoryTabs = homeTabsReady
            ? await dbContext.StoreHomeCategoryTabs
                .AsNoTracking()
                .Join(
                    dbContext.StoreCategories.AsNoTracking(),
                    tab => tab.IdCategory,
                    category => category.Id,
                    (tab, category) => new { tab, category })
                .Where(tabCategory => tabCategory.tab.IsActive && tabCategory.category.IsActive)
                .OrderBy(tabCategory => tabCategory.tab.SortOrder)
                .ThenBy(tabCategory => tabCategory.tab.Id)
                .Select(tabCategory => new { tabCategory.category.CategoryKey, tabCategory.category.NameFa })
                .ToListAsync(cancellationToken)
            : new[] { "ابزار برقی", "ابزار اندازه‌گیری", "لحیم‌کاری و تعمیر برد", "روشنایی و لامپ" }
                .Select(delegate (string name) { return categories.FirstOrDefault(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory category) { return category.IsActive && category.NameFa == name; }); })
                .Where(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory? category) { return category is not null; })
                .Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory? category) { return new { category!.CategoryKey, category.NameFa }; }).ToList();
        var collectionIds = collections.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductCollection x) { return x.Id; }).ToArray();
        var collectionItems = await dbContext.StoreProductCollectionItems
            .AsNoTracking()
            .Join(
                dbContext.Products.AsNoTracking(),
                item => item.IdProduct,
                product => product.Id,
                (item, product) => new { item, product })
            .Where(itemProduct => collectionIds.Contains(itemProduct.item.IdCollection) &&
                                  itemProduct.product.IsStoreEnabled)
            .OrderBy(itemProduct => itemProduct.item.SortOrder)
            .ThenBy(itemProduct => itemProduct.item.Id)
            .Select(itemProduct => new { IdProductCollection = itemProduct.item.IdCollection, itemProduct.item.IdProduct })
            .ToListAsync(cancellationToken);
        var countryCodeById = countries.ToDictionary(delegate (global::Shop.Data.Domain.Store.Entities.GeoCountry x) { return x.Id; }, delegate (global::Shop.Data.Domain.Store.Entities.GeoCountry x) { return x.CountryCode; });
        var brandKeyById = brands.ToDictionary(delegate (global::Shop.Data.Domain.Store.Entities.StoreBrand x) { return x.Id; }, delegate (global::Shop.Data.Domain.Store.Entities.StoreBrand x) { return x.BrandKey; });
        var categoryById = categories.ToDictionary(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory x) { return x.Id; });
        var groupKeyById = groups.ToDictionary(delegate (global::Shop.Data.Domain.Store.Entities.StoreSpecificationGroup x) { return x.Id; }, delegate (global::Shop.Data.Domain.Store.Entities.StoreSpecificationGroup x) { return x.GroupKey; });
        var specCategoryById = specCategories.ToDictionary(delegate (global::Shop.Data.Domain.Store.Entities.StoreSpecificationCategory x) { return x.Id; });

        var root = new JsonObject { ["schemaVersion"] = 2 };
        root["categoryFeatureFilterSettings"] = new JsonArray(categoryFilterSettings.Where(x => categoryById.ContainsKey(x.IdCategory)).Select(x => (JsonNode?)new JsonObject
        {
            ["categoryId"] = categoryById[x.IdCategory].CategoryKey, ["featureId"] = x.IdFeature, ["isVisible"] = x.IsVisible
        }).ToArray());
        root["homeCategoryTabs"] = new JsonArray(homeCategoryTabs
            .Select(tab => (JsonNode?)new JsonObject { ["id"] = tab.CategoryKey, ["name"] = tab.NameFa }).ToArray());
        root["catalogFeatureOptions"] = new JsonArray(catalogFeatureOptions.Select(x => (JsonNode?)new JsonObject
        {
            ["featureId"] = x.FeatureId, ["featureName"] = x.FeatureName, ["valueId"] = x.ValueId,
            ["valueName"] = x.ValueName, ["kind"] = x.Kind, ["valueKey"] = x.ValueKey,
            ["nameEn"] = x.NameEn, ["hexCode"] = x.HexCode
        }).ToArray());
        root["specificationGroups"] = new JsonArray(groups.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreSpecificationGroup x) { return (JsonNode?)new JsonObject { ["id"] = x.GroupKey, ["name"] = x.Name, ["order"] = x.SortOrder }; }).ToArray());
        root["specificationCategories"] = new JsonArray(specCategories.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreSpecificationCategory x)
        {
            return (JsonNode?)new JsonObject { ["id"] = x.CategoryKey, ["groupId"] = groupKeyById.GetValueOrDefault(x.IdSpecificationGroup), ["name"] = x.Name, ["order"] = x.SortOrder };
        }).ToArray());
        root["specificationFeatures"] = new JsonArray(features.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreSpecificationFeature x)
        {
            return (JsonNode?)new JsonObject
            {
                ["id"] = x.FeatureKey,
                ["categoryId"] = specCategoryById.GetValueOrDefault(x.IdSpecificationCategory)?.CategoryKey,
                ["label"] = x.Label,
                ["order"] = x.SortOrder
            };
        }).ToArray());
        root["attributeDefinitions"] = new JsonObject(attributes.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreAttributeDefinition x)
        {
            var definition = new JsonObject
            {
                ["label"] = x.Label,
                ["icon"] = x.Icon ?? "",
                ["source"] = x.SourceKey ?? "",
                ["is_filterable"] = x.IsFilterable,
                ["is_highlight"] = x.IsHighlight
            };
            AddOptional(definition, "filterKey", x.FilterKey);

            return KeyValuePair.Create<string, JsonNode?>(x.AttributeKey, definition);
        }));
        root["brands"] = new JsonArray(brands.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreBrand x)
        {
            return (JsonNode?)new JsonObject
            {
                ["id"] = x.BrandKey,
                ["name"] = x.NameEn,
                ["fa"] = x.NameFa,
                ["logo"] = x.LogoPath,
                ["sortOrder"] = x.SortOrder,
                ["sortId"] = x.Id,
                ["showInStore"] = x.ShowInStore,
                ["countryCode"] = x.IdCountry.HasValue ? countryCodeById.GetValueOrDefault(x.IdCountry.Value) : null
            };
        }).ToArray());
        var activeCategories = categories.Where(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory x) { return x.IsActive; }).ToArray();
        var categoryKeyById = categories.ToDictionary(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory x) { return x.Id; }, delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory x) { return x.CategoryKey; });
        root["categories"] = new JsonArray(activeCategories.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory x)
        {
            return (JsonNode?)new JsonObject
            {
                ["id"] = x.CategoryKey,
                ["parentId"] = x.IdParentCategory.HasValue
                ? categoryKeyById.GetValueOrDefault(x.IdParentCategory.Value)
                : null,
                ["en"] = x.NameEn,
                ["fa"] = x.NameFa,
                ["slug"] = x.CategoryKey,
                ["path"] = ParseJsonValue(x.PathJson)
            };
        }).ToArray());
        root["countries"] = new JsonArray(countries.Select(delegate (global::Shop.Data.Domain.Store.Entities.GeoCountry x)
        {
            return (JsonNode?)new JsonObject { ["id"] = x.CountryCode, ["name"] = x.NameFa, ["fa"] = x.NameFa, ["en"] = x.NameEn, ["flag"] = x.FlagPath };
        }).ToArray());
        root["details"] = new JsonArray(activeCategories.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreCategory x)
        {
            var o = new JsonObject { ["id"] = x.CategoryKey };
            AddOptional(o, "intro", x.ProductIntro);
            if (x.ProductHighlightsJson is not null) o["highlights"] = ParseJsonValue(x.ProductHighlightsJson);
            return (JsonNode?)o;
        }).ToArray());
        root["media"] = new JsonArray(products.Select(delegate (global::Shop.Data.Domain.Warehouse.Entities.WarehouseProduct product)
        {
            var images = assets.Where(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductAsset x) { return x.IdProduct == product.Id && x.IdMediaType == ProductMediaTypes.Image; })
                .ToArray();
            var main = images.FirstOrDefault(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductAsset x) { return x.IsDefault; });
            return (JsonNode?)new JsonObject
            {
                ["id"] = "product-" + product.ProductKey,
                ["main"] = main?.Path,
                ["card"] = main?.CardPath,
                ["thumbnail"] = main?.ThumbnailPath,
                ["images"] = new JsonArray(images.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductAsset i) { return (JsonNode?)new JsonObject { ["src"] = i.Path, ["thumbnail"] = i.ThumbnailPath }; }).ToArray()),
                ["videos"] = new JsonArray(assets
                    .Where(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductAsset v) { return v.IdProduct == product.Id && v.IdMediaType == ProductMediaTypes.Video; })
                    .Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductAsset v) { return (JsonNode?)JsonValue.Create(v.Path); }).ToArray())
            };
        }).ToArray());
        root["products"] = new JsonArray(products.Select(delegate (global::Shop.Data.Domain.Warehouse.Entities.WarehouseProduct product)
        {
            brandKeyById.TryGetValue(product.IdBrand ?? 0, out var brandKey);
            categoryKeyById.TryGetValue(product.IdCategory ?? 0, out var categoryKey);
            decimal stock = inventoryTotals.GetValueOrDefault(product.Id);
            int stockQty = stock >= int.MaxValue ? int.MaxValue : Math.Max(0, (int)Math.Floor(stock));
            var badge = product.IdBadge is decimal badgeId ? badges.GetValueOrDefault(badgeId) : null;
            var regularPrice = regularPriceByProduct.GetValueOrDefault(product.Id);
            var o = new JsonObject
            {
                ["id"] = checked((int)product.Id),
                ["name"] = product.NameFa,
                ["englishName"] = product.NameEn ?? product.NameFa,
                ["code"] = product.ProductKey,
                ["slug"] = product.Slug,
                ["brandId"] = brandKey,
                ["categoryId"] = categoryKey,
                ["detailId"] = categoryKey,
                ["mediaId"] = "product-" + product.ProductKey,
                ["priceBeforeDiscountAmount"] = regularPrice?.PriceBeforeDiscountAmount ?? 0m,
                ["price"] = regularPrice is null ? 0m : regularPrice.FinalPriceAmount / 1_000_000m,
                ["finalPriceAmount"] = regularPrice?.FinalPriceAmount ?? 0m,
                ["stockQuantity"] = stockQty,
                ["maxCartQuantity"] = 0,
                ["discountPercent"] = regularPrice?.DiscountPercent ?? 0m,
                ["badge"] = badge?.Title,
                ["badgeColor"] = badge?.BackgroundColor,
                ["badgeTextColor"] = badge?.TextColor,
                ["badgeBorderColor"] = badge?.BorderColor
            };
            o["specificationValues"] = new JsonArray();
            o["catalogFeatures"] = new JsonArray(catalogFeatureValues.Where(x => x.IdProduct == product.Id)
                .Select(x => (JsonNode?)new JsonObject
                {
                    ["featureId"] = x.FeatureId,
                    ["featureName"] = x.FeatureName,
                    ["featureIcon"] = x.FeatureIcon,
                    ["valueId"] = x.ValueId,
                    ["valueName"] = x.ValueName,
                    ["kind"] = 2,
                    ["valueKey"] = x.ValueKey,
                    ["nameEn"] = x.NameEn,
                    ["hexCode"] = x.HexCode
                }).Concat(
                    variantFeatureValues.Where(x => x.IdProduct == product.Id).Select(x => (JsonNode?)new JsonObject
                    {
                        ["featureId"] = x.FeatureId,
                        ["featureName"] = x.FeatureName,
                        ["valueId"] = x.ValueId,
                        ["valueName"] = x.ValueName,
                        ["kind"] = 1,
                        ["valueKey"] = x.ValueKey,
                        ["nameEn"] = x.NameEn,
                        ["hexCode"] = x.HexCode
                    })).ToArray());
            o["includedBenefits"] = new JsonArray(productBenefits.Where(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductBenefit x) { return x.IdProduct == product.Id; }).Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductBenefit x)
            {
                return (JsonNode?)new JsonObject { ["id"] = x.Id, ["title"] = x.Title, ["detail"] = x.Detail, ["icon"] = x.Icon };
            }).ToArray());
            o["accessories"] = new JsonArray(productAccessories.Where(x => x.IdProduct == product.Id).Select(x =>
                (JsonNode?)new JsonObject
                {
                    ["id"] = x.AccessoryId.ToString(System.Globalization.CultureInfo.InvariantCulture),
                    ["productAccessoryId"] = x.Id,
                    ["name"] = x.Name,
                    ["required"] = x.IsRequired,
                    ["displayDiscountPercent"] = x.DisplayDiscountPercent,
                    ["price"] = regularAccessoryPriceByTarget.GetValueOrDefault((x.IdProduct, x.AccessoryId)) /
                                1_000_000m
                }).ToArray());
            o["documents"] = new JsonArray(assets
                .Where(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductAsset x) { return x.IdProduct == product.Id && x.IdMediaType == ProductMediaTypes.Document; })
                .Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductAsset x) { return (JsonNode?)new JsonObject { ["title"] = x.Title, ["path"] = x.Path }; }).ToArray());
            o["variants"] = new JsonObject();
            return (JsonNode?)o;
        }).ToArray());
        root["collections"] = new JsonArray(collections.Select(delegate (global::Shop.Data.Domain.Store.Entities.StoreProductCollection collection)
        {
            return (JsonNode?)new JsonObject
            {
                ["id"] = collection.CollectionKey,
                ["items"] = new JsonArray(collectionItems.Where(x => x.IdProductCollection == collection.Id)
                .Select(x => (JsonNode?)JsonValue.Create(checked((int)x.IdProduct))).ToArray())
            };
        }).ToArray());

        var activeBrandKeys = await dbContext.StoreBrands.AsNoTracking().Where(x => x.IsActive).Select(x => x.BrandKey)
            .ToHashSetAsync(cancellationToken);
        var activeAttributeKeys = await dbContext.StoreAttributeDefinitions.AsNoTracking().Where(x => x.IsActive)
            .Select(x => x.AttributeKey).ToHashSetAsync(cancellationToken);
        FilterArray(root, "brands", delegate (global::System.Text.Json.Nodes.JsonNode? item) { return activeBrandKeys.Contains(item?["id"]?.GetValue<string>() ?? ""); });
        if (root["attributeDefinitions"] is JsonObject attributeDefinitions)
            foreach (string key in attributeDefinitions.Select(delegate (global::System.Collections.Generic.KeyValuePair<string, global::System.Text.Json.Nodes.JsonNode?> pair) { return pair.Key; })
                         .Where(delegate (string key) { return !activeAttributeKeys.Contains(key); }).ToArray())
                attributeDefinitions.Remove(key);
        FilterArray(root, "products",
            delegate (global::System.Text.Json.Nodes.JsonNode? item)
            {
                return activeBrandKeys.Contains(item?["brandId"]?.GetValue<string>() ?? "") &&
                    (item?["categoryId"] is null || root["categories"]?.AsArray().Any(delegate (global::System.Text.Json.Nodes.JsonNode? category)
                    {
                        return string.Equals(category?["id"]?.GetValue<string>(), item["categoryId"]?.GetValue<string>(), StringComparison.Ordinal);
                    }) == true);
            });
        var visibleProductIds = (root["products"]?.AsArray() ?? []).Select(delegate (global::System.Text.Json.Nodes.JsonNode? item) { return item?["id"]?.ToJsonString(); })
            .ToHashSet(StringComparer.Ordinal);
        if (root["collections"] is JsonArray collectionArray)
            foreach (var collection in collectionArray)
                if (collection?["items"] is JsonArray items)
                    for (int index = items.Count - 1; index >= 0; index--)
                        if (!visibleProductIds.Contains(items[index]?.ToJsonString()))
                            items.RemoveAt(index);

        return ContentCdn.RewriteJson(root.ToJsonString(), await mediaCdn.GetBaseUrlAsync(cancellationToken));
    }

    private static void AddOptional(JsonObject target, string name, string? value)
    {
        if (value is not null) target[name] = value;
    }

    private static JsonNode? ParseJsonValue(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;

        try
        {
            return JsonNode.Parse(value);
        }
        catch (System.Text.Json.JsonException)
        {
            return null;
        }
    }

    private static JsonNode ParseJsonArray(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return new JsonArray();

        try
        {
            return JsonNode.Parse(value) ?? new JsonArray();
        }
        catch (System.Text.Json.JsonException)
        {
            return new JsonArray();
        }
    }

    private static void FilterArray(JsonObject root, string name, Func<JsonNode?, bool> keep)
    {
        if (root[name] is not JsonArray items) return;

        for (int index = items.Count - 1; index >= 0; index--)
            if (!keep(items[index]))
                items.RemoveAt(index);
    }

    public async Task<string?> ReadBrandEditorialJsonAsync(CancellationToken cancellationToken)
    {
        var rows = await dbContext.StoreBrands
            .AsNoTracking()
            .Join(
                dbContext.StoreBrandEditorials.AsNoTracking(),
                brand => brand.Id,
                editorial => editorial.IdBrand,
                (brand, editorial) => new { brand, editorial })
            .Where(brandEditorial => brandEditorial.brand.IsActive)
            .OrderBy(brandEditorial => brandEditorial.brand.Id)
            .Select(brandEditorial => new
            {
                brandEditorial.brand.BrandKey,
                brandEditorial.editorial.Established,
                brandEditorial.editorial.OfficialUrl,
                brandEditorial.editorial.Specialization,
                brandEditorial.editorial.FeaturedProducts,
                brandEditorial.editorial.Audience,
                brandEditorial.editorial.ShoppingAdvice,
                brandEditorial.editorial.CompanyIntroductionsJson,
                brandEditorial.editorial.ProductFamiliesJson,
                brandEditorial.editorial.StrengthsJson
            })
            .ToListAsync(cancellationToken);
        var items = new JsonArray();
        foreach (var row in rows)
        {
            var item = new JsonObject { ["slug"] = row.BrandKey };
            AddOptional(item, "established", row.Established);
            AddOptional(item, "officialUrl", row.OfficialUrl);
            AddOptional(item, "specialization", row.Specialization);
            AddOptional(item, "featuredProducts", row.FeaturedProducts);
            AddOptional(item, "audience", row.Audience);
            AddOptional(item, "shoppingAdvice", row.ShoppingAdvice);
            item["companyIntroductions"] = ParseJsonArray(row.CompanyIntroductionsJson);
            item["productFamilies"] = ParseJsonArray(row.ProductFamiliesJson);
            item["strengths"] = ParseJsonArray(row.StrengthsJson);
            items.Add(item);
        }

        return ContentCdn.RewriteJson(items.ToJsonString(), await mediaCdn.GetBaseUrlAsync(cancellationToken));
    }

    public async Task<IReadOnlyList<StoreFaqRow>> ReadFaqAsync(CancellationToken cancellationToken)
    {
        return await dbContext.StoreFaqItems
            .AsNoTracking()
            .Join(
                dbContext.StoreContentPages.AsNoTracking(),
                faq => faq.IdContentPage,
                page => page.Id,
                (faq, page) => new { faq, page })
            .Where(faqPage => faqPage.page.PageKey == "faq" && faqPage.page.IsPublished && faqPage.faq.IsPublished)
            .OrderBy(faqPage => faqPage.faq.SortOrder)
            .ThenBy(faqPage => faqPage.faq.Id)
            .Select(faqPage => new StoreFaqRow(
                faqPage.faq.Question,
                faqPage.faq.Answer,
                faqPage.faq.LinkText,
                faqPage.faq.LinkUrl,
                faqPage.faq.SortOrder))
            .ToListAsync(cancellationToken);
    }

    public async Task<string?> ReadAccountJsonAsync(CancellationToken cancellationToken)
    {
        var coupons = await dbContext.AccountCoupons.AsNoTracking().Where(x => x.IdProfile == null).OrderBy(x => x.Id)
            .Select(x => new
            {
                id = x.CouponKey, x.Code, x.DiscountPercent, x.UsageLimit, enabled = x.Enabled, x.ExpiresOn,
                orderIds = Array.Empty<string>()
            })
            .ToListAsync(cancellationToken);

        return System.Text.Json.JsonSerializer.Serialize(
            new { schemaVersion = 1, currency = "IRT", orders = Array.Empty<object>(), coupons },
            new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));
    }

    public async Task<string?> ReadMagazineJsonAsync(CancellationToken cancellationToken)
    {
        var articles = await dbContext.MagazineArticles
            .AsNoTracking()
            .Join(
                dbContext.MagazineArticleCategories.AsNoTracking(),
                article => article.IdCategory,
                category => category.Id,
                (article, category) => new { article, category })
            .Join(
                dbContext.MagazineArticleBranches.AsNoTracking(),
                articleCategory => articleCategory.article.IdBranch,
                branch => branch.Id,
                (articleCategory, branch) => new { articleCategory.article, articleCategory.category, branch })
            .Join(
                dbContext.MagazineArticleTopics.AsNoTracking(),
                articleCategoryBranch => articleCategoryBranch.article.IdTopic,
                topic => topic.Id,
                (articleCategoryBranch, topic) => new
                {
                    articleCategoryBranch.article,
                    articleCategoryBranch.category,
                    articleCategoryBranch.branch,
                    topic
                })
            .Join(
                dbContext.MagazineArticleAreas.AsNoTracking(),
                articleCategoryBranchTopic => articleCategoryBranchTopic.article.IdArea,
                area => area.Id,
                (articleCategoryBranchTopic, area) => new
                {
                    articleCategoryBranchTopic.article,
                    articleCategoryBranchTopic.category,
                    articleCategoryBranchTopic.branch,
                    articleCategoryBranchTopic.topic,
                    area
                })
            .Where(articleDetails => articleDetails.article.IsPublished)
            .OrderBy(articleDetails => articleDetails.article.Id)
            .Select(articleDetails => new
            {
                articleDetails.article.Id,
                articleDetails.article.ArticleKey,
                Category = articleDetails.category.CategoryKey,
                Branch = articleDetails.branch.BranchKey,
                Topic = articleDetails.topic.TopicKey,
                Area = articleDetails.area.AreaKey,
                articleDetails.article.ReadTimeMinutes,
                articleDetails.article.Kicker,
                articleDetails.article.Title,
                articleDetails.article.Summary,
                articleDetails.article.Author,
                articleDetails.article.ReadTimeText,
                articleDetails.article.HeroImagePath,
                articleDetails.article.ContentImagePath,
                articleDetails.article.Lead,
                articleDetails.article.Conclusion
            })
            .ToListAsync(cancellationToken);
        var articleIds = articles.Select(x => x.Id).ToArray();
        var sections = await dbContext.MagazineArticleSections.AsNoTracking()
            .Where(x => articleIds.Contains(x.IdMagazineArticle)).OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var sources = await dbContext.MagazineArticleSources.AsNoTracking()
            .Where(x => articleIds.Contains(x.IdMagazineArticle)).OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var tags = await dbContext.MagazineArticleTags.AsNoTracking()
            .Where(x => articleIds.Contains(x.IdMagazineArticle)).OrderBy(x => x.SortOrder).ThenBy(x => x.Id)
            .ToListAsync(cancellationToken);
        var related = await dbContext.MagazineArticleRelated
            .AsNoTracking()
            .Join(
                dbContext.MagazineArticles.AsNoTracking(),
                link => link.IdRelatedArticle,
                relatedArticle => relatedArticle.Id,
                (link, relatedArticle) => new { link, relatedArticle })
            .Join(
                dbContext.MagazineArticleCategories.AsNoTracking(),
                linkArticle => linkArticle.relatedArticle.IdCategory,
                relatedCategory => relatedCategory.Id,
                (linkArticle, relatedCategory) => new { linkArticle.link, linkArticle.relatedArticle, relatedCategory })
            .Where(relatedArticle => articleIds.Contains(relatedArticle.link.IdMagazineArticle))
            .OrderBy(relatedArticle => relatedArticle.link.SortOrder)
            .ThenBy(relatedArticle => relatedArticle.link.Id)
            .Select(relatedArticle => new
                {
                    relatedArticle.link.IdMagazineArticle,
                    Slug = relatedArticle.relatedArticle.ArticleKey,
                    Category = relatedArticle.relatedCategory.CategoryKey,
                    relatedArticle.relatedArticle.Title,
                    Image = relatedArticle.relatedArticle.HeroImagePath
                })
            .ToListAsync(cancellationToken);
        var metrics = await dbContext.MagazineArticleMetrics.AsNoTracking()
            .Where(x => articleIds.Contains(x.IdMagazineArticle))
            .ToDictionaryAsync(delegate (global::Shop.Data.Domain.Store.Entities.MagazineArticleMetric x) { return x.IdMagazineArticle; }, cancellationToken);
        var payload = articles.Select(article => new
        {
            article.Branch,
            article.Topic,
            article.Area,
            readMinutes = article.ReadTimeMinutes ?? 0,
            article = new
            {
                slug = article.ArticleKey,
                category = article.Category,
                article.Kicker,
                article.Title,
                article.Summary,
                author = article.Author ?? "",
                publishedAt = "",
                readTime = article.ReadTimeText ?? "",
                heroImage = article.HeroImagePath,
                contentImage = article.ContentImagePath,
                article.Lead,
                sections = sections.Where(delegate (global::Shop.Data.Domain.Store.Entities.MagazineArticleSection x) { return x.IdMagazineArticle == article.Id; })
                    .Select(delegate (global::Shop.Data.Domain.Store.Entities.MagazineArticleSection x) { return new { id = x.Id.ToString(), title = x.Heading, content = x.Body }; }).ToArray(),
                article.Conclusion,
                sources = sources.Where(delegate (global::Shop.Data.Domain.Store.Entities.MagazineArticleSource x) { return x.IdMagazineArticle == article.Id; }).Select(delegate (global::Shop.Data.Domain.Store.Entities.MagazineArticleSource x) { return new { x.Title, x.Url }; })
                    .ToArray(),
                tags = tags.Where(delegate (global::Shop.Data.Domain.Store.Entities.MagazineArticleTag x) { return x.IdMagazineArticle == article.Id; }).Select(delegate (global::Shop.Data.Domain.Store.Entities.MagazineArticleTag x) { return new { x.Label, x.Filter }; })
                    .ToArray(),
                relatedArticles = related.Where(x => x.IdMagazineArticle == article.Id)
                    .Select(x => new { slug = x.Slug, category = x.Category, x.Title, image = x.Image }).ToArray(),
                metrics = metrics.TryGetValue(article.Id, out var metric)
                    ? new
                    {
                        views = metric.Views, likes = metric.Likes, averageRating = metric.AverageRating,
                        comments = metric.Comments
                    }
                    : new { views = 0, likes = 0, averageRating = 0m, comments = 0 }
            }
        }).ToArray();
        string json = System.Text.Json.JsonSerializer.Serialize(new { articles = payload },
            new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web)
            {
                DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.WhenWritingNull
            });

        return ContentCdn.RewriteJson(json, await mediaCdn.GetBaseUrlAsync(cancellationToken));
    }

    public async Task<string> ReadGeographyJsonAsync(CancellationToken cancellationToken)
    {
        var countries = await dbContext.GeoCountries
            .AsNoTracking()
            .Where(country => dbContext.GeoProvinces.Any(province => province.IdCountry == country.Id))
            .OrderBy(country => country.Id)
            .Select(country => new
            {
                id = country.Id,
                name = country.NameFa,
                nameEn = country.NameEn,
                countryCode = country.CountryCode
            })
            .ToListAsync(cancellationToken);
        var provinces = await dbContext.GeoProvinces.AsNoTracking().OrderBy(x => x.NameFa)
            .Select(x => new
            {
                id = x.Id, countryId = x.IdCountry, name = x.NameFa, nameEn = x.NameEn, latitude = x.Latitude,
                longitude = x.Longitude
            }).ToListAsync(cancellationToken);
        var cities = await dbContext.GeoCities.AsNoTracking().OrderBy(x => x.IdProvince).ThenBy(x => x.NameFa)
            .Select(x => new
            {
                id = x.Id, countryId = x.IdCountry, provinceId = x.IdProvince, sourceCountryName = x.SourceCountryName,
                name = x.NameFa, nameEn = x.NameEn, latitude = x.Latitude, longitude = x.Longitude,
                isProvinceCenter = x.IsProvinceCenter
            }).ToListAsync(cancellationToken);
        string json = System.Text.Json.JsonSerializer.Serialize(new { countries, provinces, cities },
            new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web));

        return ContentCdn.RewriteJson(json, await mediaCdn.GetBaseUrlAsync(cancellationToken))!;
    }
}
