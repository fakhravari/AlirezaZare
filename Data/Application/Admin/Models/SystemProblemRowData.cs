namespace Shop.Data.Application.Admin.Models;

public sealed class SystemProblemRowData
{
    public decimal Id { get; set; }
    public string Subject { get; set; } = "";
    public string Context { get; set; } = "";
    public string Plan { get; set; } = "";
    public string Detail { get; set; } = "";
}
