using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Application.Store.Models;

public sealed record ProductBadgeSaveResult(ProductBadgeSaveResultKind Kind, ProductBadgeResult? Badge = null);
