namespace Shop.Models;

public sealed record MagazineArchivePost(
    string Slug,
    string Branch,
    string Topic,
    string Area,
    string Category,
    string Title,
    string Summary,
    string Image,
    string? PublishedAt,
    int ReadMinutes);

public sealed record MagazineIndexViewModel(IReadOnlyList<MagazineArchivePost> Posts)
{
    public int TotalCount
    {
        get
        {
            return Posts.Count;
        }
    }

    public int BuyingCount
    {
        get
        {
            return Posts.Count(delegate (global::Shop.Models.MagazineArchivePost post) { return post.Branch == "buying"; });
        }
    }

    public int EducationCount
    {
        get
        {
            return Posts.Count(delegate (global::Shop.Models.MagazineArchivePost post) { return post.Branch == "education"; });
        }
    }

    public int SafetyCount
    {
        get
        {
            return Posts.Count(delegate (global::Shop.Models.MagazineArchivePost post) { return post.Branch == "safety"; });
        }
    }

    public int ToolsCount
    {
        get
        {
            return Posts.Count(delegate (global::Shop.Models.MagazineArchivePost post) { return post.Area == "tools"; });
        }
    }

    public int ElectricalCount
    {
        get
        {
            return Posts.Count(delegate (global::Shop.Models.MagazineArchivePost post) { return post.Area == "electrical"; });
        }
    }

    public int WorkshopCount
    {
        get
        {
            return Posts.Count(delegate (global::Shop.Models.MagazineArchivePost post) { return post.Area == "workshop"; });
        }
    }
}
