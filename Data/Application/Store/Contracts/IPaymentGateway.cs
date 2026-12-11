using Shop.Data.Application.Store.Models;
namespace Shop.Data.Application.Store.Contracts;

public interface IPaymentGateway
{
    Task<PaymentGatewayRequestResult> RequestAsync(decimal attemptId, decimal amountToman,
        CancellationToken cancellationToken);

    Task<PaymentGatewayVerification> VerifyAsync(string gatewayReference, decimal amountToman,
        IReadOnlyDictionary<string, IReadOnlyList<string>> callback, CancellationToken cancellationToken);
}
