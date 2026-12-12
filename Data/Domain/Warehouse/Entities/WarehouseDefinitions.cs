using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Warehouse.Entities;

public sealed class VoucherType
{
    public WarehouseVoucherDirection DirectionReference { get; set; } = null!;
    public long Id { get; set; }
    public string Name { get; set; } = string.Empty;
    public string Direction { get; set; } = "R";
    public bool AffectsStock { get; set; }
    public bool IsSystemSalesDispatch { get; set; }
    public bool IsActive { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
}

public sealed class WarehouseVoucherDirection
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public short StockMultiplier { get; set; }
}

public sealed class WarehouseUnit
{
    [JsonIgnore]
    public WarehouseUnit? Parent { get; set; }

    public long Id { get; set; }
    public string TreePathIds { get; set; } = string.Empty;
    public string TreePathNames { get; set; } = string.Empty;
    public long? IdParent { get; set; }
    public string NameFa { get; set; } = string.Empty;
    public string? NameEn { get; set; }
    public int SortOrder { get; set; }
    public bool IsActive { get; set; }
}

public sealed class WarehouseParty
{
    public const long SystemSalesPartyId = 3;
    public WarehousePartyType Type { get; set; } = null!;
    [JsonIgnore]
    public Warehouse? Warehouse { get; set; }

    public long Id { get; set; }
    public long? IdWarehouse { get; set; }
    public int IdPartyType { get; set; } = 4;
    public string Name { get; set; } = string.Empty;
    public bool IsActive { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }
}

public sealed class WarehousePartyType
{
    public const int WarehouseId = 3;
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}

public sealed class WarehouseProductUnit
{
    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public WarehouseUnit Unit { get; set; } = null!;

    public long Id { get; set; }
    public decimal IdProduct { get; set; }
    public long IdUnit { get; set; }
    public decimal ConversionFactor { get; set; }
    public bool IsBaseUnit { get; set; }
    public bool IsActive { get; set; }
}
