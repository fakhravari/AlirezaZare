using Shop.Data.Domain.Store.Entities;

using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Warehouse.Entities;

public sealed class WarehouseProduct
{
    [JsonIgnore]
    public StoreBrand? Brand { get; set; }

    [JsonIgnore]
    public StoreCategory? Category { get; set; }

    public decimal Id { get; set; }
    public string ProductKey { get; set; } = string.Empty;
    public string NameFa { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public long? IdBrand { get; set; }
    public long? IdCategory { get; set; }
    public string? Slug { get; set; }
    public decimal? IdBadge { get; set; }
    public Shop.Data.Domain.Store.Entities.StoreProductBadge? ProductBadge { get; set; }
    public bool IsStoreEnabled { get; set; }
    public bool IsWarehouseEnabled { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
    public ICollection<InventoryItem> InventoryItems { get; set; } = new List<InventoryItem>();
    [JsonIgnore]
    public ICollection<ProductVariant> Variants { get; set; } = new List<ProductVariant>();
    [JsonIgnore]
    public ICollection<WarehouseProductUnit> Units { get; set; } = new List<WarehouseProductUnit>();
    [JsonIgnore]
    public ICollection<Shop.Data.Domain.Store.Entities.StoreProductAccessory> Accessories { get; set; } = new List<Shop.Data.Domain.Store.Entities.StoreProductAccessory>();
    [JsonIgnore]
    public ICollection<Shop.Data.Domain.Store.Entities.StoreProductSalesPlanOffer> SalesPlanOffers { get; set; } = new List<Shop.Data.Domain.Store.Entities.StoreProductSalesPlanOffer>();
}
