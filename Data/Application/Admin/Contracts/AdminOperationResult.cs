namespace Shop.Data.Application.Admin.Contracts;

public enum AdminOperationStatus { Success, Invalid, Missing, Denied, Conflict, Validation }

public sealed record AdminOperationResult(AdminOperationStatus Status, object? Body = null, string? Detail = null)
{
    public static AdminOperationResult Success(object? value = null)
    {
        return new(AdminOperationStatus.Success, value);
    }
    public static AdminOperationResult Invalid(object? value = null)
    {
        return new(AdminOperationStatus.Invalid, value);
    }
    public static AdminOperationResult Missing(object? value = null)
    {
        return new(AdminOperationStatus.Missing, value);
    }
    public static AdminOperationResult Denied()
    {
        return new(AdminOperationStatus.Denied);
    }
    public static AdminOperationResult Conflict(object? value = null)
    {
        return new(AdminOperationStatus.Conflict, value);
    }
    public static AdminOperationResult Validation(string detail)
    {
        return new(AdminOperationStatus.Validation, Detail: detail);
    }
}
