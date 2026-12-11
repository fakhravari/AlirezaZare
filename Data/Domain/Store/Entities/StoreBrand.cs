using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Store.Entities;

public sealed class StoreBrand
{
    [JsonIgnore]
    public GeoCountry? Country { get; set; }

    public long Id { get; set; }
    public long? IdCountry { get; set; }
    public string BrandKey { get; set; } = string.Empty;
    public string NameEn { get; set; } = string.Empty;
    public string NameFa { get; set; } = string.Empty;
    public string LogoPath { get; set; } = string.Empty;
    public int SortOrder { get; set; }
    public bool IsActive { get; set; } = true;
    public bool ShowInStore { get; set; } = true;
}
