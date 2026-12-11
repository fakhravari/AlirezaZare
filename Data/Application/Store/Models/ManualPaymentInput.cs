namespace Shop.Data.Application.Store.Models;

public sealed record ManualPaymentInput(
    long IdBank,
    string? IdRef,
    string? IdTransaction,
    decimal Amount,
    DateTimeOffset PaidAt);
