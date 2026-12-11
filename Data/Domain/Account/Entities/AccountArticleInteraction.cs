using Shop.Data.Domain.Store.Entities;

using System.Text.Json.Serialization;

namespace Shop.Data.Domain.Account.Entities;

public sealed class AccountArticleInteraction
{
    [JsonIgnore]
    public MagazineArticle MagazineArticle { get; set; } = null!;

    [JsonIgnore]
    public AccountProfile Profile { get; set; } = null!;

    public long Id { get; set; }
    public decimal IdProfile { get; set; }
    public decimal IdMagazineArticle { get; set; }
    public string InteractionType { get; set; } = "";
    public DateTime CreatedAtUtc { get; set; }
}
