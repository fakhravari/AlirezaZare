namespace Shop.Data.Application.Account.Models;

public sealed record AccountMessageData(long Id, string Title, string Category, string Body, bool Unread, DateTime CreatedAtUtc);
