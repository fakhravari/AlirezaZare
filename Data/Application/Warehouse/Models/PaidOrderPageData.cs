namespace Shop.Data.Application.Warehouse.Models;

public sealed record PaidOrderPageData(IReadOnlyList<PaidOrderData> Items, int Total, int Page, int PageSize);
