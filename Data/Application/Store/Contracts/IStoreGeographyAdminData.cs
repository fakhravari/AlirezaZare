using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreGeographyAdminData
{
    Task<GeographyAdminData> ReadAsync(long? countryId, long? provinceId, bool defaultIranBushehr,
        CancellationToken cancellationToken);

    Task<GeographySaveDataResult> SaveAsync(string kind, long? id, GeographyInputData input, string fa, string en,
        string code, string? flag, CancellationToken cancellationToken);

    Task<GeographyDeleteStatus> DeleteAsync(string kind, long id, CancellationToken cancellationToken);
}
