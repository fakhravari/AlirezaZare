namespace Shop.Data.Application.Store.Models;

public sealed record OrderListData(IReadOnlyList<OrderListRowData> Items, int Total);
