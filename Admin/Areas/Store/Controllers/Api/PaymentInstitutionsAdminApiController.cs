using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Store;
using Shop.Data.Application.Store.Contracts;
using Shop.Admin.Infrastructure;

namespace Shop.Admin.Areas.Store.Controllers.Api;

[Area("Store")]
[ApiController]
[Authorize(Roles = "system.full-access")]
[Route("api/admin/store/payment-institutions")]
public sealed class PaymentInstitutionsAdminApiController(IStorePublicPageData pageData, IMediaCdnBaseUrlProvider mediaCdn, IStoreCatalogAdminData catalogData)
    : AdminOperationController
{
    [HttpGet]
    public async Task<IActionResult> List(CancellationToken cancellationToken)
    {
        var rows = await pageData.ReadPaymentInstitutionAdminRowsAsync(cancellationToken);
        string cdn = await mediaCdn.GetBaseUrlAsync(cancellationToken);
        var items = rows.Select(delegate (global::Shop.Data.Application.Store.Contracts.PaymentInstitutionAdminData x)
        {
            return new PaymentInstitutionRow(x.Id, x.Code, x.Name, x.LogoPath, x.LogoPath is null ? null : ContentCdn.ToUrl(x.LogoPath, cdn), x.IsActive);
        }).ToArray();

        return Ok(new { total = items.Length, page = 1, pageSize = items.Length, items });
    }

    [HttpPost]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Create([FromBody] PaymentInstitutionInput input, CancellationToken cancellationToken)
        => Respond(await catalogData.SavePaymentInstitution(null, input, cancellationToken));

    [HttpPut("{id:long}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Update(long id, [FromBody] PaymentInstitutionInput input, CancellationToken cancellationToken)
        => Respond(await catalogData.SavePaymentInstitution(id, input, cancellationToken));

    public sealed record PaymentInstitutionRow(
        long Id,
        string Code,
        string NameFa,
        string? LogoPath,
        string? LogoUrl,
        bool IsActive);
}
