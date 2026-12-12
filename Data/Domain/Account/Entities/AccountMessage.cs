using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Account.Entities;

public sealed class AccountMessage
{
    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;
    public AccountMessageCategory CategoryReference { get; set; } = null!;

    public long Id { get; set; }
    public decimal IdProfile { get; set; }
    public string Title { get; set; } = string.Empty;
    public string Category { get; set; } = "notice";
    public string Body { get; set; } = string.Empty;
    public bool IsRead { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? ReadAtUtc { get; set; }
}

public sealed class AccountMessageCategory
{
    public string Code { get; set; } = string.Empty;
    public string Name { get; set; } = string.Empty;
    public int SortOrder { get; set; }
}
