namespace Shop.Data.Application.Store.Models;

public sealed record PaymentGatewayRequestResult(bool Available, string? GatewayReference, Uri? RedirectUri);
