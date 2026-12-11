using Shop.Data.Application.Store.Models;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Microsoft.Data.SqlClient;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Account.Entities;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreCustomersAdminData(ShopDbContext db) : IStoreCustomersAdminData
{
    public async Task<CustomerAdminPage> ReadAsync(string search, int offset, int pageSize, CancellationToken ct)
    {
        var query = db.AccountProfiles.AsNoTracking().WhereSearch(p => search == "" ||
                                                                       (p.FirstName + " " + p.LastName)
                                                                       .Contains(search) || p.Email.Contains(search) ||
                                                                       (p.Phone ?? "").Contains(search));
        int total = await query.CountAsync(ct);
        var rows = await query.OrderByDescending(p => p.Id).Skip(offset).Take(pageSize).Select(p =>
            new CustomerAdminRow(p.Id, p.FirstName, p.LastName, p.Email, p.Phone, p.CreatedAtUtc,
                db.StoreCustomerOrders.Count(o => o.IdProfile == p.Id), p.Password)).ToListAsync(ct);
        return new CustomerAdminPage(rows, total);
    }

    public async Task<CustomerAdminDetails?> ReadDetailsAsync(decimal id, CancellationToken ct)
    {
        string? password = await db.AccountProfiles.AsNoTracking().Where(p => p.Id == id).Select(p => p.Password)
            .SingleOrDefaultAsync(ct);
        var baseRow = await db.AccountProfiles.AsNoTracking().Where(p => p.Id == id).Select(p =>
            new CustomerAdminRow(p.Id, p.FirstName, p.LastName, p.Email, p.Phone, p.CreatedAtUtc,
                db.StoreCustomerOrders.Count(o => o.IdProfile == p.Id), p.Password)).SingleOrDefaultAsync(ct);
        if (baseRow is null) return null;
        int favorites = await db.AccountFavorites.CountAsync(x => x.IdProfile == id, ct);
        int alerts = await db.AccountPriceAlerts.CountAsync(x => x.IdProfile == id, ct);
        int articleInteractions = await db.AccountArticleInteractions.CountAsync(x => x.IdProfile == id, ct);
        var addresses = await db.AccountAddresses.AsNoTracking().Where(x => x.IdProfile == id)
            .OrderBy(x => x.Id)
            .Select(x => new
            {
                x.Title, x.Recipient, x.Phone, Country = x.Country.NameFa,
                Province = x.Province.NameFa, City = x.City.NameFa, x.Street, x.PostalCode,
                x.IsDefault
            }).ToListAsync(ct);
        var orderRows = await db.StoreCustomerOrders.AsNoTracking().Where(x => x.IdProfile == id)
            .OrderByDescending(x => x.Id).Take(50)
            .Select(x => new { x.Id, Status = x.StatusReference.NameFa, x.TotalAmount, x.CreatedAtUtc })
            .ToListAsync(ct);
        var orders = orderRows.Select(x => new
        {
            OrderNumber = x.Id.ToString(System.Globalization.CultureInfo.InvariantCulture),
            x.Status, x.TotalAmount, x.CreatedAtUtc
        });
        var feedback = await db.ProductFeedback.AsNoTracking().Where(x => x.IdProfile == id)
            .OrderByDescending(x => x.Id)
            .Take(50).Select(x => new
            {
                x.FeedbackType, x.FeedbackText, Status = x.Status.Name, x.CreatedAtUtc,
                ProductName = x.Product.NameFa
            }).ToListAsync(ct);
        var cartItems = await db.AccountCartItems.AsNoTracking().Where(item => item.Cart.IdProfile == id)
            .OrderBy(item => item.Id).Select(item => new
            {
                item.Id, item.IdCart, item.IdProduct,
                IdProductVariant = item.IdVariant, item.IdSalesPlan, ProductName = item.Product.NameFa,
                VariantPath = db.ProductVariants.Where(v => v.Id == item.IdVariant)
                    .Select(v => v.VariantName.TreePathNames).FirstOrDefault(),
                SalesPlanName = item.SalesPlan.DisplayName,
                item.Quantity
            }).ToListAsync(ct);
        decimal[] cartIds = cartItems.Select(x => x.IdCart).Distinct().ToArray();
        var accessories = cartIds.Length == 0
            ? []
            : await db.AccountCartAccessories.AsNoTracking()
                .Where(selected => cartIds.Contains(selected.IdCart) && selected.IdProduct == selected.ProductAccessory.IdProduct)
                .OrderBy(selected => selected.IdCart)
                .ThenBy(selected => selected.ProductAccessory.SortOrder).ThenBy(selected => selected.ProductAccessory.Id)
                .Select(selected => new
                {
                    selected.IdCart, selected.IdProduct, selected.IdSalesPlan, selected.ProductAccessory.Accessory.Name, selected.ProductAccessory.IsRequired
                }).ToListAsync(ct);
        string cartJson = JsonSerializer.Serialize(cartItems.Select(item => new
        {
            item.ProductName, item.VariantPath,
            item.IdSalesPlan, item.Quantity, Accessories = accessories
                .Where(x => x.IdCart == item.IdCart && x.IdProduct == item.IdProduct &&
                            x.IdSalesPlan == item.IdSalesPlan)
                .Select(x => new { x.Name, x.IsRequired })
        }));
        return new CustomerAdminDetails(baseRow, password, JsonSerializer.Serialize(addresses),
            JsonSerializer.Serialize(orders),
            JsonSerializer.Serialize(feedback), cartJson, favorites, alerts, articleInteractions);
    }

    public async Task<CustomerCreateDataResult> CreateAsync(string email, string firstName, string lastName,
        string? phone,
        CancellationToken ct)
    {
        if (await db.AccountProfiles.AnyAsync(x => x.Email == email, ct))
            return new(CustomerMutationStatus.EmailExists, null);
        var profile = new AccountProfile
        {
            Email = email, FirstName = firstName, LastName = lastName,
            Phone = phone, CreatedAtUtc = DateTime.UtcNow
        };
        db.AccountProfiles.Add(profile);
        try
        {
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException ex) when (ex.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return new(CustomerMutationStatus.EmailExists, null);
        }

        return new(CustomerMutationStatus.Saved, profile.Id);
    }

    public async Task<CustomerMutationStatus> UpdateAsync(long id, CustomerAdminUpdate input, CancellationToken ct)
    {
        if (await db.AccountProfiles.AnyAsync(x => x.Id != id && x.Email == input.Email, ct))
            return CustomerMutationStatus.EmailExists;
        try
        {
            int changed = await db.AccountProfiles.Where(x => x.Id == id && x.Email == input.ExpectedEmail &&
                                                              x.FirstName == input.ExpectedFirstName &&
                                                              x.LastName == input.ExpectedLastName &&
                                                              x.Phone == input.ExpectedPhone).ExecuteUpdateAsync(
                update =>
                {
                    update.SetProperty(x => x.Email, input.Email)
                        .SetProperty(x => x.FirstName, input.FirstName).SetProperty(x => x.LastName, input.LastName)
                        .SetProperty(x => x.Phone, input.Phone).SetProperty(x => x.UpdatedAtUtc, DateTime.UtcNow);
                    if (input.Password is not null) update.SetProperty(x => x.Password, input.Password);
                }, ct);
            return changed == 0 ? CustomerMutationStatus.Changed : CustomerMutationStatus.Saved;
        }
        catch (SqlException ex) when (ex.Number is 2601 or 2627)
        {
            return CustomerMutationStatus.EmailExists;
        }
    }

    public async Task<CustomerMutationStatus> DeleteAsync(long id, CancellationToken ct)
    {
        if (!await db.AccountProfiles.AnyAsync(x => x.Id == id, ct)) return CustomerMutationStatus.NotFound;
        bool hasOrders = await db.Set<StoreCustomerOrderReference>().AnyAsync(x => x.IdProfile == id, ct);
        bool hasCart = await db.AccountCarts.AnyAsync(x => x.IdProfile == id, ct);
        if (hasOrders || hasCart) return CustomerMutationStatus.HasOrdersOrCart;
        await db.AccountProfiles.Where(x => x.Id == id).ExecuteDeleteAsync(ct);
        return CustomerMutationStatus.Deleted;
    }
}
