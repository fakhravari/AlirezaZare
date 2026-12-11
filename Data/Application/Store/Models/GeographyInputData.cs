namespace Shop.Data.Application.Store.Models;

public sealed record GeographyInputData(
    long? CountryId,
    long? ProvinceId,
    decimal? Latitude,
    decimal? Longitude,
    bool? IsProvinceCenter,
    bool UpdateDetails);
