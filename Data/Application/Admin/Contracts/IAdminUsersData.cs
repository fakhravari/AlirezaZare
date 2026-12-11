using Shop.Data.Application.Admin.Models;
namespace Shop.Data.Application.Admin.Contracts;

public interface IAdminUsersData
{
    Task<AdminOperationResult> GetUsers(string section, CancellationToken cancellationToken);
    Task<AdminOperationResult> SaveUser(SaveSystemUserInput input, CancellationToken cancellationToken);

    Task<AdminOperationResult> SaveRole(string section, long id, SaveRoleInput input, CancellationToken cancellationToken);

    Task<AdminOperationResult> CreateRole(CreateRoleInput input, CancellationToken cancellationToken);

    Task<AdminOperationResult> ResetPassword(long id, ResetPasswordInput input, CancellationToken cancellationToken);
}
