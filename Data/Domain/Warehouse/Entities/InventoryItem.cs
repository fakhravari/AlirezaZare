namespace Shop.Data.Domain.Warehouse.Entities;

public sealed class InventoryItem
{
    public decimal Id { get; set; }
    public decimal IdProduct { get; set; }
    public long? IdVariant { get; set; }
    public Shop.Data.Domain.Store.Entities.StoreInventoryPurchaseLimit? StorePurchaseLimit { get; set; }
    public bool IsActive { get; set; }
    public WarehouseProduct Product { get; set; } = null!;
    public ProductVariant? ProductVariant { get; set; }
}
