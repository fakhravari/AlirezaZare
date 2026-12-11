namespace Shop.Data.Application.Store.Models.Enums;

public enum CouponMutationStatus
{
    Saved,
    Deleted,
    NotFound,
    HasHistory,
    CustomerNotFound,
    DuplicateCode,
    UsedCode,
    UsageLimitTooLow
}
