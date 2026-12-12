using Shop.Data.Application.Store.Models;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreAccountMessageAdminData
{
    Task<IReadOnlyList<AccountMessageCategoryData>> ReadCategoriesAsync(CancellationToken cancellationToken);
    Task<bool> CategoryExistsAsync(string category, CancellationToken cancellationToken);
    Task<IReadOnlyList<AdminCustomerMatchData>> FindCustomersAsync(string search, CancellationToken cancellationToken);

    Task<(int Total, IReadOnlyList<AdminAccountMessageData> Items)> ReadMessagesAsync(string search, DateTime? fromUtc,
        DateTime? untilUtc, int offset, int pageSize, CancellationToken cancellationToken);

    Task<bool> SendMessageAsync(decimal profileId, string title, string category, string body,
        CancellationToken cancellationToken);
}
