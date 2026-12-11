using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Admin.Areas.Store.Controllers;

[Area("Store")]
[Authorize(Roles = "system.full-access")]
public sealed class HomeCollectionController(IStoreHomeCollectionAdminData data) : Controller
{
    [HttpGet]
    public async Task<IActionResult> Index(CancellationToken cancellationToken = default)
    {
        ViewData["Title"] = "محصولات صفحهٔ اصلی";
        ViewData["AreaTitle"] = "مدیریت فروشگاه";
        ViewData["FeatureId"] = "home-collection";
        var result = await data.ReadAsync(cancellationToken);
        return View(new HomeCollectionModel(
            result.Products.Select(x => { return new HomeCollectionProduct(x.Id, x.ProductId, x.Name, x.Category, x.Code, x.SortOrder,
                    x.IsStoreEnabled); }).ToList(),
            result.Tabs.Select(x => { return new HomeCollectionTab(x.Id, x.CategoryId, x.Name, x.SortOrder, x.IsActive, x.CategoryActive,
                    x.ProductCount); }).ToList(),
            result.Categories
                .Select(x => { return new HomeCollectionCategory(x.Id, x.Name, x.ProductCount); }).ToList(),
            result.TabsReady));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> AddProducts(decimal[]? productIds, CancellationToken cancellationToken)
    {
        if (productIds is null || productIds.Length is < 1 or > 100)
            return MutationResponse(HomeCollectionMutationStatus.InvalidProduct, "کالاهای انتخاب‌شده معتبر نیستند.");
        var result = await data.AddProductsAsync(productIds, cancellationToken);
        return MutationResponse(result, "کالاهای منتخب اضافه شدند.");
    }

    [HttpGet]
    public async Task<IActionResult> Candidates(string? q, int page = 1, CancellationToken cancellationToken = default)
    {
        string search = (q ?? "").Trim();
        if (search.Length > 100 || page is < 1 or > 10000)
            return BadRequest(new
            {
                items = Array.Empty<object>(), more = false, success = false,
                message = "جست‌وجو یا شمارهٔ صفحه معتبر نیست."
            });
        var result = await data.ReadCandidatesAsync(search, page, cancellationToken);
        return Json(new
        {
            items = result.Items.Select(
                item =>
                {
                    return new { id = item.Id, name = item.Name, code = item.Code };
                }),
            more = result.More
        });
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Product(long id, int sortOrder, string operation,
        CancellationToken cancellationToken)
    {
        var result = await data.UpdateProductAsync(id, sortOrder, operation, cancellationToken);
        return MutationResponse(result, operation == "remove" ? "کالا از منتخب‌ها حذف شد." : "تغییر کالا ذخیره شد.");
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> ProductOrder(decimal[]? itemIds, int[]? sortOrders,
        CancellationToken cancellationToken)
    {
        if (itemIds is null || sortOrders is null)
            return MutationResponse(HomeCollectionMutationStatus.InvalidOperation, "ترتیب کالاها معتبر نیست.");
        var result = await data.UpdateProductsOrderAsync(itemIds, sortOrders, cancellationToken);
        return MutationResponse(result, "ترتیب همهٔ کالاهای منتخب ذخیره شد.");
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> AddCategories(long[]? categoryIds, CancellationToken cancellationToken)
    {
        if (categoryIds is null || categoryIds.Length is < 1 or > 50)
            return MutationResponse(HomeCollectionMutationStatus.InvalidCategory, "دسته‌های انتخاب‌شده معتبر نیستند.");
        var result = await data.AddCategoriesAsync(categoryIds, cancellationToken);
        return MutationResponse(result, "دسته‌های فیلتر اضافه شدند.");
    }

    [HttpPost, ValidateAntiForgeryToken]
    public async Task<IActionResult> Category(long id, int sortOrder, bool isActive, string operation,
        CancellationToken cancellationToken)
    {
        var result = await data.UpdateCategoryAsync(id, sortOrder, isActive, operation, cancellationToken);
        return MutationResponse(result,
            operation == "remove" ? "دسته و کالاهای منتخب آن از صفحهٔ اصلی حذف شدند." : "تنظیم دسته ذخیره شد.");
    }

    private IActionResult MutationResponse(HomeCollectionMutationStatus result, string message)
    {
        bool ajax = string.Equals(Request.Headers.XRequestedWith, "XMLHttpRequest", StringComparison.OrdinalIgnoreCase);
        if (result != HomeCollectionMutationStatus.Saved)
        {
            string error = result switch
            {
                HomeCollectionMutationStatus.NotFound => "مورد در فهرست پیدا نشد.",
                HomeCollectionMutationStatus.InvalidCategory => "دسته‌های انتخاب‌شده معتبر نیستند.",
                HomeCollectionMutationStatus.InvalidProduct =>
                    "کالاهای انتخاب‌شده معتبر نیستند یا با دسته‌های فیلتر تطبیق ندارند.",
                HomeCollectionMutationStatus.SortOrderLimit => "امکان اختصاص ترتیب بیشتر وجود ندارد.",
                _ => "ذخیرهٔ تغییر انجام نشد. اطلاعات را بررسی کنید."
            };
            if (ajax)
                return StatusCode(
                    result == HomeCollectionMutationStatus.NotFound
                        ? StatusCodes.Status404NotFound
                        : StatusCodes.Status400BadRequest, new { success = false, message = error });
            return result == HomeCollectionMutationStatus.NotFound ? NotFound() : BadRequest(error);
        }

        if (ajax) return Json(new { success = true, message });
        TempData["HomeCollectionMessage"] = message;
        return RedirectToAction(nameof(Index));
    }
}

public sealed record HomeCollectionProduct(
    decimal Id,
    decimal ProductId,
    string Name,
    string Category,
    string Code,
    int SortOrder,
    bool IsStoreEnabled);

public sealed record HomeCollectionCategory(long Id, string Name, int ProductCount);

public sealed record HomeCollectionTab(
    long Id,
    long CategoryId,
    string Name,
    int SortOrder,
    bool IsActive,
    bool CategoryActive,
    int ProductCount);

public sealed record HomeCollectionModel(
    List<HomeCollectionProduct> Products,
    List<HomeCollectionTab> Tabs,
    List<HomeCollectionCategory> Categories,
    bool TabsReady);
