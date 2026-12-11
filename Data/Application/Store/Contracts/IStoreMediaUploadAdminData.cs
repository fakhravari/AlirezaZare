using Shop.Data.Application.Store.Models;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreMediaUploadAdminData
{
    Task<bool> CountryExistsAsync(string code, CancellationToken cancellationToken);
    Task<bool> ArticleExistsAsync(string key, CancellationToken cancellationToken);
    Task<bool> BrandExistsAsync(string key, CancellationToken cancellationToken);
    Task<bool> BankExistsAsync(string code, CancellationToken cancellationToken);
    Task<bool> SaveUploadAsync(MediaUploadRegistration registration, CancellationToken cancellationToken);
    Task<IReadOnlyList<StoreSliderData>> ReadSlidersAsync(CancellationToken cancellationToken);

    Task<bool> UpdateSliderAsync(long id, string title, string url, bool showOnMobile, bool showOnDesktop,
        bool isActive,
        CancellationToken cancellationToken);

    Task<bool> DeleteSliderAsync(long id, CancellationToken cancellationToken);
}
