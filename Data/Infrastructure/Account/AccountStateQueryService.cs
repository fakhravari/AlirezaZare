using System.Text.Json;
using System.Text.Json.Serialization;
using System.Globalization;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Application.Account.Contracts;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Domain.Store.Entities;

namespace Shop.Data.Infrastructure.Account;

public sealed class AccountStateQueryService(ShopDbContext db) : IAccountStateQueryService
{
    private static readonly JsonSerializerOptions AccountStateJsonOptions = new(JsonSerializerDefaults.Web)
    {
        NumberHandling = JsonNumberHandling.AllowReadingFromString
    };

    private static JsonElement? ParseJson(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return null;
        using var document = JsonDocument.Parse(value);
        return document.RootElement.Clone();
    }

    private static DateTime AsUtc(DateTime value)
    {
        return DateTime.SpecifyKind(value, DateTimeKind.Utc);
    }

    public async Task<string?> ReadJsonAsync(long profileId, CancellationToken ct)
    {
        var profile = await db.AccountProfiles
            .AsNoTracking()
            .Where(x => x.Id == profileId)
            .Select(x => new
            {
                x.Id,
                x.Email,
                x.FirstName,
                x.LastName,
                x.Phone,
                x.IdGender,
                x.NewsletterEnabled,
                x.Password
            })
            .SingleOrDefaultAsync(ct);
        if (profile is null) return null;

        var cartRows = await db.AccountCartItems
            .AsNoTracking()
            .Where(item => item.Cart.IdProfile == profileId)
            .Select(item => new
            {
                item.IdCart,
                item.Id,
                item.IdProduct,
                item.IdSalesPlan,
                item.IdVariant,
                item.Quantity,
                item.SalesPlan.StoreSalesPlanKey
            })
            .ToListAsync(ct);
        decimal[] cartItemIds = cartRows.Select(item => item.Id).ToArray();
        var cartAccessoryRows = cartItemIds.Length == 0
            ? []
            : await db.AccountCartAccessories
                .AsNoTracking()
                .SelectMany(selected => selected.Cart.Items.Where(item => item.IdProduct == selected.IdProduct && item.IdSalesPlan == selected.IdSalesPlan), (selected, item) => new { selected, item })
                .Where(row => cartItemIds.Contains(row.item.Id) && row.selected.IdProduct == row.selected.ProductAccessory.IdProduct)
                .Select(row => new
                {
                    IdCartItem = row.item.Id,
                    ProductAccessoryId = row.selected.ProductAccessory.Id,
                    AccessoryId = row.selected.ProductAccessory.Accessory.Id,
                    row.selected.ProductAccessory.Accessory.Name,
                    row.selected.ProductAccessory.IsRequired,
                    PriceAmount = db.StorePriceVersions
                        .AsNoTracking()
                        .Where(version => version.IdProduct == row.selected.ProductAccessory.IdProduct &&
                                          version.IdAccessory == row.selected.ProductAccessory.IdAccessory &&
                                          version.IdSalesPlan == row.item.IdSalesPlan && version.IsActive)
                        .Select(version => (decimal?)version.FinalPriceAmount)
                        .FirstOrDefault()
                })
                .ToListAsync(ct);
        var cartVariantRows = cartRows.Where(item => item.IdVariant.HasValue)
            .Select(item => item.IdVariant!.Value).Distinct().ToArray();
        var cartVariants = cartVariantRows.Length == 0
            ? []
            : await db.ProductVariants
                .AsNoTracking()
                .Where(variant => cartVariantRows.Contains(variant.Id))
                .Select(variant => new
                {
                    variant.Id,
                    Name = variant.VariantName.TreePathNames
                })
                .ToListAsync(ct);
        var cartVariantAttributes = cartVariantRows.Length == 0
            ? []
            : await db.ProductVariantAttributeValues
                .AsNoTracking()
                .Where(link => cartVariantRows.Contains(link.IdProductVariant))
                .OrderBy(link => link.AttributeValue.Attribute.SortOrder)
                .ThenBy(link => link.AttributeValue.Attribute.Id)
                .Select(link => new
                {
                    link.IdProductVariant,
                    link.AttributeValue.Attribute.Key,
                    AttributeLabel = link.AttributeValue.Attribute.Label,
                    link.AttributeValue.ValueKey,
                    link.AttributeValue.DisplayValue,
                    link.AttributeValue.Swatch
                })
                .ToListAsync(ct);
        var cartAttributesByVariant = cartVariantAttributes.GroupBy(x => x.IdProductVariant).ToDictionary(x => x.Key,
            x => (JsonElement?)JsonSerializer.SerializeToElement(x.Select(a => new
            {
                key = a.Key, label = a.AttributeLabel, value = a.ValueKey, display = a.DisplayValue, swatch = a.Swatch
            }).ToArray()));

        var addresses = await db.AccountAddresses
            .AsNoTracking()
            .Where(address => address.IdProfile == profileId)
            .Select(address => new
            {
                address.Id,
                address.Title,
                address.Recipient,
                address.Phone,
                address.Country.NameFa,
                address.IdCountry,
                ProvinceName = address.Province.NameFa,
                address.IdProvince,
                CityName = address.City.NameFa,
                address.IdCity,
                address.Street,
                address.PostalCode,
                address.IsDefault
            })
            .ToListAsync(ct);

        var favorites = await db.AccountFavorites
            .AsNoTracking()
            .Where(x => x.IdProfile == profileId)
            .Select(x => x.IdProduct)
            .ToListAsync(ct);
        var compare = await db.AccountCompareItems
            .AsNoTracking()
            .Where(x => x.IdProfile == profileId)
            .Select(x => x.IdProduct)
            .ToListAsync(ct);

        var alertRows = await db.AccountPriceAlerts
            .AsNoTracking()
            .Where(x => x.IdProfile == profileId)
            .Select(x => new
            {
                x.IdProduct,
                x.Scope,
                x.VariantsJson,
                x.PriceAtRegistration,
                x.StockAtRegistration,
                x.CreatedAtUtc
            })
            .ToListAsync(ct);

        var interactions = await db.AccountArticleInteractions
            .AsNoTracking()
            .Where(interaction => interaction.IdProfile == profileId)
            .Select(interaction => new
            {
                slug = interaction.MagazineArticle.ArticleKey,
                type = interaction.InteractionType
            })
            .ToListAsync(ct);

        var feedback = await db.AccountArticleFeedback
            .AsNoTracking()
            .Where(entry => entry.IdProfile == profileId)
            .Select(entry => new
            {
                slug = entry.MagazineArticle.ArticleKey,
                name = entry.DisplayName,
                text = entry.FeedbackText,
                entry.Rating,
                Status = entry.StatusReference.Code,
                StatusName = entry.StatusReference.NameFa,
                entry.CreatedAtUtc
            })
            .ToListAsync(ct);

        var checkout = await db.StoreCustomerOrders
            .AsNoTracking()
            .Where(x => x.IdProfile == profileId)
            .OrderByDescending(x => x.Id)
            .Select(x => new
            {
                selectedAddressId = x.IdAddress,
                paymentMethod = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => p.Bank.Code).FirstOrDefault() ?? "zarinpal"
            })
            .FirstOrDefaultAsync(ct);

        var orderRows = await db.StoreCustomerOrders
            .AsNoTracking()
            .Where(x => x.IdProfile == profileId)
            .OrderByDescending(x => x.Id)
            .Select(x => new
            {
                x.Id,
                StatusNameEn = x.StatusReference.NameEn,
                StatusName = x.StatusReference.NameFa,
                PaymentMethod = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => p.Bank.Code).FirstOrDefault(),
                PaymentBankName = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .Where(p => p.Bank.Code != "manualapproval" || p.IdStatus == OrderPaymentStatus.Paid)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => p.Bank.NameFa).FirstOrDefault(),
                PaymentStatusId = db.StoreOrderPayments.Where(p => p.IdOrder == x.Id)
                    .OrderByDescending(p => p.IdStatus == OrderPaymentStatus.Paid).ThenByDescending(p => p.Id)
                    .Select(p => (int?)p.IdStatus).FirstOrDefault(),
                Address = new
                {
                    recipient = x.Address.Recipient,
                    phone = x.Address.Phone,
                    street = x.Address.Street,
                    postal = x.Address.PostalCode,
                    province = db.GeoProvinces.Where(row => row.Id == x.Address.IdProvince)
                        .Select(row => row.NameFa).FirstOrDefault(),
                    city = db.GeoCities.Where(row => row.Id == x.Address.IdCity)
                        .Select(row => row.NameFa).FirstOrDefault()
                },
                x.CreatedAtUtc,
                ItemCount = x.Items.Sum(item => item.Quantity),
                x.TotalAmount,
                x.SubtotalAmount,
                x.IdCoupon,
                x.CouponDiscountAmount
            }).ToListAsync(ct);
        decimal[] usedCouponIds = orderRows.Where(order => order.IdCoupon.HasValue)
            .Select(order => order.IdCoupon!.Value)
            .Distinct().ToArray();
        var couponCodesById = usedCouponIds.Length == 0
            ? new Dictionary<decimal, string>()
            : await db.AccountCoupons
                .AsNoTracking()
                .Where(coupon => usedCouponIds.Contains(coupon.Id))
                .ToDictionaryAsync(
                    coupon => { return coupon.Id; },
                    coupon => { return coupon.Code; },
                    ct);
        var orderIds = orderRows.Select(x => x.Id).ToArray();
        var orderItemRows = orderIds.Length == 0
            ? []
            : await db.StoreCustomerOrderItems
                .AsNoTracking()
                .Where(item => orderIds.Contains(item.IdOrder))
                .Select(item => new
                {
                    item.Id,
                    item.IdOrder,
                    item.IdProduct,
                    item.IdVariant,
                    item.IdSalesPlan,
                    ProductName = item.Product.NameFa,
                    VariantName = db.ProductVariants
                        .AsNoTracking()
                        .Where(variant => variant.Id == item.IdVariant)
                        .Select(variant => variant.VariantName.TreePathNames)
                        .FirstOrDefault(),
                    item.SalesPlan.StoreSalesPlanKey,
                    SalesPlanName = item.SalesPlan.DisplayName,
                    item.Quantity,
                    item.IdPriceVersion,
                    PriceAmount = item.PriceVersion.PriceBeforeDiscountAmount,
                    item.PriceVersion.DiscountPercent,
                    item.PriceVersion.FinalPriceAmount
                })
                .ToListAsync(ct);
        var orderItemIds = orderItemRows.Select(x => x.Id).ToArray();
        var orderPriceReferences = orderItemIds.Length == 0
            ? []
            : await db.StoreOrderAccessories
                .AsNoTracking()
                .Where(reference => orderIds.Contains(reference.IdOrder))
                .Select(reference => new
                {
                    reference.IdOrder,
                    reference.IdProduct,
                    reference.IdSalesPlan,
                    reference.IdPriceVersion,
                    reference.PriceVersion.IdVariant,
                    reference.IdAccessory,
                    PriceAmount = reference.PriceVersion.FinalPriceAmount,
                    reference.PriceVersion.PriceBeforeDiscountAmount,
                    reference.PriceVersion.DiscountPercent,
                    reference.PriceVersion.FinalPriceAmount,
                    AccessoryName = reference.Accessory.Name
                })
                .ToListAsync(ct);
        var orderItemsById = orderItemRows.GroupBy(x => x.IdOrder)
            .ToDictionary(group => group.Key, group => group.ToArray());
        var state = new Dictionary<string, object?>
        {
            ["id"] = profile.Id,
            ["email"] = profile.Email,
            ["firstName"] = profile.FirstName,
            ["lastName"] = profile.LastName,
            ["phone"] = profile.Phone,
            ["idGender"] = profile.IdGender,
            ["newsletter"] = profile.NewsletterEnabled,
            ["hasPassword"] = profile.Password is not null,
            ["cart"] = cartRows.Select(item => new
            {
                id = item.IdProduct,
                variantId = item.IdVariant,
                item.Quantity,
                salesPlanId = item.StoreSalesPlanKey,
                options = new
                {
                    inventoryVariant = item.IdVariant is { } variantId &&
                                       cartVariants.FirstOrDefault(variant => variant.Id == variantId) is { } variant
                        ? new
                        {
                            id = variant.Id, name = variant.Name,
                            attributes = cartAttributesByVariant.GetValueOrDefault(variant.Id)
                        }
                        : null,
                    accessories = cartAccessoryRows.Where(accessory => accessory.IdCartItem == item.Id)
                        .Select(accessory => new
                        {
                            id = accessory.AccessoryId.ToString(System.Globalization.CultureInfo.InvariantCulture),
                            productAccessoryId = accessory.ProductAccessoryId,
                            name = accessory.Name,
                            required = accessory.IsRequired,
                            selected = true,
                            price = (accessory.PriceAmount ?? 0m) / 1_000_000m
                        }).ToArray()
                }
            }).ToArray(),
            ["addresses"] = addresses.Select(address => new
            {
                id = address.Id.ToString(System.Globalization.CultureInfo.InvariantCulture),
                address.Title,
                address.Recipient,
                address.Phone,
                country = address.NameFa,
                countryId = address.IdCountry,
                province = address.ProvinceName,
                provinceId = address.IdProvince,
                city = address.CityName,
                cityId = address.IdCity,
                address.Street,
                postal = address.PostalCode,
                address.IsDefault
            }).ToArray(),
            ["favorites"] = favorites.Select(id => { return new { id }; }).ToArray(),
            ["compare"] = compare.Select(id => { return new { id }; }).ToArray(),
            ["priceAlerts"] = alertRows.Select(alert => new
            {
                productId = alert.IdProduct,
                alert.Scope,
                variants = ParseJson(alert.VariantsJson),
                alert.PriceAtRegistration,
                alert.StockAtRegistration,
                createdAt = AsUtc(alert.CreatedAtUtc)
            }).ToArray(),
            ["articleInteractions"] = interactions,
            ["articleFeedback"] = feedback.Select(entry => new
            {
                entry.slug,
                entry.name,
                entry.text,
                entry.Rating,
                entry.Status,
                entry.StatusName,
                createdAt = AsUtc(entry.CreatedAtUtc)
            }).ToArray(),
            ["checkout"] = checkout,
            ["orders"] = orderRows.Select(order => new
            {
                id = order.Id,
                number = order.Id.ToString(CultureInfo.InvariantCulture),
                Status = StoreOrderStatusNames.CodeFromNameEn(order.StatusNameEn),
                order.StatusName,
                order.PaymentMethod,
                order.PaymentBankName,
                order.PaymentStatusId,
                order.Address,
                createdAtUtc = AsUtc(order.CreatedAtUtc),
                order.ItemCount,
                order.TotalAmount,
                order.SubtotalAmount,
                couponCode = order.IdCoupon is { } couponId ? couponCodesById.GetValueOrDefault(couponId) : null,
                order.CouponDiscountAmount,
                items = orderItemsById.GetValueOrDefault(order.Id, []).Select(item => new
                {
                    productId = item.IdProduct,
                    variantId = item.IdVariant,
                    name = item.ProductName,
                    variantName = item.VariantName,
                    salesPlanId = item.StoreSalesPlanKey,
                    salesPlanName = item.SalesPlanName,
                    item.Quantity,
                    unitAmount = item.FinalPriceAmount + orderPriceReferences
                        .Where(reference =>
                            reference.IdOrder == item.IdOrder && reference.IdProduct == item.IdProduct &&
                            reference.IdSalesPlan == item.IdSalesPlan).Sum(reference => reference.PriceAmount),
                    options = new
                    {
                        accessories = orderPriceReferences
                            .Where(reference =>
                                reference.IdOrder == item.IdOrder && reference.IdProduct == item.IdProduct &&
                                reference.IdSalesPlan == item.IdSalesPlan).Select(reference =>
                                new { id = reference.IdAccessory.ToString(), selected = true }).ToArray()
                    },
                    priceReferences = orderPriceReferences.Where(reference =>
                        reference.IdOrder == item.IdOrder && reference.IdProduct == item.IdProduct &&
                        reference.IdSalesPlan == item.IdSalesPlan).Select(reference => new
                    {
                        priceVersionId = reference.IdPriceVersion,
                        component = StorePriceVersionReference.GetComponent(reference.IdVariant,
                            reference.IdAccessory),
                        name = reference.AccessoryName,
                        calculatedUnitAmount = reference.PriceAmount,
                        priceBeforeDiscountAmount = reference.FinalPriceAmount == reference.PriceAmount
                            ? (decimal?)reference.PriceBeforeDiscountAmount
                            : null,
                        discountPercent = reference.FinalPriceAmount == reference.PriceAmount
                            ? (decimal?)reference.DiscountPercent
                            : null
                    }).Prepend(new
                    {
                        priceVersionId = item.IdPriceVersion,
                        component = item.IdVariant.HasValue ? "variant" : "product",
                        name = item.VariantName ?? item.ProductName, calculatedUnitAmount = item.FinalPriceAmount,
                        priceBeforeDiscountAmount = (decimal?)item.PriceAmount,
                        discountPercent = (decimal?)item.DiscountPercent
                    }).ToArray()
                }).ToArray()
            }).ToArray()
        };

        string json = JsonSerializer.Serialize(state, AccountStateJsonOptions);

        return json;
    }
}
