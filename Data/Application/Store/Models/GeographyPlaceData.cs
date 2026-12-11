namespace Shop.Data.Application.Store.Models;

public sealed record GeographyPlaceData(
    long Id,
    string NameFa,
    string NameEn,
    string? Code,
    long? CountryId,
    long? ProvinceId,
    string? ParentName,
    string? FlagPath,
    string? SourceCountryName,
    decimal? Latitude,
    decimal? Longitude,
    bool? IsProvinceCenter);
