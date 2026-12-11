namespace Shop.Data.Application.Store.Models;

public sealed record NewsletterSubscriberData(
    decimal Id,
    string Email,
    DateTime SubscribedAtUtc,
    DateTime? UnsubscribedAtUtc);
