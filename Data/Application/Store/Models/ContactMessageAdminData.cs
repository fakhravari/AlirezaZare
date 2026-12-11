namespace Shop.Data.Application.Store.Models;

public sealed record ContactMessageAdminData(
    decimal Id,
    string Name,
    string Phone,
    string? Email,
    string SubjectKey,
    string Message,
    string Status,
    string StatusName,
    string? AdminReply,
    DateTime? RepliedAtUtc,
    DateTime? ReplyEmailSentAtUtc,
    DateTime CreatedAtUtc);
