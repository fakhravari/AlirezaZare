namespace Shop.Data.Application.Store.Models;

public sealed record PaymentStartResult(string Status, Uri? RedirectUri = null);
