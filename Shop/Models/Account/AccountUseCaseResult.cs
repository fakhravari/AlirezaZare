namespace Shop.Models.Account;

public enum AccountUseCaseStatus
{
    Ok,
    BadRequest,
    NotFound,
    Conflict
}

public sealed record AccountUseCaseResult(AccountUseCaseStatus Status, object? Body)
{
    public static AccountUseCaseResult Ok(object? body)
    {
        return new(AccountUseCaseStatus.Ok, body);
    }

    public static AccountUseCaseResult BadRequest(object? body)
    {
        return new(AccountUseCaseStatus.BadRequest, body);
    }

    public static AccountUseCaseResult NotFound(object? body)
    {
        return new(AccountUseCaseStatus.NotFound, body);
    }

    public static AccountUseCaseResult Conflict(object? body)
    {
        return new(AccountUseCaseStatus.Conflict, body);
    }
}