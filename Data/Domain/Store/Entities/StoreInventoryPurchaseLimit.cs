using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Store.Entities;

public sealed class StoreInventoryPurchaseLimit
{
    public decimal IdInventoryItem { get; set; }
    public int MaxCartQuantity { get; set; }
    public int MinimumRemainingQuantity { get; set; }

    [JsonIgnore]
    public Shop.Data.Domain.Warehouse.Entities.InventoryItem InventoryItem { get; set; } = null!;
}
