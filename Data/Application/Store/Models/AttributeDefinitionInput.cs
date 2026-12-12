using Shop.Data.Application.Admin.Contracts;
using Shop.Data.Helpers;

namespace Shop.Data.Application.Store.Models;

public sealed record AttributeDefinitionInput(
    string? Key,
    string? Label,
    string? Icon,
    string? SourceKey,
    string? FilterKey,
    bool IsFilterable,
    bool IsHighlight,
    byte FilterColumns = 2);
