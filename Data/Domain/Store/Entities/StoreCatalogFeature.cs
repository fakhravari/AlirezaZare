using Shop.Data.Domain.Warehouse.Entities;

using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Store.Entities;

public sealed class StoreCatalogFeature
{
    public StoreCatalogFeatureKind KindReference { get; set; } = null!;
    [JsonIgnore]
    public StoreCatalogFeature? Parent { get; set; }

    public long Id { get; set; }
    public long? IdParent { get; set; }
    public string Name { get; set; } = "";
    public string TreePathIds { get; set; } = string.Empty;
    public string TreePathNames { get; set; } = string.Empty;
    public string? ValueKey { get; set; }
    public string? NameEn { get; set; }
    public string? HexCode { get; set; }
    public string? IconClass { get; set; }
    public byte FilterColumns { get; set; } = 2;
    public byte Kind { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class StoreCatalogFeatureKind
{
    public byte Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public bool IsPriceVariant { get; set; }
    public int MaxFeatureNameLength { get; set; }
    public int MaxValueNameLength { get; set; }
}

public sealed class StoreCategoryCatalogFeature
{
    [JsonIgnore]
    public StoreCategory Category { get; set; } = null!;

    [JsonIgnore]
    public StoreCatalogFeature Feature { get; set; } = null!;

    public long IdCategory { get; set; }
    public long IdFeature { get; set; }
}

public sealed class StoreCategoryFeatureFilterSetting
{
    [JsonIgnore]
    public StoreCategory Category { get; set; } = null!;

    [JsonIgnore]
    public StoreCatalogFeature Feature { get; set; } = null!;

    public long IdCategory { get; set; }
    public long IdFeature { get; set; }
    public bool IsVisible { get; set; }
}

public sealed class StoreProductCatalogFeatureValue
{
    [JsonIgnore]
    public StoreCatalogFeature Feature { get; set; } = null!;

    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public StoreCatalogFeature FeatureValue { get; set; } = null!;

    public decimal IdProduct { get; set; }
    public long IdFeature { get; set; }
    public long IdFeatureValue { get; set; }
    public byte Kind { get; set; }
}

public sealed class StoreVariantCatalogFeatureValue
{
    [JsonIgnore]
    public StoreCatalogFeature Feature { get; set; } = null!;

    [JsonIgnore]
    public StoreCatalogFeature FeatureValue { get; set; } = null!;

    [JsonIgnore]
    public ProductVariant ProductVariant { get; set; } = null!;

    public decimal Id { get; set; }
    public long IdProductVariant { get; set; }
    public long IdFeature { get; set; }
    public long IdFeatureValue { get; set; }
    public byte Kind { get; set; }
}
