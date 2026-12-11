namespace Shop.Data.Application.Account.Models;

public sealed record EmailCodeCreateResult(bool Created, string? Code, TimeSpan RetryAfter, int LifetimeMinutes);
