using Shop.Data.Application.Store.Models;
namespace Shop.Data.Application.Store.Contracts;

public interface IStorePublicPageData
{
    Task<IReadOnlyList<PaymentInstitutionData>> ReadPaymentInstitutionsAsync(CancellationToken cancellationToken);

    Task<IReadOnlyList<PaymentInstitutionAdminData>> ReadPaymentInstitutionAdminRowsAsync(
        CancellationToken cancellationToken);

    Task<ManagedPageData?> ReadPublishedPageAsync(string pageKey, CancellationToken cancellationToken);

    Task<IReadOnlyList<OrderTrackingData>> FindOrderTrackingCandidatesAsync(decimal orderId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<AssignedCouponData>> ReadAssignedCouponsAsync(long profileId,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<ProfileCouponData>> ReadProfileCouponsAsync(long profileId, CancellationToken cancellationToken);
    Task<IReadOnlyList<ProfileGenderData>> ReadProfileGendersAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<HomeSliderData>> ReadHomeSlidersAsync(CancellationToken cancellationToken);
    Task<IReadOnlyList<HomeTestimonialData>> ReadHomeTestimonialsAsync(CancellationToken cancellationToken);
    Task<PasswordCredentialData?> ReadPasswordCredentialAsync(string email, CancellationToken cancellationToken);
    Task<int> ReadEmailVerificationLifetimeMinutesAsync(CancellationToken cancellationToken);

    Task<VerifiedAccountData> EnsureVerifiedAccountAsync(string email, string? password,
        CancellationToken cancellationToken);

    Task<bool> EnableAccountNewsletterAsync(long profileId, CancellationToken cancellationToken);
    Task<bool> SubscribeNewsletterAsync(string email, CancellationToken cancellationToken);

    Task<decimal> SaveContactMessageAsync(string name, string phone, string? email, string subject, string message,
        CancellationToken cancellationToken);

    Task<IReadOnlyList<PriceHistoryData>?> ReadPriceHistoryAsync(int productId, string salesPlanKey,
        long? variantId, CancellationToken cancellationToken);
}
