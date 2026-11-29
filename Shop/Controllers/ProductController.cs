using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Contracts;
using Shop.Models;
using Shop.Services;
using Shop.Seo;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;

namespace Shop.Controllers;

public sealed class ProductController : PageController
{
    private readonly ICatalogSource _catalog;
    private readonly ICheckoutSalesPlans _salesPlans;
    private readonly SeoMetadataOptions _seoOptions;

    public ProductController(ICatalogSource catalog, ICheckoutSalesPlans salesPlans,
        IOptions<SeoMetadataOptions> seoOptions)
    {
        _catalog = catalog;
        _salesPlans = salesPlans;
        _seoOptions = seoOptions.Value;
    }

    [HttpGet("/Search")]
    public async Task<IActionResult> Index()
    {
        PageModel model = new(
            new SeoModel("خرید ابزار برقی و تجهیزات فنی | فروشگاه ندا اولیائی",
                "جستجو و بررسی ابزار برقی، تجهیزات اندازه‌گیری، ابزار لحیم‌کاری و روشنایی؛ کالاها را بر اساس برند، کاربرد و قیمت فیلتر کنید.",
                CanonicalUrl: "/search", Robots: "noindex, follow",
                Breadcrumbs: [new SeoBreadcrumb("خانه", "/"), new SeoBreadcrumb("جستجو و انتخاب ابزار", "/search")]),
            ViewName: "List");

        return await PageAsync(model);
    }

    [HttpGet("/products/{slug}")]
    public async Task<IActionResult> Details(string slug, [FromQuery] string? salesPlanId)
    {
        var separator = slug.LastIndexOf('-');
        if (separator < 0 || !int.TryParse(slug[(separator + 1)..], out var id) || id < 1)
            return NotFound();

        CatalogSnapshot catalog = (await _catalog.ReadAsync(HttpContext.RequestAborted));
        ProductSeoEntry? product = catalog.Products.FirstOrDefault(delegate (global::Shop.Models.ProductSeoEntry item) { return item.Id == id; });
        if (product is null) return NotFound();

        string canonicalPath = $"/products/{product.Slug}-{product.Id}";
        if (!string.Equals(slug, $"{product.Slug}-{product.Id}", StringComparison.Ordinal))
            return RedirectPermanent(canonicalPath);

        if (!string.IsNullOrWhiteSpace(salesPlanId) &&
            !string.Equals(salesPlanId, "regular", StringComparison.Ordinal))
        {
            SalesPlanCatalog plans = await _salesPlans.ReadAsync(HttpContext.RequestAborted);
            SalesPlan? requestedPlan =
                plans.Plans.FirstOrDefault(delegate (global::Shop.Data.Application.Store.Models.SalesPlan plan) { return string.Equals(plan.Id, salesPlanId, StringComparison.Ordinal); });
            if (requestedPlan?.EndsAtUtc is { } endsAtUtc && DateTimeOffset.UtcNow >= endsAtUtc)
                return RedirectPermanent(canonicalPath);
        }

        string siteOrigin = SeoUrlBuilder.SiteOrigin(_seoOptions.SiteUrl, Request);
        string siteRoot = SeoUrlBuilder.SiteRoot(_seoOptions.SiteUrl, Request);
        string productImage = SeoUrlBuilder.AbsoluteAssetUrl(siteOrigin, Url.Content($"~/{product.ImagePath}"));
        List<SeoBreadcrumb> breadcrumbs = [new("خانه", "/")];
        breadcrumbs.AddRange(product.CategoryPath.Select(delegate (global::Shop.Models.ProductCategorySeoEntry category) { return new SeoBreadcrumb(category.Name, $"/Search?product-group={Uri.EscapeDataString(category.Slug)}"); }));
        breadcrumbs.Add(new(product.Name, canonicalPath));
        var structuredData = new Dictionary<string, object?>
        {
            ["@type"] = "Product",
            ["name"] = product.Name,
            ["sku"] = product.Code,
            ["description"] = product.Description,
            ["image"] = new[] { productImage },
            ["category"] = product.Type,
            ["brand"] = new Dictionary<string, object?> { ["@type"] = "Brand", ["name"] = product.Brand },
            ["url"] = SeoUrlBuilder.AbsolutePageUrl(siteRoot, canonicalPath)
        };

        PageModel<ProductDetailsModel> model = new(
            new ProductDetailsModel(id, product.Name),
            new SeoModel(
                $"{product.Name} {product.Brand} | فروشگاه ندا اولیائی",
                product.Description,
                CanonicalUrl: canonicalPath,
                ImageUrl: productImage,
                StructuredData: structuredData,
                SocialImageAlt: product.Name,
                Breadcrumbs: breadcrumbs));

        return await PageAsync(model);
    }

    [HttpGet("/products/{id:int}")]
    public async Task<IActionResult> LegacyPath(int id)
    {
        return id > 0 ? await CanonicalRedirect(id) : NotFound();
    }

    [HttpGet("/Product")]
    public async Task<IActionResult> LegacyDetails([FromQuery] int? id)
    {
        return id is > 0 ? await CanonicalRedirect(id.Value) : NotFound();
    }

    private async Task<IActionResult> CanonicalRedirect(int id)
    {
        ProductSeoEntry? product =
            (await _catalog.ReadAsync(HttpContext.RequestAborted)).Products.FirstOrDefault(delegate (global::Shop.Models.ProductSeoEntry item) { return item.Id == id; });

        return product is null ? NotFound() : RedirectPermanent($"/products/{product.Slug}-{product.Id}");
    }
}
