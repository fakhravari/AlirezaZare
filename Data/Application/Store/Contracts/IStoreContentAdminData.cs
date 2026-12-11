using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreContentAdminData
{
    Task<IReadOnlyList<ManagedPageListRow>> ReadManagedPagesAsync(CancellationToken cancellationToken);
    Task<ManagedPageEditData?> ReadManagedPageAsync(string pageKey, CancellationToken cancellationToken);

    Task<bool> SaveManagedPageAsync(string pageKey, string title, string description, bool published,
        IReadOnlyList<ManagedPageSectionEditData> sections, CancellationToken cancellationToken);

    Task<CategoryContentData?> ReadCategoryContentAsync(string key, CancellationToken cancellationToken);

    Task<bool> SaveCategoryContentAsync(string key, string intro, string highlights, string specs,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<StoreFaqAdminRow>> ReadFaqItemsAsync(CancellationToken cancellationToken);
    Task<StoreFaqSaveStatus> SaveFaqAsync(long? id, StoreFaqAdminEdit edit, CancellationToken cancellationToken);
    Task<bool> DeleteFaqAsync(long id, CancellationToken cancellationToken);
}
