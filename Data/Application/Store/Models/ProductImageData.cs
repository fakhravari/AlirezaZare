namespace Shop.Data.Application.Store.Models;

public sealed record ProductImageData(decimal Id, string Path, string? ThumbnailPath, bool IsDefault, int SortOrder);
