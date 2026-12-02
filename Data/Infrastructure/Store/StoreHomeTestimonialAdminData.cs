using Microsoft.EntityFrameworkCore;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreHomeTestimonialAdminData(ShopDbContext db) : IStoreHomeTestimonialAdminData
{
    public async Task<IReadOnlyList<HomeTestimonialAdminRow>> ReadAsync(CancellationToken ct)
    {
        return await db.StoreHomeTestimonials.AsNoTracking()
            .Join(db.Products.AsNoTracking(), item => item.IdProduct, product => product.Id,
                (item, product) => new { item, product })
            .OrderByDescending(row => row.item.IsActive).ThenBy(row => row.item.SortOrder)
            .ThenByDescending(row => row.item.CreatedAtUtc).ThenByDescending(row => row.item.Id)
            .Select(row => new HomeTestimonialAdminRow(row.item.Id, row.item.IdProduct, row.item.DisplayName,
                row.item.FeedbackText, row.item.Rating, row.item.CreatedAtUtc, row.product.NameFa, row.product.ProductKey,
                row.item.IsActive, row.item.SortOrder, row.item.ImagePath)).ToListAsync(ct);
    }

    public async Task<IReadOnlyList<HomeTestimonialProduct>> ReadProductsAsync(CancellationToken ct)
    {
        return await db.Products.AsNoTracking().OrderBy(x => x.NameFa).ThenBy(x => x.Id)
            .Select(x => new HomeTestimonialProduct(x.Id, x.NameFa, x.ProductKey, x.IsStoreEnabled)).ToListAsync(ct);
    }

    public Task<bool> ProductExistsAsync(decimal productId, CancellationToken ct)
    {
        return db.Products.AnyAsync(x => x.Id == productId, ct);
    }

    public async Task<long> CreateAsync(HomeTestimonialReviewData input, CancellationToken ct)
    {
        var item = new StoreHomeTestimonial
        {
            IdProduct = input.ProductId, DisplayName = input.DisplayName, FeedbackText = input.FeedbackText,
            Rating = input.Rating, CreatedAtUtc = DateTime.UtcNow, IsActive = input.IsActive,
            SortOrder = input.SortOrder
        };
        db.StoreHomeTestimonials.Add(item);
        await db.SaveChangesAsync(ct);
        return item.Id;
    }

    public async Task<bool> UpdateReviewAsync(long id, HomeTestimonialReviewData input, CancellationToken ct)
    {
        var item = await db.StoreHomeTestimonials.SingleOrDefaultAsync(x => x.Id == id, ct);
        if (item is null) return false;
        item.IdProduct = input.ProductId; item.DisplayName = input.DisplayName; item.FeedbackText = input.FeedbackText;
        item.Rating = input.Rating; item.IsActive = input.IsActive; item.SortOrder = input.SortOrder;
        await db.SaveChangesAsync(ct);
        return true;
    }

    public async Task<bool> UpdateDisplayAsync(long id, bool isActive, int sortOrder, CancellationToken ct)
    {
        var item = await db.StoreHomeTestimonials.SingleOrDefaultAsync(x => x.Id == id, ct);
        if (item is null) return false;
        item.IsActive = isActive; item.SortOrder = sortOrder;
        await db.SaveChangesAsync(ct);
        return true;
    }

    public Task<bool> ExistsAsync(long id, CancellationToken ct)
    {
        return db.StoreHomeTestimonials.AnyAsync(x => x.Id == id, ct);
    }

    public Task<string?> ReadImagePathAsync(long id, CancellationToken ct)
    {
        return db.StoreHomeTestimonials.Where(x => x.Id == id).Select(x => x.ImagePath).SingleOrDefaultAsync(ct);
    }

    public async Task<bool> SetImagePathAsync(long id, string? path, CancellationToken ct)
    {
        var item = await db.StoreHomeTestimonials.SingleOrDefaultAsync(x => x.Id == id, ct);
        if (item is null) return false;
        item.ImagePath = path;
        await db.SaveChangesAsync(ct);
        return true;
    }
}
