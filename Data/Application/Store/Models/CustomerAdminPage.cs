namespace Shop.Data.Application.Store.Models;

public sealed record CustomerAdminPage(IReadOnlyList<CustomerAdminRow> Items, int Total);
