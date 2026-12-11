using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Application.Store.Models;

public sealed record CustomerCreateDataResult(CustomerMutationStatus Result, decimal? Id);
