namespace Shop.Data.Application.Store.Models;

public sealed record HomeTestimonialAdminRow(
    long Id,
    decimal IdProduct,
    string DisplayName,
    string FeedbackText,
    byte Rating,
    DateTime CreatedAtUtc,
    string ProductName,
    string ProductKey,
    bool IsActive,
    int SortOrder,
    string? ImagePath);
