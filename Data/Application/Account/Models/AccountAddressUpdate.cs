namespace Shop.Data.Application.Account.Models;

public sealed record AccountAddressUpdate(string Title, string Recipient, string Phone, long CountryId, long ProvinceId, long CityId, string Street, string PostalCode);
