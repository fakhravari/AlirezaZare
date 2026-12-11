namespace Shop.Data.Application.Store.Models;

public sealed class PaymentDetails
{
    public string BankName { get; set; } = "";
    public decimal Amount { get; set; }
    public string? IdRef { get; set; }
    public string? IdTransaction { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime? PaidAtUtc { get; set; }
}
