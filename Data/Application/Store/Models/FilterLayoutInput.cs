namespace Shop.Data.Application.Store.Models;

public sealed class FilterLayoutInput
{
    public string Key { get; set; } = "";
    public string? Name { get; set; }
    public int Columns { get; set; }
}
