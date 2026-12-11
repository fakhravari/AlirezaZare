using Shop.Data.Application.Account.Models;
namespace Shop.Data.Application.Account.Contracts;

public interface IEmailVerificationCodeStore
{
    Task<EmailCodeCreateResult> TryCreateAsync(string email, int lifetimeMinutes, CancellationToken cancellationToken);

    Task RemoveAsync(string email, CancellationToken cancellationToken);
    Task<bool> VerifyAsync(string email, string code, CancellationToken cancellationToken);
}
