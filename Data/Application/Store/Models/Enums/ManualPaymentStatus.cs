namespace Shop.Data.Application.Store.Models.Enums;

public enum ManualPaymentStatus
{
    Updated,
    Conflict,
    Invalid,
    DuplicateReference,
    CouponLimitReached,
    CouponUnavailable
}
