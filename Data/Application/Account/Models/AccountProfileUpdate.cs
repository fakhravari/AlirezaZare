namespace Shop.Data.Application.Account.Models;

public sealed record AccountProfileUpdate(string FirstName, string LastName, string? Phone, int? GenderId, bool NewsletterEnabled);
