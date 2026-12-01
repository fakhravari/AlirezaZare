using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Store.Contracts;

namespace Shop.Admin.Areas.Store.Controllers.Api;

[ApiController]
[Authorize(Roles = "system.full-access")]
[Route("api/admin/store/magazine")]
public sealed class StoreMagazineAdminApiController(IStoreMagazineAdminData data) : ControllerBase
{
    [HttpGet("references")]
    public async Task<IActionResult> References(CancellationToken ct)
    {
        return Ok(await data.ReadReferencesAsync(ct));
    }

    [HttpPost("references/{kind}"), ValidateAntiForgeryToken]
    public async Task<IActionResult> AddReference(string kind, [FromBody] ReferenceInput input, CancellationToken ct)
    {
        if (!ValidReferenceKind(kind) || string.IsNullOrWhiteSpace(input.Value) || input.Value.Trim().Length > ReferenceLimit(kind))
            return BadRequest(new { title = "نوع مرجع یا مقدار واردشده معتبر نیست." });
        var result = await data.AddReferenceAsync(kind, input.Value.Trim(), input.ArticleId, ct);
        return result switch
        {
            MagazineReferenceAddResult.AddedAndLinked => Ok(new { message = "مقدار مرجع به مقاله متصل شد." }),
            MagazineReferenceAddResult.ArticleNotFound => NotFound(new { title = "مقالهٔ انتخاب‌شده پیدا نشد." }),
            _ => BadRequest(new { title = "نوع مرجع معتبر نیست." })
        };
    }

    [HttpDelete("references/{kind}/{value}"), ValidateAntiForgeryToken]
    public async Task<IActionResult> DeleteReference(string kind, string value, CancellationToken ct)
    {
        var result = await data.DeleteReferenceAsync(kind, value, ct);
        return result switch
        {
            MagazineReferenceDeleteResult.Deleted => Ok(new { message = "مقدار مرجع حذف شد." }),
            MagazineReferenceDeleteResult.NotFound => NotFound(),
            MagazineReferenceDeleteResult.InUse => Conflict(new { title = "این مقدار به مقاله متصل است و قابل حذف نیست." }),
            _ => BadRequest(new { title = "نوع مرجع معتبر نیست." })
        };
    }

    [HttpGet]
    public async Task<IActionResult> List(CancellationToken ct)
    {
        return Ok((await data.ReadArticlesAsync(ct)).Select(delegate (global::Shop.Data.Application.Store.Contracts.MagazineArticleListData article)
        {
            return new { article.Id, article.ArticleKey, article.Title, article.Category, article.IsPublished, Count = article.SectionCount };
        }));
    }

    [HttpGet("{id:long}")]
    public async Task<IActionResult> Get(long id, CancellationToken ct)
    {
        var article = await data.ReadArticleAsync(id, ct);

        return article is null
            ? NotFound()
            : Ok(new ArticleInput(article.ArticleKey, article.Category, article.Title, article.Summary,
                article.Author,
                article.Kicker, article.Branch, article.Topic, article.Area,
                article.HeroImagePath, article.ContentImagePath,
                article.ReadTimeMinutes, article.ReadTimeText, article.Lead, article.Conclusion, article.IsPublished,
                article.Sections.Select(delegate (global::Shop.Data.Application.Store.Contracts.MagazineArticleSectionData s) { return new SectionInput(s.Heading, s.Body); }).ToList()));
    }

    [HttpPost, ValidateAntiForgeryToken]
    public Task<IActionResult> Create([FromBody] ArticleInput input, CancellationToken ct)
    {
        return Save(null, input, ct);
    }

    [HttpPut("{id:long}"), ValidateAntiForgeryToken]
    public Task<IActionResult> Update(long id, [FromBody] ArticleInput input, CancellationToken ct)
    {
        return Save(id, input, ct);
    }

    private async Task<IActionResult> Save(long? id, ArticleInput input, CancellationToken ct)
    {
        string key = input.ArticleKey?.Trim().ToLowerInvariant() ?? "";
        if (!Regex.IsMatch(key, "^[a-z0-9]+(?:-[a-z0-9]+)*$") || key.Length > 150 ||
            string.IsNullOrWhiteSpace(input.Title) || input.Title.Trim().Length > 300 ||
            string.IsNullOrWhiteSpace(input.Category) || input.Category.Trim().Length > 150 ||
            string.IsNullOrWhiteSpace(input.Summary) || input.Summary.Trim().Length > 1500 ||
            (input.Author?.Length ?? 0) > 200 || (input.Kicker?.Length ?? 0) > 300 ||
            (input.HeroImagePath?.Length ?? 0) > 1000 || (input.ContentImagePath?.Length ?? 0) > 1000 ||
            input.ReadTimeMinutes is < 1 or > 180 || (input.Sections?.Count ?? 0) > 40 ||
            (input.Sections ?? []).Any(delegate (global::Shop.Admin.Areas.Store.Controllers.Api.StoreMagazineAdminApiController.SectionInput s)
            {
                return string.IsNullOrWhiteSpace(s.Heading) || s.Heading.Trim().Length > 300 || string.IsNullOrWhiteSpace(s.Body);
            }))
            return BadRequest(new { title = "اطلاعات مقاله یا بخش‌های آن معتبر نیست." });

        if (string.IsNullOrWhiteSpace(input.Branch) || input.Branch.Trim().Length > 160 ||
            string.IsNullOrWhiteSpace(input.Topic) || input.Topic.Trim().Length > 240 ||
            string.IsNullOrWhiteSpace(input.Area) || input.Area.Trim().Length > 240)
            return BadRequest(new { title = "دسته، شاخه، موضوع و حوزهٔ مقاله را کامل و معتبر وارد کنید." });

        var update = new MagazineArticleUpdate(key, input.Category!.Trim(), input.Title.Trim(), input.Summary.Trim(),
            Clean(input.Author), Clean(input.Kicker), input.Branch.Trim(), input.Topic.Trim(), input.Area.Trim(),
            Clean(input.HeroImagePath), Clean(input.ContentImagePath), input.ReadTimeMinutes, Clean(input.ReadTimeText),
            Clean(input.Lead), Clean(input.Conclusion), input.IsPublished,
            (input.Sections ?? []).Select(delegate (global::Shop.Admin.Areas.Store.Controllers.Api.StoreMagazineAdminApiController.SectionInput section)
            {
                return new MagazineArticleSectionData(section.Heading.Trim(), section.Body.Trim());
            }).ToArray());
        var result = await data.SaveArticleAsync(id, update, ct);
        if (result.Kind == MagazineArticleSaveResultKind.DuplicateKey)
            return Conflict(new { title = "این نشانی مقاله قبلاً استفاده شده است." });
        if (result.Kind == MagazineArticleSaveResultKind.InvalidReference)
            return BadRequest(new { title = "دسته، شاخه، موضوع و حوزه را از مراجع تعریف‌شده انتخاب کنید." });
        if (result.Kind == MagazineArticleSaveResultKind.NotFound) return NotFound();
        return Ok(new { message = "مقاله ذخیره شد.", id = result.Id });
    }

    [HttpDelete("{id:long}"), ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(long id, CancellationToken ct)
    {
        var result = await data.DeleteArticleAsync(id, ct);
        if (result == MagazineArticleDeleteResult.NotFound) return NotFound();
        if (result == MagazineArticleDeleteResult.HasInteractions)
            return Conflict(new { title = "برای مقاله تعامل کاربر ثبت شده است؛ ابتدا انتشار آن را غیرفعال کنید." });
        return Ok(new { message = "مقاله حذف شد." });
    }

    private static string? Clean(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }

    private static bool ValidReferenceKind(string kind)
    {
        return kind is "category" or "branch" or "topic" or "area";
    }

    private static int ReferenceLimit(string kind)
    {
        switch (kind)
        {
            case "category":
                return 300;
            case "branch":
                return 160;
            default:
                return 240;
        }
    }

    public sealed record SectionInput(string Heading, string Body);
    public sealed record ReferenceInput(string? Value, decimal ArticleId);

    public sealed record ArticleInput(
        string? ArticleKey,
        string? Category,
        string? Title,
        string? Summary,
        string? Author,
        string? Kicker,
        string? Branch,
        string? Topic,
        string? Area,
        string? HeroImagePath,
        string? ContentImagePath,
        int? ReadTimeMinutes,
        string? ReadTimeText,
        string? Lead,
        string? Conclusion,
        bool IsPublished,
        List<SectionInput>? Sections);
}
