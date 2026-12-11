using Shop.Data.Domain.Account.Entities;
using Shop.Data.Domain.Admin.Entities;
using Shop.Data.Domain.Warehouse.Entities;

using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Store.Entities;

public static class StorePriceVersionReference
{
    public static string GetComponent(long? idProductVariant, decimal? idAccessory)
    {
        return idAccessory.HasValue ? "accessory" : idProductVariant.HasValue ? "variant" : "product";
    }

    public static bool AppliesDiscount(decimal? idAccessory)
    {
        return !idAccessory.HasValue;
    }
}

/// <summary>A historical price value. Exactly one version per typed target is active at a time.</summary>
public sealed class StorePriceVersion
{
    [JsonIgnore]
    public AdminSystemUser ChangedBy { get; set; } = null!;

    [JsonIgnore]
    public StoreAccessory? Accessory { get; set; }

    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public ProductVariant? Variant { get; set; }

    [JsonIgnore]
    public SalesPlanReference SalesPlan { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdProduct { get; set; }
    public long IdSalesPlan { get; set; }
    public long? IdVariant { get; set; }
    public decimal? IdAccessory { get; set; }
    public decimal PriceBeforeDiscountAmount { get; set; }
    public decimal DiscountPercent { get; set; }
    public decimal FinalPriceAmount { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public long IdChangedBy { get; set; }
    public string? ChangeReason { get; set; }
    public decimal? IdPreviousVersion { get; set; }
    public StorePriceVersion? PreviousVersion { get; set; }
}

/// <summary>Accessory selections shared by all lines of one order, product and sales plan.</summary>
public sealed class StoreOrderAccessory
{
    [JsonIgnore]
    public StoreCustomerOrderReference Order { get; set; } = null!;

    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public SalesPlanReference SalesPlan { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdOrder { get; set; }
    public decimal IdProduct { get; set; }
    public long IdSalesPlan { get; set; }
    public decimal IdAccessory { get; set; }
    public decimal IdPriceVersion { get; set; }
    public StorePriceVersion PriceVersion { get; set; } = null!;
    public StoreAccessory Accessory { get; set; } = null!;
}
