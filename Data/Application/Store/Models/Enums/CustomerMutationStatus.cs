namespace Shop.Data.Application.Store.Models.Enums;

public enum CustomerMutationStatus
{
    Saved,
    Deleted,
    NotFound,
    EmailExists,
    Changed,
    HasOrdersOrCart
}
