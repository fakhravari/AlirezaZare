using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreMagazineAdminData
{
    Task<IReadOnlyList<MagazineArticleListData>> ReadArticlesAsync(CancellationToken cancellationToken);
    Task<MagazineArticleReferenceData> ReadReferencesAsync(CancellationToken cancellationToken);

    Task<MagazineReferenceAddStatus> AddReferenceAsync(string kind, string value, decimal articleId,
        CancellationToken cancellationToken);

    Task<MagazineReferenceDeleteStatus> DeleteReferenceAsync(string kind, string value,
        CancellationToken cancellationToken);

    Task<MagazineArticleEditData?> ReadArticleAsync(long id, CancellationToken cancellationToken);

    Task<MagazineArticleSaveResult> SaveArticleAsync(long? id, MagazineArticleUpdate article,
        CancellationToken cancellationToken);

    Task<MagazineArticleDeleteStatus> DeleteArticleAsync(long id, CancellationToken cancellationToken);
}
