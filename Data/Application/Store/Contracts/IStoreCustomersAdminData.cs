using Shop.Data.Application.Store.Models;
using Shop.Data.Application.Store.Models.Enums;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreCustomersAdminData
{
    Task<CustomerAdminPage> ReadAsync(string search, int offset, int pageSize, CancellationToken cancellationToken);
    Task<CustomerAdminDetails?> ReadDetailsAsync(decimal id, CancellationToken cancellationToken);

    Task<CustomerCreateDataResult> CreateAsync(string email, string firstName, string lastName, string? phone,
        CancellationToken cancellationToken);

    Task<CustomerMutationStatus> UpdateAsync(long id, CustomerAdminUpdate input, CancellationToken cancellationToken);
    Task<CustomerMutationStatus> DeleteAsync(long id, CancellationToken cancellationToken);
}
