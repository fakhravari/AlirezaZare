namespace Shop.Data.Application.Store.Models;

public sealed record AdminAccountMessageData(
    long Id,
    string Title,
    string Category,
    string Body,
    bool IsRead,
    DateTime CreatedAtUtc,
    decimal ProfileId,
    string Email,
    string FirstName,
    string LastName);
