namespace Shop.Data.Application.Store.Models;

public sealed record CustomerAdminDetails(
    CustomerAdminRow Customer,
    string? Password,
    string AddressesJson,
    string OrdersJson,
    string FeedbackJson,
    string CartJson,
    int FavoriteCount,
    int PriceAlertCount,
    int ArticleInteractionCount);
