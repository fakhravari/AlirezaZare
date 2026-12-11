using Shop.Data.Domain.Warehouse.Entities;

using System.Text.Json.Serialization;

using Shop.Data.Domain.Store.Entities;

namespace Shop.Data.Domain.Account.Entities;

public sealed class AccountProfile
{
    public decimal Id { get; set; }
    public string Email { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public string? Phone { get; set; }
    public int? IdGender { get; set; }
    public AccountGender? Gender { get; set; }
    public bool NewsletterEnabled { get; set; }
    public string? Password { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? UpdatedAtUtc { get; set; }

    public ICollection<Shop.Data.Domain.Store.Entities.ProductFeedback> ProductFeedback { get; set; } =
        new List<Shop.Data.Domain.Store.Entities.ProductFeedback>();
}

public sealed class AccountGender
{
    public int Id { get; set; }
    public string Code { get; set; } = string.Empty;
    public string NameFa { get; set; } = string.Empty;
}

public sealed class AccountCart
{
    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdProfile { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
    public ICollection<AccountCartItem> Items { get; set; } = new List<AccountCartItem>();
}

public sealed class AccountCartItem
{
    [JsonIgnore]
    public AccountCart Cart { get; set; } = null!;

    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public SalesPlanReference SalesPlan { get; set; } = null!;

    [JsonIgnore]
    public ProductVariant? Variant { get; set; }

    public decimal Id { get; set; }
    public decimal IdCart { get; set; }
    public decimal IdProduct { get; set; }
    public long? IdVariant { get; set; }
    public long IdSalesPlan { get; set; }
    public int Quantity { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}

public sealed class AccountCartAccessory
{
    [JsonIgnore]
    public AccountCart Cart { get; set; } = null!;

    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public StoreProductAccessory ProductAccessory { get; set; } = null!;

    [JsonIgnore]
    public SalesPlanReference SalesPlan { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdCart { get; set; }
    public decimal IdProduct { get; set; }
    public long IdSalesPlan { get; set; }
    public decimal IdProductAccessory { get; set; }
}

public sealed class AccountAddress
{
    [JsonIgnore]
    public GeoCity City { get; set; } = null!;

    [JsonIgnore]
    public GeoCountry Country { get; set; } = null!;

    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    [JsonIgnore]
    public GeoProvince Province { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdProfile { get; set; }
    public string Title { get; set; } = "";
    public string Recipient { get; set; } = "";
    public string Phone { get; set; } = "";
    public long IdCountry { get; set; }
    public long IdProvince { get; set; }
    public long IdCity { get; set; }
    public string Street { get; set; } = "";
    public string PostalCode { get; set; } = "";
    public bool IsDefault { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

public sealed class AccountFavorite
{
    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    public long Id { get; set; }
    public decimal IdProfile { get; set; }
    public decimal IdProduct { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

public sealed class AccountCompareItem
{
    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdProfile { get; set; }
    public decimal IdProduct { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

public sealed class AccountPriceAlert
{
    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    public long Id { get; set; }
    public decimal IdProfile { get; set; }
    public decimal IdProduct { get; set; }
    public string Scope { get; set; } = "";
    public string VariantSignature { get; set; } = "";
    public string? VariantsJson { get; set; }
    public decimal PriceAtRegistration { get; set; }
    public string? StockAtRegistration { get; set; }
    public DateTime CreatedAtUtc { get; set; }
}

public sealed class AccountArticleFeedback
{
    [JsonIgnore]
    public MagazineArticle MagazineArticle { get; set; } = null!;

    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdProfile { get; set; }
    public decimal IdMagazineArticle { get; set; }
    public string DisplayName { get; set; } = "";
    public string FeedbackText { get; set; } = "";
    public byte? Rating { get; set; }
    public int IdStatus { get; set; }
    public ArticleFeedbackStatusReference StatusReference { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; }
}

public sealed class StoreCustomerOrderReference
{
    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    [JsonIgnore]
    public AccountCoupon? Coupon { get; set; }

    [JsonIgnore]
    public Voucher? Voucher { get; set; }

    public decimal Id { get; set; }
    public Guid? IdRequest { get; set; }
    public decimal IdProfile { get; set; }
    public int IdStatus { get; set; }
    public OrderStatusReference StatusReference { get; set; } = null!;
    public decimal TotalAmount { get; set; }
    public decimal SubtotalAmount { get; set; }
    public decimal? IdCoupon { get; set; }
    public decimal CouponDiscountAmount { get; set; }
    public decimal IdAddress { get; set; }
    public AccountAddress Address { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; }
    public decimal? IdVoucher { get; set; }
    public ICollection<StoreCustomerOrderItem> Items { get; set; } = new List<StoreCustomerOrderItem>();
}

public sealed class StoreCustomerOrderItem
{
    [JsonIgnore]
    public StoreCustomerOrderReference Order { get; set; } = null!;

    [JsonIgnore]
    public WarehouseProduct Product { get; set; } = null!;

    [JsonIgnore]
    public ProductVariant? Variant { get; set; }

    [JsonIgnore]
    public SalesPlanReference SalesPlan { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdOrder { get; set; }
    public decimal IdProduct { get; set; }
    public long? IdVariant { get; set; }
    public long IdSalesPlan { get; set; }
    public int Quantity { get; set; }
    public decimal IdPriceVersion { get; set; }
    public StorePriceVersion PriceVersion { get; set; } = null!;
    public DateTime CreatedAtUtc { get; set; }
}

public sealed class StoreOrderPayment
{
    [JsonIgnore]
    public StoreCustomerOrderReference Order { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdOrder { get; set; }
    public decimal Amount { get; set; }
    public int IdStatus { get; set; }
    public OrderStatusReference StatusReference { get; set; } = null!;
    public Guid IdRequest { get; set; }
    public string? IdTransaction { get; set; }
    public string? IdRef { get; set; }
    public string? VerificationFailureReason { get; set; }
    public long IdBank { get; set; }
    public StoreBank Bank { get; set; } = null!;
    public DateTime? PaidAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}

public sealed class AccountCoupon
{
    [JsonIgnore]
    public AccountProfile? Profile { get; set; }

    public decimal Id { get; set; }
    public decimal? IdProfile { get; set; }
    public string CouponKey { get; set; } = "";
    public string Code { get; set; } = "";
    public int DiscountPercent { get; set; }
    public int UsageLimit { get; set; }
    public bool Enabled { get; set; }
    public DateOnly ExpiresOn { get; set; }
}
