using Shop.Data.Application.Store.Models;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Infrastructure.Payments;
using Shop.Services;

namespace Shop.Controllers;

[ApiController]
[Route("api/payment")]
[ResponseCache(NoStore = true, Location = ResponseCacheLocation.None)]
public sealed class PaymentController(PaymentService payments, IAntiforgery antiforgery) : ControllerBase
{
    [HttpGet("token")]
    [Authorize(AuthenticationSchemes = "ShopCookie")]
    public IActionResult Token()
    {
        return Ok(new { token = antiforgery.GetAndStoreTokens(HttpContext).RequestToken });
    }

    [HttpPost("orders/{orderId:long}/start")]
    [Authorize(AuthenticationSchemes = "ShopCookie")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Start(long orderId, [FromBody] PaymentStartRequest request, CancellationToken ct)
    {
        long profileId = long.TryParse(User.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : 0;
        PaymentStartResult result = await payments.StartAsync(orderId, profileId, request.IdRequest, ct);

        return result.Status switch
        {
            "redirect" => Ok(new { redirectUrl = result.RedirectUri!.AbsoluteUri }),
            "not-found" => NotFound(),
            "invalid-request" => BadRequest(new { code = result.Status }),
            "coupon-limit-reached" => Conflict(new
            {
                code = result.Status,
                message = "ظرفیت کد تخفیف تکمیل شده است. برای بررسی سفارش با پشتیبانی تماس بگیرید."
            }),
            "coupon-unavailable" => Conflict(new
            {
                code = result.Status,
                message = "کد تخفیف دیگر برای این سفارش معتبر نیست. برای بررسی سفارش با پشتیبانی تماس بگیرید."
            }),
            "amount-mismatch" => Conflict(new
            {
                code = result.Status,
                message = "مبلغ اقلام این سفارش با مبلغ فاکتور یکسان نیست. لطفاً با پشتیبانی تماس بگیرید."
            }),
            "invalid-order" or "already-started" => Conflict(new { code = result.Status }),
            _ => StatusCode(StatusCodes.Status503ServiceUnavailable,
                new
                {
                    code = result.Status, message = "درگاه پرداخت در دسترس نیست؛ سفارش در انتظار پرداخت باقی مانده است."
                })
        };
    }

    public sealed record PaymentStartRequest(Guid IdRequest);

    [AllowAnonymous]
    [HttpGet("callback/{attemptId:decimal}")]
    public async Task<IActionResult> Callback(decimal attemptId, CancellationToken ct)
    {
        IReadOnlyDictionary<string, IReadOnlyList<string>> callback = Request.Query.ToDictionary(
            item =>
            {
                return item.Key;
            },
            item =>
            {
                return (IReadOnlyList<string>)item.Value.Select(value =>
                {
                    return value ?? string.Empty;
                }).ToArray();
            },
            StringComparer.OrdinalIgnoreCase);
        string result = await payments.VerifyAsync(attemptId, callback, ct);

        return result switch
        {
            "verified" => Ok(new { status = result }),
            "not-found" => NotFound(),
            "precheck-coupon-limit-reached" => Conflict(new
            {
                status = result,
                message =
                    "ظرفیت کد تخفیف تکمیل شده و پرداخت تأیید نشده است. اگر وجه از حساب شما کسر شده، برای بررسی با پشتیبانی تماس بگیرید."
            }),
            "precheck-coupon-unavailable" => Conflict(new
            {
                status = result,
                message =
                    "کد تخفیف دیگر برای این سفارش معتبر نیست و پرداخت تأیید نشده است. اگر وجه از حساب شما کسر شده، برای بررسی با پشتیبانی تماس بگیرید."
            }),
            "precheck-stock-unavailable" => Conflict(new
            {
                status = result,
                message =
                    "موجودی یا تنظیمات انبار سفارش تغییر کرده و پرداخت تأیید نشده است. اگر وجه از حساب شما کسر شده، برای بررسی با پشتیبانی تماس بگیرید."
            }),
            "coupon-review-required" => Conflict(new
            {
                status = result, message = "پرداخت ثبت شد، اما سفارش نیاز به بررسی دارد. لطفاً با پشتیبانی تماس بگیرید."
            }),
            "order-conflict" or "not-ready" => Conflict(new
            {
                status = result,
                message = "پرداخت تأیید نشده است. اگر وجه از حساب شما کسر شده، برای بررسی با پشتیبانی تماس بگیرید."
            }),
            "failed" => Conflict(new { status = result }),
            _ => StatusCode(StatusCodes.Status503ServiceUnavailable, new { status = result })
        };
    }
}
