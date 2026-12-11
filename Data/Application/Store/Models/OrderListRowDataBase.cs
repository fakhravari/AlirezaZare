namespace Shop.Data.Application.Store.Models;

public abstract class OrderListRowDataBase
{
    public decimal Id { get; set; }
    public int IdStatus { get; set; }
    public string OrderNumber { get; set; } = "";
    public string Status { get; set; } = "";
    public string StatusName { get; set; } = "";
    public string PaymentMethod { get; set; } = "";
    public long? IdBank { get; set; }
    public string? BankName { get; set; }
    public int ItemCount { get; set; }
    public decimal TotalAmount { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public string CustomerName { get; set; } = "";
}
