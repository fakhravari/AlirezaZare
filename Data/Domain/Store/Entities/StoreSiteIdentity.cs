using WarehouseEntity = Shop.Data.Domain.Warehouse.Entities.Warehouse;

using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Store.Entities;

public sealed class StoreSiteIdentity
{
    [JsonIgnore]
    public WarehouseEntity? Warehouse { get; set; }

    public byte Id { get; set; }
    public string DisplayName { get; set; } = string.Empty;
    public string StoreName { get; set; } = string.Empty;
    public string VisualBrandName { get; set; } = string.Empty;
    public string ProductCodePrefix { get; set; } = "bsp";
    public string SupportPhoneDisplay { get; set; } = string.Empty;
    public string SupportPhoneUri { get; set; } = string.Empty;
    public string WhatsAppNumber { get; set; } = string.Empty;
    public string PublicEmail { get; set; } = string.Empty;
    public string FooterDescription { get; set; } = string.Empty;
    public string? InstagramUrl { get; set; }
    public string? TelegramUrl { get; set; }
    public string? LinkedInUrl { get; set; }
    public string MediaCdnBaseUrl { get; set; } = "https://cdn.bs-shop.ir/";
    public string FilterLayoutJson { get; set; } = "{}";
    public string? SmtpHost { get; set; }
    public int? SmtpPort { get; set; }
    public bool? SmtpEnableSsl { get; set; }
    public string? SmtpUsername { get; set; }
    public string? SmtpFrom { get; set; }
    public string? SmtpPassword { get; set; }
    public int EmailVerificationCodeLifetimeMinutes { get; set; } = 15;
    public long? IdWarehouse { get; set; }
    public string? FtpHost { get; set; }
    public int? FtpPort { get; set; }
    public string? FtpUsername { get; set; }
    public string? FtpPassword { get; set; }
    public string? FtpPasswordProtected { get; set; }
    public string? UpdatedByUserKey { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public DateTime IdentityUpdatedAtUtc { get; set; }
}
