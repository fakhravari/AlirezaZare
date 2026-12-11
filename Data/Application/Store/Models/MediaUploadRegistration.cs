namespace Shop.Data.Application.Store.Models;

public sealed record MediaUploadRegistration(
    string Kind,
    string Path,
    decimal? ProductId,
    string? Title,
    string? SliderUrl,
    bool ShowOnMobile,
    bool ShowOnDesktop,
    string? BrandKey,
    string? CountryCode,
    string? ArticleKey,
    string? PaymentInstitutionCode,
    bool IsDocument,
    bool IsVideo);
