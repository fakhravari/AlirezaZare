using Shop.Data.Application.Admin.Models;
namespace Shop.Data.Application.Admin.Contracts;

public interface ISystemProblemsData
{
    Task<SystemProblemsData> ReadAsync(string? check, int page, CancellationToken cancellationToken);
}
