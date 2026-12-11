namespace Shop.Data.Application.Store.Models;

public sealed record ManagedPageSectionData(long Id, string SectionKey, string? Heading, string? Body, int SortOrder);
