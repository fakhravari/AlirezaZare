namespace Shop.Data.Application.Store.Models;

public sealed record ManagedPageListRow(
    string PageKey,
    string RoutePath,
    string Title,
    bool Published,
    int SectionCount);
