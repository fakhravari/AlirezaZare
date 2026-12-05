namespace Shop.Data.Domain.Store.Entities;

public static class StoreCatalogFeatureKinds
{
    public const byte PriceVariant = 1;
    public const byte Display = 2;
}

public sealed class StoreCatalogFeature
{
    public long Id { get; set; }
    public long? IdParent { get; set; }
    public string Name { get; set; } = "";
    public string TreePathIds { get; set; } = string.Empty;
    public string TreePathNames { get; set; } = string.Empty;
    public string? ValueKey { get; set; }
    public string? NameEn { get; set; }
    public string? HexCode { get; set; }
    public string? IconClass { get; set; }
    public byte Kind { get; set; }
    public bool IsActive { get; set; } = true;
}

public sealed class StoreCategoryCatalogFeature
{
    public long IdCategory { get; set; }
    public long IdFeature { get; set; }
}

public sealed class StoreCategoryFeatureFilterSetting
{
    public long IdCategory { get; set; }
    public long IdFeature { get; set; }
    public bool IsVisible { get; set; }
}

public sealed class StoreProductCatalogFeatureValue
{
    public decimal IdProduct { get; set; }
    public long IdFeature { get; set; }
    public long IdFeatureValue { get; set; }
    public byte Kind { get; set; } = StoreCatalogFeatureKinds.Display;
}

public sealed class StoreVariantCatalogFeatureValue
{
    public decimal Id { get; set; }
    public long IdProductVariant { get; set; }
    public long IdFeature { get; set; }
    public long IdFeatureValue { get; set; }
    public byte Kind { get; set; } = StoreCatalogFeatureKinds.PriceVariant;
}
