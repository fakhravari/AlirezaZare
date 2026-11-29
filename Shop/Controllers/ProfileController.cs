using Shop.Models;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;
using Shop.Data.Application.Store.Contracts;

namespace Shop.Controllers;

[Route("Profile")]
public sealed class ProfileController(Shop.Services.IProfilePageDataSource accountDataSource, IStorePublicPageData pageData)
    : PageController
{
    [HttpGet("/account")]
    public IActionResult LegacyAccount()
    {
        return RedirectToAction(nameof(Index));
    }

    [HttpGet("")]
    public Task<IActionResult> Index()
    {
        return ProfilePage("profile", "پروفایل من",
        "جزئیات پروفایل، نشانی‌ها و کالاهای ذخیره‌شده را مدیریت کنید.", "bi-person");
    }

    [HttpGet("Edit")]
    public IActionResult Edit()
    {
        return RedirectToAction(nameof(Index));
    }

    [HttpGet("Orders")]
    public Task<IActionResult> Orders()
    {
        return ProfilePage("orders", "سفارش‌های من",
        "وضعیت سفارش‌ها و سوابق خریدتان را یک‌جا دنبال کنید.", "bi-bag-check");
    }

    [HttpGet("Addresses")]
    public Task<IActionResult> Addresses()
    {
        return ProfilePage("addresses", "آدرس‌های من",
        "نشانی‌های تحویل را مدیریت کنید تا خرید بعدی ساده‌تر باشد.", "bi-geo-alt");
    }

    [HttpGet("Favorites")]
    public Task<IActionResult> Favorites()
    {
        return ProfilePage("favorites", "علاقه‌مندی‌ها",
        "محصول‌های ذخیره‌شده را مرور کنید و برای خرید مقایسه‌شان کنید.", "bi-heart");
    }

    [HttpGet("Coupons")]
    public Task<IActionResult> Coupons()
    {
        return ProfilePage("coupons", "کدهای تخفیف من",
        "وضعیت کدها، تعداد استفاده و فاکتورهای مرتبط را ببینید.", "bi-ticket-perforated");
    }

    [HttpGet("PriceAlerts")]
    public Task<IActionResult> PriceAlerts()
    {
        return ProfilePage("pricealerts", "به من اطلاع بده",
        "پیگیری‌های قیمت و موجودی کالاهای منتخب را مدیریت کنید.", "bi-bell");
    }

    [HttpGet("Messages")]
    public Task<IActionResult> Messages()
    {
        return ProfilePage("messages", "پیام‌ها",
        "پیام‌ها و اطلاعیه‌های ارسال‌شده از طرف فروشگاه را بخوانید.", "bi-envelope");
    }

    private async Task<IActionResult> ProfilePage(string section, string title, string description, string icon)
    {
        ProfileCouponViewModel[] coupons = [];
        if (section != "orders")
        {
            var account = await accountDataSource.ReadAsync(HttpContext.RequestAborted);
            long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out long profileId);
            var assignedCoupons = profileId > 0
                ? await pageData.ReadAssignedCouponsAsync(profileId, HttpContext.RequestAborted)
                : [];
            var ordersById = account.Orders.ToDictionary(delegate (global::Shop.Models.AccountOrder order) { return order.Id; }, StringComparer.Ordinal);
            DateOnly today = DateOnly.FromDateTime(DateTime.UtcNow);
            var accountCoupons = account.Coupons.Concat(assignedCoupons.Select(delegate (global::Shop.Data.Application.Store.Contracts.AssignedCouponData coupon)
            {
                return new Shop.Models.AccountCoupon(coupon.Id, coupon.Code, coupon.DiscountPercent, coupon.Enabled,
                    coupon.ExpiresOn, coupon.UsageLimit, Array.Empty<string>());
            }));
            coupons = accountCoupons.Select(delegate (global::Shop.Models.AccountCoupon coupon)
            {
                return new ProfileCouponViewModel(
                coupon.Id,
                coupon.Code,
                coupon.DiscountPercent,
                coupon.UsageLimit,
                coupon.IsActive(today),
                AccountDisplay.Date(coupon.ExpiresOn),
                coupon.OrderIds.Where(ordersById.ContainsKey).Select(delegate (string id) { return ordersById[id]; }).Select(delegate (global::Shop.Models.AccountOrder order)
                {
                    return new ProfileCouponUseViewModel(
                            order.Number,
                            order.DateLabel,
                            order.OrderedOn.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture));
                })
                    .ToArray());
            }).ToArray();
        }

        var genders = (await pageData.ReadProfileGendersAsync(HttpContext.RequestAborted))
            .Select(delegate (global::Shop.Data.Application.Store.Contracts.ProfileGenderData gender) { return new ProfileGenderOption(gender.Id, gender.Code, gender.Name); }).ToArray();
        PageModel<ProfilePageViewModel> model = new(
            new ProfilePageViewModel(section, title, description, icon, Array.Empty<AccountOrder>(), coupons, genders),
            new SeoModel($"{title} | ندا اولیائی", description, Robots: "noindex, nofollow"),
            "~/Views/Profile/Index.cshtml");

        return await PageAsync(model);
    }
}
