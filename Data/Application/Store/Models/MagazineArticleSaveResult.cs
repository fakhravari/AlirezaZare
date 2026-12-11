using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Application.Store.Models;

public sealed record MagazineArticleSaveResult(MagazineArticleSaveResultKind Kind, decimal? Id = null);
