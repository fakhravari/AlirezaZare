namespace Shop.Data.Application.Store.Models;

public sealed record GeographyAdminData(
    IReadOnlyList<GeographyCountryData> Countries,
    IReadOnlyList<GeographyPlaceData> Provinces,
    IReadOnlyList<GeographyPlaceData> Cities);
