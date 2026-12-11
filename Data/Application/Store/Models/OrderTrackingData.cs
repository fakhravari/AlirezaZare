namespace Shop.Data.Application.Store.Models;

public sealed record OrderTrackingData(
    decimal Id,
    string StatusNameEn,
    string StatusName,
    DateTime CreatedAtUtc,
    string Phone);
