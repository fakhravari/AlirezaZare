using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record CategoryInput(string? Key, string? NameFa, string? NameEn, long? ParentId, int SortOrder);
