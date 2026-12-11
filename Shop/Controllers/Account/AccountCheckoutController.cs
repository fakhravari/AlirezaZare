using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Account.Contracts;
using Shop.Data.Application.Account.Models;
using Shop.Data.Application.Account.Models.Enums;

namespace Shop.Controllers.Account;

[ApiController]
[Authorize(AuthenticationSchemes = "ShopCookie")]
[Route("api/account")]
public sealed class AccountCheckoutController(IAccountCheckoutData checkoutService) : ControllerBase
{
    [HttpPost("coupon/quote")]
    public async Task<IActionResult> QuoteCoupon([FromBody] CouponRequest request, CancellationToken cancellationToken)
    {
        return ToActionResult(await checkoutService.QuoteCouponAsync(ProfileId, request.Code, cancellationToken));
    }

    [HttpPost("checkout")]
    public async Task<IActionResult> Checkout([FromBody] CheckoutRequest request, CancellationToken cancellationToken)
    {
        if (!request.IdRequest.HasValue || request.Items is null || request.Items.Any(line => line is null))
            return BadRequest(new { code = "invalid-checkout-request" });
        var items = request.Items?.Select(line => new AccountCartLineData(line.ProductId, line.SalesPlanId,
            line.VariantId, line.Quantity, line.AccessoryIds ?? [])).ToArray();
        return ToActionResult(await checkoutService.CheckoutAsync(ProfileId, request.AddressId, request.PaymentMethod,
            request.CouponCode, cancellationToken, request.IdRequest, items));
    }

    private long ProfileId
    {
        get { return long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0; }
    }

    private IActionResult ToActionResult(CheckoutResult result)
    {
        return result.Status switch
        {
            CheckoutStatus.Ok => Ok(result.Body),
            CheckoutStatus.BadRequest => BadRequest(result.Body),
            CheckoutStatus.NotFound => NotFound(result.Body),
            CheckoutStatus.Conflict => Conflict(result.Body),
            _ => StatusCode(StatusCodes.Status500InternalServerError)
        };
    }
}
