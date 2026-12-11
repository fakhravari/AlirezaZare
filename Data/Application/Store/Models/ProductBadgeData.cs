namespace Shop.Data.Application.Store.Models;

public sealed record ProductBadgeData(
    decimal Id,
    string Title,
    string BackgroundColor,
    string TextColor,
    string BorderColor,
    int ProductCount);
