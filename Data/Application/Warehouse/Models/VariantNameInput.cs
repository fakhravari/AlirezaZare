using Shop.Data.Application.Admin.Contracts;
using System.Text.Json;

namespace Shop.Data.Application.Warehouse.Models;

public sealed record VariantNameInput(long? IdParent, string? Name);
