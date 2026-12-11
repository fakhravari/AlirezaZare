namespace Shop.Data.Application.Store.Models;

public sealed record HomeTestimonialData(
    string DisplayName,
    string ProductName,
    string FeedbackText,
    int Rating,
    DateTime CreatedAtUtc,
    string? ImagePath);
