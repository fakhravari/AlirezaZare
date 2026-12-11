namespace Shop.Data.Application.Store.Models;

public sealed record ManagedPageSectionEditData(string SectionKey, string? Heading, string Body, bool Published);
