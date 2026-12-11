using Shop.Data.Application.Account.Models.Enums;

namespace Shop.Data.Application.Account.Models;

public sealed record CheckoutResult(CheckoutStatus Status, object? Body)
{
    public static CheckoutResult Ok(object? body)
    {
        return new(CheckoutStatus.Ok, body);
    }

    public static CheckoutResult BadRequest(object? body)
    {
        return new(CheckoutStatus.BadRequest, body);
    }

    public static CheckoutResult NotFound(object? body)
    {
        return new(CheckoutStatus.NotFound, body);
    }

    public static CheckoutResult Conflict(object? body)
    {
        return new(CheckoutStatus.Conflict, body);
    }
}
