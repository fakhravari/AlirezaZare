namespace Shop.Data.Application.Store.Models;

public sealed record StoreSliderData(
    long Id,
    string Title,
    string Url,
    string ImagePath,
    bool ShowOnMobile,
    bool ShowOnDesktop,
    bool IsActive);
