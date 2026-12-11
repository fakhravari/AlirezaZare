namespace Shop.Data.Application.Store.Models;

public sealed record PaymentGatewayVerification(
    bool Verified,
    decimal AmountToman,
    string? GatewayReference,
    string? ReceiptReference,
    DateTimeOffset? PaidAtUtc,
    bool DefinitivelyFailed = false);
