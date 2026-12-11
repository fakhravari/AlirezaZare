namespace Shop.Data.Application.Store.Models;

public sealed record ProductFeedbackAdminItem(
    decimal Id,
    decimal IdProduct,
    string ProductKey,
    string ProductName,
    string DisplayName,
    string Text,
    byte? Rating,
    int StatusId,
    string StatusName,
    string? AdminReply,
    DateTime CreatedAtUtc,
    DateTime? RepliedAtUtc);
