namespace Shop.Data.Application.Store.Models;

public sealed record ProductBadgeResult(
    decimal Id,
    string Title,
    string BackgroundColor,
    string TextColor,
    string BorderColor);
