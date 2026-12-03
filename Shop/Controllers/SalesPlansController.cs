using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Store.Models;
using Shop.Services;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;

namespace Shop.Controllers;

[ApiController]
[Route("api/store/sales-plans")]
public sealed class SalesPlansController(
    ICheckoutSalesPlans plans,
    IProductPurchaseConfigurationSource purchaseConfigurations,
    IStorePublicPageData pageData) : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken)
    {
        return Ok(await plans.ReadAsync(cancellationToken));
    }

    [HttpGet("products/{productId:int}")]
    public async Task<IActionResult> Product(int productId, CancellationToken cancellationToken)
    {
        SalesPlanCatalog data = await plans.ReadAsync(cancellationToken);
        DateTimeOffset now = DateTimeOffset.UtcNow;
        var productOffers = data.Offers.Where(delegate (global::Shop.Data.Application.Store.Models.ProductSalesOffer offer) { return offer.ProductId == productId; }).ToArray();
        if (productOffers.Length == 0) return NotFound(new { code = "product-not-found" });

        return Ok(new
        {
            productId,
            currency = data.Currency,
            inventoryVariants = data.InventoryVariants.Where(delegate (global::Shop.Data.Application.Store.Models.ProductInventoryVariant variant) { return variant.ProductId == productId; }),
            plans = data.Plans.Select(delegate (global::Shop.Data.Application.Store.Models.SalesPlan plan)
            {
                return new
                {
                    plan.Id,
                    plan.Code,
                    plan.Name,
                    plan.Type,
                    plan.IsDefault,
                    plan.Label,
                    plan.StartsAtUtc,
                    plan.EndsAtUtc,
                    plan.ShowCountdown,
                    active = plan.IsEnabled && (plan.StartsAtUtc is null || now >= plan.StartsAtUtc) &&
                         (plan.EndsAtUtc is null || now < plan.EndsAtUtc),
                    offer = productOffers.FirstOrDefault(delegate (global::Shop.Data.Application.Store.Models.ProductSalesOffer offer) { return offer.SalesPlanId == plan.Id; })
                };
            })
        });
    }

    [HttpGet("products/{productId:int}/price-history")]
    public async Task<IActionResult> ProductPriceHistory(int productId, [FromQuery] string? salesPlanId,
        [FromQuery] long? variantId, CancellationToken cancellationToken)
    {
        if (productId < 1 || string.IsNullOrWhiteSpace(salesPlanId))
            return BadRequest(new { code = "invalid-request" });

        SalesPlanCatalog catalog = await plans.ReadAsync(cancellationToken);
        SalesPlan? plan = catalog.Plans.SingleOrDefault(delegate (global::Shop.Data.Application.Store.Models.SalesPlan item) { return item.Id == salesPlanId; });
        ProductSalesOffer? offer =
            catalog.Offers.SingleOrDefault(delegate (global::Shop.Data.Application.Store.Models.ProductSalesOffer item) { return item.ProductId == productId && item.SalesPlanId == salesPlanId; });
        DateTimeOffset now = DateTimeOffset.UtcNow;
        if (plan is null || offer is null || !plan.IsEnabled || !offer.IsEnabled ||
            (plan.StartsAtUtc is { } startsAt && now < startsAt) ||
            (plan.EndsAtUtc is { } endsAt && now >= endsAt))
            return NotFound(new { code = "price-history-not-found" });

        var inventoryVariant = variantId.HasValue
            ? catalog.InventoryVariants.SingleOrDefault(delegate (global::Shop.Data.Application.Store.Models.ProductInventoryVariant item) { return item.ProductId == productId && item.VariantId == variantId.Value; })
            : null;
        if (variantId.HasValue && inventoryVariant is null)
            return BadRequest(new { code = "invalid-price-history-scope" });
        long? pricedVariantId = inventoryVariant is null ? null : variantId;
        var productVersions = await pageData.ReadPriceHistoryAsync(productId, salesPlanId, pricedVariantId,
            cancellationToken);
        if (productVersions is null) return NotFound(new { code = "price-history-not-found" });
        if (productVersions.Count == 0)
            return Ok(new { productId, salesPlanId, currency = catalog.Currency, history = Array.Empty<object>() });
        var versions = productVersions.Select(delegate (global::Shop.Data.Application.Store.Contracts.PriceHistoryData item)
        {
            return new { item.Id, item.VariantId, item.AccessoryId, item.PriceAmount, item.DiscountPercent, item.FinalPriceAmount, item.IsActive, item.CreatedAtUtc };
        }).ToArray();

        return Ok(new
        {
            productId,
            salesPlanId,
            currency = catalog.Currency,
            history = versions.Select(item => new
            {
                priceVersionId = item.Id,
                component = StorePriceVersionReference.GetComponent(item.VariantId, item.AccessoryId),
                targetId = item.VariantId ?? item.AccessoryId,
                item.PriceAmount,
                item.DiscountPercent,
                priceBeforeDiscountAmount = item.PriceAmount,
                finalAmount = item.FinalPriceAmount,
                finalPriceAmount = item.FinalPriceAmount,
                item.IsActive,
                createdAtUtc = DateTime.SpecifyKind(item.CreatedAtUtc, DateTimeKind.Utc)
            }).ToArray()
        });
    }

    [HttpPost("quote")]
    public async Task<IActionResult> Quote([FromBody] QuoteRequest request, CancellationToken cancellationToken)
    {
        if (request.ProductId < 1 || request.Quantity < 1)
            return BadRequest(new { code = "invalid-request" });

        try
        {
            SalesPlanCatalog data = await plans.ReadAsync(cancellationToken);
            SalesPlanQuote quote = data.Quote(request.ProductId, request.SalesPlanId, request.Quantity,
                DateTimeOffset.UtcNow);
            string selectedPlanId = quote.SalesPlanId;
            ProductInventoryVariant[] productInventoryVariants =
                data.InventoryVariants.Where(delegate (global::Shop.Data.Application.Store.Models.ProductInventoryVariant variant) { return variant.ProductId == request.ProductId; }).ToArray();
            if (productInventoryVariants.Length > 0)
            {
                ProductInventoryVariant? inventoryVariant = request.VariantId is { } variantId
                    ? productInventoryVariants.SingleOrDefault(delegate (global::Shop.Data.Application.Store.Models.ProductInventoryVariant variant) { return variant.VariantId == variantId; })
                    : null;
                if (inventoryVariant is null) throw new SalesPlanUnavailableException("inventory-variant-required");
                inventoryVariant.StockBySalesPlan.TryGetValue(selectedPlanId, out decimal variantStock);
                if (variantStock < request.Quantity) throw new SalesPlanUnavailableException("insufficient-stock");
            }
            else if (request.VariantId.HasValue)
                throw new SalesPlanUnavailableException("product-variant-unavailable");

            ProductSalesOffer selectedOffer = data.Offers.Single(delegate (global::Shop.Data.Application.Store.Models.ProductSalesOffer item) { return item.ProductId == quote.ProductId && item.SalesPlanId == quote.SalesPlanId; });
            (decimal adjustments, IReadOnlyDictionary<string, decimal> accessoryAmounts, int maxQuantity) =
                await GetValidatedAdjustments(request, selectedOffer, cancellationToken);
            if (request.Quantity > maxQuantity)
                throw new SalesPlanUnavailableException("purchase-limit");
            decimal listUnitAmount = quote.ListUnitAmount;
            decimal discountPercent = quote.DiscountPercent;
            decimal baseUnitAmount = quote.UnitAmount;
            ProductInventoryVariant? selectedInventoryVariant = data.InventoryVariants.SingleOrDefault(delegate (global::Shop.Data.Application.Store.Models.ProductInventoryVariant variant) { return variant.ProductId == request.ProductId && variant.VariantId == request.VariantId; });
            if (selectedInventoryVariant is not null)
            {
                if (!selectedInventoryVariant.PriceBySalesPlan.TryGetValue(selectedPlanId, out decimal variantPrice))
                    throw new SalesPlanUnavailableException("variant-price-unavailable");
                listUnitAmount = variantPrice;
                discountPercent = selectedInventoryVariant.DiscountBySalesPlan.GetValueOrDefault(selectedPlanId);
                if (!selectedInventoryVariant.FinalPriceBySalesPlan.TryGetValue(selectedPlanId, out baseUnitAmount))
                    throw new SalesPlanUnavailableException("variant-price-unavailable");
            }

            decimal adjustedUnit = checked(baseUnitAmount + adjustments);
            if (adjustedUnit < 0) throw new SalesPlanUnavailableException("invalid-price");

            return Ok(new
            {
                quote.ProductId,
                quote.SalesPlanId,
                quote.SalesPlanCode,
                quote.Quantity,
                listUnitAmount,
                priceBeforeDiscountAmount = listUnitAmount,
                discountPercent,
                unitAmount = adjustedUnit,
                finalPriceAmount = adjustedUnit,
                totalAmount = checked(adjustedUnit * quote.Quantity),
                quote.Currency,
                quote.QuotedAtUtc,
                variantId = request.VariantId,
                planName = data.Plans.Single(delegate (global::Shop.Data.Application.Store.Models.SalesPlan plan) { return plan.Id == quote.SalesPlanId; }).Name,
                accessoryAmounts
            });
        }
        catch (SalesPlanUnavailableException exception)
        {
            return Conflict(new { code = exception.ReasonCode });
        }
        catch (InvalidDataException)
        {
            return BadRequest(new { code = "invalid-product-options" });
        }
    }

    [HttpPost("validate-cart")]
    public async Task<IActionResult> ValidateCart([FromBody] CartValidationRequest request,
        CancellationToken cancellationToken)
    {
        if (request.Lines is null || request.Lines.Count is < 1 or > 99)
            return BadRequest(new { code = "invalid-cart" });

        if (request.Lines.Any(delegate (global::Shop.Controllers.SalesPlansController.CartLineRequest line) { return line is null || line.ProductId < 1 || string.IsNullOrWhiteSpace(line.SalesPlanId); }) ||
            request.Lines.Select(delegate (global::Shop.Controllers.SalesPlansController.CartLineRequest line) { return $"{line.ProductId}:{line.VariantId?.ToString() ?? "base"}:{line.SalesPlanId}"; })
                .Distinct(StringComparer.Ordinal).Count() != request.Lines.Count)
            return BadRequest(new { code = "invalid-cart" });

        var result = new List<object>();
        foreach (CartLineRequest line in request.Lines)
        {
            ProductPurchaseConfiguration? configuration = await purchaseConfigurations.ReadAsync(line.ProductId, line.SalesPlanId, line.VariantId, cancellationToken);
            if (configuration is null) return Conflict(new { code = "product-options-unavailable" });
            if (configuration.MaxPurchaseQuantity > 0 && request.Lines.Where(item => item.ProductId == line.ProductId && item.VariantId == line.VariantId).Sum(item => (long)item.Quantity) > configuration.MaxPurchaseQuantity) return Conflict(new { code = "purchase-limit" });
            IActionResult quoteResult = await Quote(new QuoteRequest(line.ProductId, line.SalesPlanId,
                line.Quantity, line.VariantId, line.AccessoryIds), cancellationToken);
            if (quoteResult is not OkObjectResult { Value: { } value }) return quoteResult;

            result.Add(new { line.ProductId, line.SalesPlanId, line.Quantity, quote = value });
        }

        return Ok(new { valid = true, lines = result, checkedAtUtc = DateTimeOffset.UtcNow });
    }

    private async Task<(decimal, IReadOnlyDictionary<string, decimal>, int)> GetValidatedAdjustments(
        QuoteRequest request, ProductSalesOffer offer, CancellationToken cancellationToken)
    {
        ProductPurchaseConfiguration? product = await purchaseConfigurations.ReadAsync(request.ProductId, offer.SalesPlanId, request.VariantId, cancellationToken);
        if (product is null) throw new InvalidDataException();
        decimal adjustments = 0m;
        Dictionary<string, decimal> accessoryAmounts = new(StringComparer.Ordinal);
        int maxQuantity = product.MaxPurchaseQuantity;
        maxQuantity = maxQuantity > 0 ? maxQuantity : int.MaxValue;
        if (request.AccessoryIds is { } accessoryIds &&
            accessoryIds.Count != accessoryIds.Distinct(StringComparer.Ordinal).Count())
            throw new InvalidDataException();
        HashSet<string> selected = new(request.AccessoryIds ?? [], StringComparer.Ordinal);
        HashSet<string> allowedAccessoryIds =
            product.Accessories.Select(delegate (global::Shop.Data.Application.Store.Models.ProductAccessoryRow accessory) { return accessory.Key; }).ToHashSet(StringComparer.Ordinal);
        if (selected.Any(delegate (string id) { return !allowedAccessoryIds.Contains(id); }) ||
            offer.AccessoryIds is { } allowedByOffer &&
            selected.Any(delegate (string id) { return !allowedByOffer.Contains(id, StringComparer.Ordinal); }))
            throw new InvalidDataException();

        foreach (ProductAccessoryRow accessory in product.Accessories)
        {
            if (!accessory.IsRequired && !selected.Contains(accessory.Key)) continue;
            if (!offer.AccessoryPriceAmounts.TryGetValue(accessory.Key, out decimal amount))
                throw new InvalidDataException();
            adjustments += amount;
            accessoryAmounts[accessory.Key] = amount;
        }

        return (adjustments, accessoryAmounts, maxQuantity);
    }

    public sealed record QuoteRequest(
        int ProductId,
        string? SalesPlanId,
        int Quantity,
        long? VariantId,
        IReadOnlyList<string>? AccessoryIds);

    public sealed record CartValidationRequest(IReadOnlyList<CartLineRequest>? Lines);

    public sealed record CartLineRequest(
        int ProductId,
        string SalesPlanId,
        int Quantity,
        long? VariantId,
        IReadOnlyList<string>? AccessoryIds);
}
