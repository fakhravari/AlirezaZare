using Shop.Data.Application.Store.Models;
namespace Shop.Data.Application.Store.Contracts;

public interface IStoreContactMessageAdminData
{
    Task<IReadOnlyList<ContactMessageStatusData>> ReadStatusesAsync(CancellationToken cancellationToken);
    Task<bool> StatusExistsAsync(string code, CancellationToken cancellationToken);

    Task<(int Total, IReadOnlyList<ContactMessageAdminData> Items)> ReadMessagesAsync(string? status,
        string search, DateTime? fromUtc, DateTime? untilUtc, int offset, int pageSize,
        CancellationToken cancellationToken);

    Task<bool> SetStatusAsync(long id, string code, CancellationToken cancellationToken);
    Task<ContactMessageAdminData?> SaveReplyAsync(long id, string reply, CancellationToken cancellationToken);
    Task MarkReplyEmailSentAsync(decimal id, DateTime repliedAtUtc, string reply, CancellationToken cancellationToken);
}
