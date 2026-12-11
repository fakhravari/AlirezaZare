namespace Shop.Data.Application.Store.Models;

public sealed record StoreFaqRow(string Question, string Answer, string? LinkText, string? LinkUrl, int SortOrder);
