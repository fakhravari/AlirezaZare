using Shop.Data.Domain.Warehouse.Entities;

using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Store.Entities;

public sealed class StoreProductBenefit
{
    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdProduct { get; set; }
    public string Title { get; set; } = "";
    public string? Detail { get; set; }
    public string? Icon { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
}
