namespace Shop.Data.Application.Store.Models;

public sealed record HomeTestimonialReviewData(
    decimal ProductId,
    string DisplayName,
    string FeedbackText,
    byte Rating,
    bool IsActive,
    int SortOrder);
