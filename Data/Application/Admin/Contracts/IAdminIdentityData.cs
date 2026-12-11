using Shop.Data.Application.Admin.Models;
using Shop.Data.Application.Admin.Models.Enums;
namespace Shop.Data.Application.Admin.Contracts;

public interface IAdminIdentityData
{
    Task<AdminIdentityState?> AuthenticateAsync(string normalizedUserName, string password, CancellationToken cancellationToken);

    Task<AdminIdentityState?> ReadActiveAsync(long userId, CancellationToken cancellationToken);

    Task<AdminBootstrapStatus> BootstrapAsync(string userName, string password, string? displayName, CancellationToken cancellationToken);
}
