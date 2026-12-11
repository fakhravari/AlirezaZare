using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record ProductBenefitInput(string? Title, string? Detail, string? Icon, int SortOrder, bool IsActive);
