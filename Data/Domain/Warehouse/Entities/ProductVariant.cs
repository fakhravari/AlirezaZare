using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Warehouse.Entities;

public sealed class ProductVariant
{
    public long Id { get; set; }
    public decimal IdProduct { get; set; }
    public long IdVariantName { get; set; }
    public VariantName VariantName { get; set; } = null!;
    public bool IsDefault { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
    public WarehouseProduct Product { get; set; } = null!;

    public ICollection<ProductVariantAttributeValue> AttributeValues { get; set; } =
        new List<ProductVariantAttributeValue>();
    [JsonIgnore]
    public ICollection<Shop.Data.Domain.Store.Entities.StoreProductVariantSalesPlanOffer> SalesPlanOffers { get; set; } = new List<Shop.Data.Domain.Store.Entities.StoreProductVariantSalesPlanOffer>();
}
