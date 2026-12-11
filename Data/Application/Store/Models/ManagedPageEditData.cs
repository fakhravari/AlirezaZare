namespace Shop.Data.Application.Store.Models;

public sealed record ManagedPageEditData(
    string Title,
    string Description,
    bool Published,
    IReadOnlyList<ManagedPageSectionEditData> Sections);
