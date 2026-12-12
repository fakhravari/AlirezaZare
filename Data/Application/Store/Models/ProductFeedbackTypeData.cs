namespace Shop.Data.Application.Store.Models;

public sealed record ProductFeedbackTypeData(string Code, string Name, int MaxTextLength, bool RequiresRating);
