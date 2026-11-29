using Shop.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Shop.Data.Application.Store.Contracts;

namespace Shop.Controllers;

public abstract class PageController : Controller
{
    protected async Task<IActionResult> PageAsync(PageModel model)
    {
        SiteIdentityOptions identity =
            HttpContext.RequestServices.GetRequiredService<IOptions<SiteIdentityOptions>>().Value;

        string StoreName(string value)
        {
            return value.Replace("فروشگاه برق و ابزار ندا اولیائی", identity.StoreName,
                StringComparison.Ordinal)
            .Replace("فروشگاه ندا اولیائی", identity.StoreName, StringComparison.Ordinal)
            .Replace("ندا اولیائی", identity.DisplayName, StringComparison.Ordinal);
        }

        model = model with
        {
            Seo = model.Seo with
            {
                Title = StoreName(model.Seo.Title),
                Description = StoreName(model.Seo.Description),
                SocialImageAlt = model.Seo.SocialImageAlt is null ? null : StoreName(model.Seo.SocialImageAlt)
            }
        };
        if (model.ContentKey is not null)
        {
            var pageData = HttpContext.RequestServices.GetRequiredService<IStorePublicPageData>();
            var page = await pageData.ReadPublishedPageAsync(model.ContentKey, HttpContext.RequestAborted);
            if (page is null) return NotFound();

            string title = StoreName(page.Title);
            string description = StoreName(page.Description ?? "");
            var managed = new ManagedPageContent(page.Id, page.PageKey, page.RoutePath, title, description,
                true,
                page.Sections
                    .Select(delegate (global::Shop.Data.Application.Store.Contracts.ManagedPageSectionData x) { return new ManagedPageSection(x.Id, x.SectionKey, x.Heading, x.Body, x.SortOrder, true); })
                    .ToArray());
            var crumbList = model.Seo.Breadcrumbs?.ToArray();
            if (crumbList is { Length: > 0 }) crumbList[^1] = crumbList[^1] with { Name = title };
            var breadcrumbs = crumbList;
            model = model with
            {
                Seo = model.Seo with
                {
                    Title = title + " | " + identity.DisplayName, Description = description,
                    Breadcrumbs = breadcrumbs
                },
                ManagedContent = managed
            };
            // Known content routes have dedicated views with their own theme and interactions.
            // Keep the generic renderer only as a fallback for future content keys.
            if (model.ContentKey is not ("faq" or "contact" or "about" or "shipping" or "warranty" or "tracking"
                or "privacy" or "terms" or "returns"))
                return View("~/Views/Shared/ManagedContentPage.cshtml", model);
        }

        ViewResult result = string.IsNullOrWhiteSpace(model.ViewName) ? View(model) : View(model.ViewName, model);

        return result;
    }
}
