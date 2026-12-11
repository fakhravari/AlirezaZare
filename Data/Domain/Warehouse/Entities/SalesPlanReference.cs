using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Warehouse.Entities;

public sealed class SalesPlanReference
{
    [JsonIgnore]
    public WarehouseStockOwnerType StockOwnerType { get; set; } = null!;

    public long Id { get; set; }
    public string StoreSalesPlanKey { get; set; } = string.Empty;
    public string DisplayName { get; set; } = string.Empty;
    public bool IsRegular { get; set; }
    public bool IsActive { get; set; }
    public byte IdStockOwnerType { get; set; }
    public DateTimeOffset? StartsAtUtc { get; set; }
    public DateTimeOffset? EndsAtUtc { get; set; }
    public string? Label { get; set; }
    public bool ShowCountdown { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public ICollection<StockBalance> StockBalances { get; set; } = new List<StockBalance>();
}

public sealed class WarehouseStockOwner
{
    [JsonIgnore]
    public SalesPlanReference SalesPlan { get; set; } = null!;

    [JsonIgnore]
    public Warehouse Warehouse { get; set; } = null!;

    public decimal Id { get; set; }
    public long IdWarehouse { get; set; }
    public long IdSalesPlan { get; set; }
    public bool IsDefault { get; set; }
}
