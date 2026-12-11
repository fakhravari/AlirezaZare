using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Account.Entities;

public sealed class AccountRecentSearch
{
    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    public decimal Id { get; set; }
    public decimal IdProfile { get; set; }
    public string SearchKey { get; set; } = string.Empty;
    public string SearchText { get; set; } = string.Empty;
    public DateTime SearchedAtUtc { get; set; }
}
