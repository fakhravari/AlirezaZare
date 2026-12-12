using Shop.Data.Application.Store.Models;
using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Admin.Areas.Store.Controllers.Api;

[Area("Store")]
[ApiController]
[Route("api/admin/store/catalog-features")]
public sealed class StoreCatalogFeaturesApiController(IStoreCatalogFeaturesAdminData featureData) : ControllerBase
{
    [HttpGet("kinds")]
    public async Task<IActionResult> Kinds(CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        return Ok(await featureData.ReadKindsAsync(cancellationToken));
    }

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        return Ok(await featureData.ReadFeaturesAsync(cancellationToken));
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Create([FromBody] FeatureInput input, CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        string name = (input.Name ?? "").Trim();
        var kind = (await featureData.ReadKindsAsync(cancellationToken)).SingleOrDefault(item => item.Id == input.Kind);
        if (kind is null || name.Length < 1 || name.Length > kind.MaxFeatureNameLength)
            return BadRequest(new { title = "نام و نوع ویژگی معتبر نیست." });
        string iconClass = (input.IconClass ?? "bi-sliders").Trim();
        if (!IsValidIconClass(iconClass)) return BadRequest(new { title = "کلاس آیکن معتبر نیست." });
        var result = await featureData.CreateFeatureAsync(name, input.Kind, iconClass, cancellationToken);
        if (result.Status == CatalogFeatureMutationStatus.Duplicate)
            return Conflict(new { title = "ثبت ویژگی انجام نشد؛ نام تکراری را بررسی کنید." });
        return Ok(new { result.Id, result.Name, result.Kind });
    }

    [HttpPut("{id:long}/icon")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> UpdateIcon(long id, [FromBody] FeatureIconInput input,
        CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        string iconClass = (input.IconClass ?? "").Trim();
        if (!IsValidIconClass(iconClass) || (input.FilterColumns.HasValue && input.FilterColumns is not (1 or 2))) return BadRequest(new { title = "آیکن یا تعداد ستون فیلتر معتبر نیست." });
        if (!await featureData.UpdateFeatureIconAsync(id, iconClass, input.FilterColumns, cancellationToken)) return NotFound();
        return Ok(new { message = "آیکن ویژگی ذخیره شد." });
    }

    [HttpPost("{id:long}/values")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> CreateValue(long id, [FromBody] FeatureValueInput input,
        CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        string name = (input.Name ?? "").Trim();
        if (name.Length is < 1 or > 300) return BadRequest(new { title = "نام مقدار معتبر نیست." });
        var result = await featureData.CreateValueAsync(id, name, input.ValueKey, input.NameEn, input.HexCode,
            cancellationToken);
        return result.Status switch
        {
            CatalogFeatureValueMutationStatus.NotFound => NotFound(),
            CatalogFeatureValueMutationStatus.TooLong => BadRequest(new
                { title = "مقدار تنوع قیمتی نباید بیش از ۱۰۰ نویسه باشد." }),
            CatalogFeatureValueMutationStatus.InvalidMetadata => BadRequest(new
                { title = "برای مقدار رنگ، کلید انگلیسی، نام انگلیسی و کد HEX معتبر لازم است." }),
            CatalogFeatureValueMutationStatus.Duplicate => Conflict(new
                { title = "ثبت مقدار انجام نشد؛ مقدار تکراری را بررسی کنید." }),
            _ => Ok(new { result.Id, result.Name })
        };
    }

    [HttpPut("{id:long}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Rename(long id, [FromBody] FeatureValueInput input,
        CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        string name = (input.Name ?? "").Trim();
        var result = await featureData.RenameFeatureAsync(id, name, cancellationToken);
        return result switch
        {
            CatalogFeatureRenameStatus.NotFound => NotFound(),
            CatalogFeatureRenameStatus.InvalidName => BadRequest(new { title = "نام ویژگی معتبر نیست." }),
            CatalogFeatureRenameStatus.InvalidMetadata => BadRequest(new { title = "نام ریشهٔ ویژگی رنگ ثابت است." }),
            CatalogFeatureRenameStatus.Duplicate => Conflict(new { title = "نام ویژگی تکراری است." }),
            _ => Ok(new { message = "نام ویژگی ذخیره شد." })
        };
    }

    [HttpPut("{id:long}/values/{valueId:long}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> RenameValue(long id, long valueId, [FromBody] FeatureValueInput input,
        CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        string name = (input.Name ?? "").Trim();
        var result = await featureData.RenameValueAsync(id, valueId, name, input.ValueKey, input.NameEn,
            input.HexCode, cancellationToken);
        return result switch
        {
            CatalogFeatureRenameStatus.NotFound => NotFound(),
            CatalogFeatureRenameStatus.InvalidName => BadRequest(new { title = "نام مقدار معتبر نیست." }),
            CatalogFeatureRenameStatus.InvalidMetadata => BadRequest(new
                { title = "برای مقدار رنگ، کلید انگلیسی، نام انگلیسی و کد HEX معتبر لازم است." }),
            CatalogFeatureRenameStatus.Duplicate => Conflict(new { title = "نام مقدار تکراری است." }),
            _ => Ok(new { message = "نام مقدار ذخیره شد." })
        };
    }

    [HttpDelete("{id:long}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(long id, CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        var result = await featureData.DeleteFeatureAsync(id, cancellationToken);
        return result switch
        {
            CatalogFeatureDeleteStatus.NotFound => NotFound(),
            CatalogFeatureDeleteStatus.InUse => Conflict(new
                { title = "این ویژگی به دسته، کالا یا تنوع کالا متصل است و قابل حذف نیست." }),
            _ => Ok(new { message = "ویژگی و مقدارهای تعریف‌شدهٔ استفاده‌نشده حذف شدند." })
        };
    }

    [HttpDelete("{id:long}/values/{valueId:long}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteValue(long id, long valueId, CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        var result = await featureData.DeleteValueAsync(id, valueId, cancellationToken);
        return result switch
        {
            CatalogFeatureDeleteStatus.NotFound => NotFound(),
            CatalogFeatureDeleteStatus.InUse => Conflict(new
                { title = "این مقدار به کالا یا تنوعی اختصاص داده شده و قابل حذف نیست." }),
            _ => Ok(new { message = "مقدار استفاده‌نشده حذف شد." })
        };
    }

    [HttpGet("categories/{key}")]
    public async Task<IActionResult> Category(string key, CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        var result = await featureData.ReadCategoryFeaturesAsync(key, cancellationToken);
        if (result is null || !result.ValidHierarchy) return NotFound();
        return Ok(new
        {
            direct = result.Direct, inherited = result.Inherited, filterSettings = result.FilterSettings,
            inheritedFilterSettings = result.InheritedFilterSettings
        });
    }

    [HttpPut("categories/{key}/filters")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveCategoryFilters(string key,
        [FromBody] CategoryFeatureFilterSettingsInput input, CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        var settings = input.Settings ?? [];
        if (settings.Length > 500 || settings.Any(x => x.FeatureId < 1)) return BadRequest();
        var result = await featureData.SaveCategoryFilterSettingsAsync(key, settings, cancellationToken);
        return result switch
        {
            SaveCategoryFeaturesStatus.NotFound or SaveCategoryFeaturesStatus.InvalidHierarchy => NotFound(),
            SaveCategoryFeaturesStatus.InvalidFeatures => BadRequest(new
                { title = "ویژگی فیلتر برای این دسته معتبر نیست." }),
            _ => Ok(new { message = "تنظیم نمایش فیلترهای دسته ذخیره شد." })
        };
    }

    [HttpPut("categories/{key}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveCategory(string key, [FromBody] CategoryFeaturesInput input,
        CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        long[] ids = (input.FeatureIds ?? []).Distinct().ToArray();
        if (ids.Length > 500 || ids.Any(x => { return x < 1; })) return BadRequest();
        var result = await featureData.SaveCategoryFeaturesAsync(key, ids, cancellationToken);
        return result switch
        {
            SaveCategoryFeaturesStatus.NotFound => NotFound(),
            SaveCategoryFeaturesStatus.InvalidHierarchy => NotFound(),
            SaveCategoryFeaturesStatus.InvalidFeatures => BadRequest(new
                { title = "یک یا چند ویژگی انتخاب‌شده معتبر یا فعال نیست." }),
            SaveCategoryFeaturesStatus.InUse => Conflict(new
                { title = "این ویژگی در کالایی استفاده شده و حذف تخصیص آن نیازمند بررسی وابستگی‌هاست." }),
            _ => Ok(new { message = "ویژگی‌های دسته ذخیره شدند." })
        };
    }

    [HttpGet("products/{productId:long}")]
    public async Task<IActionResult> Product(long productId, CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        var result = await featureData.ReadProductFeaturesAsync(productId, cancellationToken);
        if (!result.Exists) return NotFound();
        if (!result.ValidHierarchy) return Conflict(new { title = "ساختار دستهٔ کالا معتبر نیست." });
        return Ok(new { featureIds = result.FeatureIds, selections = result.Selections });
    }

    [HttpPut("products/{productId:long}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SaveProduct(long productId, [FromBody] ProductFeaturesInput input,
        CancellationToken cancellationToken)
    {
        if (!CanManageFeatures()) return Forbid();
        var selections = input.Selections ?? [];
        if (selections.Length > 500 ||
            selections.Any(x => { return x.FeatureId < 1 || x.ValueId < 1; }) ||
            selections.Select(x => { return (x.FeatureId, x.ValueId); }).Distinct().Count() != selections.Length)
            return BadRequest();
        var dataSelections = selections
            .Select(x => { return new ProductFeatureSelectionData(x.FeatureId, x.ValueId); }).ToArray();
        var result = await featureData.SaveProductFeaturesAsync(productId, dataSelections, cancellationToken);
        return result switch
        {
            SaveProductFeaturesStatus.NotFound => NotFound(),
            SaveProductFeaturesStatus.InvalidHierarchy => Conflict(new { title = "ساختار دستهٔ کالا معتبر نیست." }),
            SaveProductFeaturesStatus.InvalidSelections => BadRequest(new
                { title = "ویژگی یا مقدار انتخاب‌شده برای دستهٔ کالا معتبر نیست." }),
            _ => Ok(new { message = "ویژگی‌های کالا ذخیره شدند." })
        };
    }

    private bool CanManageFeatures()
    {
        return User.IsInRole("system.full-access") || User.HasClaim("admin_permission", "Store:Catalog:Attributes");
    }

    private static bool IsValidIconClass(string iconClass) => iconClass.Length <= 100 &&
                                                              System.Text.RegularExpressions.Regex.IsMatch(iconClass,
                                                                  "^bi-[a-z0-9]+(?:-[a-z0-9]+)*$");
}

public sealed record FeatureInput(string? Name, byte Kind, string? IconClass);

public sealed record FeatureIconInput(string? IconClass, byte? FilterColumns);

public sealed record FeatureValueInput(string? Name, string? ValueKey, string? NameEn, string? HexCode);

public sealed record CategoryFeaturesInput(long[]? FeatureIds);

public sealed record CategoryFeatureFilterSettingsInput(CategoryFeatureFilterSettingData[]? Settings);

public sealed record ProductFeatureSelection(long FeatureId, long ValueId);

public sealed record ProductFeaturesInput(ProductFeatureSelection[]? Selections);
