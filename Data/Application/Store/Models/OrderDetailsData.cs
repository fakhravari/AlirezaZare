namespace Shop.Data.Application.Store.Models;

public sealed class OrderDetailsData : OrderListRowDataBase
{
    public int? PaymentStatusId { get; set; }
    public string? VerificationFailureReason { get; set; }
    public PaymentDetails? Payment { get; set; }
    public decimal IdAddress { get; set; }
    public decimal SubtotalAmount { get; set; }
    public decimal CouponDiscountAmount { get; set; }
    public decimal CalculatedItemSubtotal { get; set; }
    public bool HasItemSubtotalMismatch { get; set; }
    public decimal? IdVoucher { get; set; }
    public string AddressJson { get; set; } = "{}";
    public string ItemsJson { get; set; } = "[]";
    public string ComponentsJson { get; set; } = "[]";
}
