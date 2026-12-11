namespace Shop.Data.Application.Store.Models;

public sealed record StoreFaqAdminEdit(
    string Question,
    string Answer,
    string? LinkText,
    string? LinkUrl,
    int SortOrder,
    bool Published);
