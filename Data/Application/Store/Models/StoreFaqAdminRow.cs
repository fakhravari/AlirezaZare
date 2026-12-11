namespace Shop.Data.Application.Store.Models;

public sealed record StoreFaqAdminRow(
    long Id,
    string Question,
    string Answer,
    string? LinkText,
    string? LinkUrl,
    int SortOrder,
    bool Published);
