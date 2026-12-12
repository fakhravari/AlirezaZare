using Shop.Data.Application.Store.Models;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Store;

namespace Shop.Data.Infrastructure.Persistence.Repositories;

public sealed class StorePublicPageData(ShopDbContext dbContext) : IStorePublicPageData
{
    public async Task<IReadOnlyList<PaymentInstitutionData>> ReadPaymentInstitutionsAsync(
        CancellationToken cancellationToken)
    {
        return await dbContext.StoreBanks
            .AsNoTracking()
            .Where(bank => bank.IsActive)
            .OrderBy(bank => bank.Id)
            .Select(bank => new PaymentInstitutionData(bank.NameFa, bank.LogoPath))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<PaymentInstitutionAdminData>> ReadPaymentInstitutionAdminRowsAsync(
        CancellationToken cancellationToken)
    {
        return await dbContext.StoreBanks.AsNoTracking().OrderBy(bank => bank.Id)
            .Select(bank =>
                new PaymentInstitutionAdminData(bank.Id, bank.Code, bank.NameFa, bank.LogoPath, bank.IsActive))
            .ToListAsync(cancellationToken);
    }

    public async Task<ManagedPageData?> ReadPublishedPageAsync(string pageKey, CancellationToken cancellationToken)
    {
        var page = await dbContext.StoreContentPages
            .AsNoTracking()
            .Where(item => item.PageKey == pageKey && item.IsPublished)
            .Select(item => new
            {
                item.Id,
                item.PageKey,
                item.RoutePath,
                item.Title,
                item.Description,
                Sections = item.Sections.Where(section => section.IsPublished)
                    .OrderBy(section => section.SortOrder).ThenBy(section => section.Id)
                    .Select(section => new ManagedPageSectionData(section.Id, section.SectionKey, section.Heading,
                        section.Body, section.SortOrder)).ToArray()
            })
            .SingleOrDefaultAsync(cancellationToken);
        return page is null
            ? null
            : new ManagedPageData(page.Id, page.PageKey, page.RoutePath, page.Title, page.Description, page.Sections);
    }

    public async Task<IReadOnlyList<OrderTrackingData>> FindOrderTrackingCandidatesAsync(decimal orderId,
        CancellationToken cancellationToken)
    {
        return await dbContext.StoreCustomerOrders
            .AsNoTracking()
            .Where(order => order.Id == orderId)
            .Select(order => new OrderTrackingData(order.Id, order.StatusReference.NameEn,
                order.StatusReference.NameFa, order.CreatedAtUtc, order.Address.Phone))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<AssignedCouponData>> ReadAssignedCouponsAsync(long profileId,
        CancellationToken cancellationToken)
    {
        return await dbContext.AccountCoupons
            .AsNoTracking()
            .Where(coupon => coupon.IdProfile == profileId)
            .Select(coupon => new AssignedCouponData(coupon.CouponKey, coupon.Code, coupon.DiscountPercent,
                coupon.Enabled,
                coupon.ExpiresOn, coupon.UsageLimit))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<ProfileCouponData>> ReadProfileCouponsAsync(long profileId,
        CancellationToken cancellationToken)
    {
        var paidOrders = CouponPaymentUsage.PaidOrders(dbContext).AsNoTracking();
        var coupons = await dbContext.AccountCoupons.AsNoTracking()
            .Where(coupon => coupon.IdProfile == null || coupon.IdProfile == profileId).OrderBy(coupon => coupon.Id)
            .Select(coupon => new
            {
                coupon.Id, coupon.CouponKey, coupon.Code, coupon.DiscountPercent, coupon.Enabled, coupon.ExpiresOn,
                coupon.UsageLimit, UsageCount = paidOrders.Count(order => order.IdCoupon == coupon.Id)
            }).ToListAsync(cancellationToken);
        var couponIds = coupons.Select(coupon => coupon.Id).ToArray();
        var orders = await paidOrders.Where(order =>
                order.IdProfile == profileId && order.IdCoupon != null && couponIds.Contains(order.IdCoupon.Value))
            .OrderByDescending(order => order.CreatedAtUtc)
            .Select(order => new { order.IdCoupon, order.Id, order.CreatedAtUtc }).ToListAsync(cancellationToken);
        return coupons.Select(coupon => new ProfileCouponData(coupon.CouponKey, coupon.Code, coupon.DiscountPercent,
            coupon.Enabled, coupon.ExpiresOn, coupon.UsageLimit, coupon.UsageCount,
            orders.Where(order => order.IdCoupon == coupon.Id)
                .Select(order => new ProfileCouponOrderData(order.Id, order.CreatedAtUtc)).ToArray())).ToArray();
    }

    public async Task<IReadOnlyList<ProfileGenderData>> ReadProfileGendersAsync(CancellationToken cancellationToken)
    {
        return await dbContext.AccountGenders.AsNoTracking().OrderBy(gender => gender.Id)
            .Select(gender => new ProfileGenderData(gender.Id, gender.Code, gender.NameFa))
            .ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<HomeSliderData>> ReadHomeSlidersAsync(CancellationToken cancellationToken)
    {
        return await dbContext.StoreSliders.AsNoTracking().Where(slider => slider.IsActive)
            .Where(slider => slider.ShowOnMobile || slider.ShowOnDesktop).OrderBy(slider => slider.Id)
            .Select(slider => new HomeSliderData(slider.ShowOnMobile, slider.ShowOnDesktop, slider.Url,
                slider.ImagePath, slider.Title)).ToListAsync(cancellationToken);
    }

    public async Task<IReadOnlyList<HomeTestimonialData>> ReadHomeTestimonialsAsync(
        CancellationToken cancellationToken)
    {
        return await dbContext.StoreHomeTestimonials.AsNoTracking()
            .Where(testimonial => testimonial.IsActive)
            .OrderBy(testimonial => testimonial.SortOrder)
            .ThenByDescending(testimonial => testimonial.CreatedAtUtc)
            .ThenByDescending(testimonial => testimonial.Id)
            .Select(testimonial => new HomeTestimonialData(testimonial.DisplayName, testimonial.Product.NameFa,
                testimonial.FeedbackText, testimonial.Rating, testimonial.CreatedAtUtc, testimonial.ImagePath))
            .ToListAsync(cancellationToken);
    }

    public async Task<PasswordCredentialData?> ReadPasswordCredentialAsync(string email,
        CancellationToken cancellationToken)
    {
        return await dbContext.AccountProfiles.AsNoTracking()
            .Where(profile => profile.Email == email)
            .Select(profile => new PasswordCredentialData(profile.Id, profile.Password))
            .SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<int> ReadEmailVerificationLifetimeMinutesAsync(CancellationToken cancellationToken)
    {
        return await dbContext.StoreSiteIdentities.AsNoTracking().Where(identity => identity.Id == 1)
            .Select(identity => identity.EmailVerificationCodeLifetimeMinutes).SingleOrDefaultAsync(cancellationToken);
    }

    public async Task<VerifiedAccountData> EnsureVerifiedAccountAsync(string email, string? password,
        CancellationToken cancellationToken)
    {
        var profile = await dbContext.AccountProfiles.SingleOrDefaultAsync(item => item.Email == email,
            cancellationToken);
        if (profile is null)
        {
            profile = new() { Email = email, CreatedAtUtc = DateTime.UtcNow };
            dbContext.AccountProfiles.Add(profile);
        }

        if (password is not null) profile.Password = password;
        profile.UpdatedAtUtc = DateTime.UtcNow;
        await dbContext.SaveChangesAsync(cancellationToken);
        return new VerifiedAccountData(profile.Id);
    }

    public async Task<bool> EnableAccountNewsletterAsync(long profileId, CancellationToken cancellationToken)
    {
        var profile = await dbContext.AccountProfiles.SingleOrDefaultAsync(item => item.Id == profileId,
            cancellationToken);
        if (profile is null) return false;
        profile.NewsletterEnabled = true;
        profile.UpdatedAtUtc = DateTime.UtcNow;
        await dbContext.SaveChangesAsync(cancellationToken);
        return true;
    }

    public async Task<bool> SubscribeNewsletterAsync(string email, CancellationToken cancellationToken)
    {
        if (await dbContext.StoreNewsletterSubscribers.AsNoTracking().AnyAsync(item => item.Email == email,
                cancellationToken)) return false;
        dbContext.StoreNewsletterSubscribers.Add(new StoreNewsletterSubscriber
            { Email = email, SubscribedAtUtc = DateTime.UtcNow });
        try
        {
            await dbContext.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException)
        {
            if (!await dbContext.StoreNewsletterSubscribers.AsNoTracking().AnyAsync(item => item.Email == email,
                    cancellationToken)) throw;
            dbContext.ChangeTracker.Clear();
            return false;
        }
    }

    public async Task<decimal> SaveContactMessageAsync(string name, string phone, string? email, string subject,
        string message, CancellationToken cancellationToken)
    {
        var contactMessage = new StoreContactMessage
        {
            Name = name,
            Phone = phone,
            Email = email,
            SubjectKey = subject,
            Message = message,
            IdStatus = await dbContext.ContactMessageStatuses.AsNoTracking().Where(status => status.Code == "new")
                .Select(status => status.Id).SingleAsync(cancellationToken),
            CreatedAtUtc = DateTime.UtcNow
        };
        dbContext.StoreContactMessages.Add(contactMessage);
        await dbContext.SaveChangesAsync(cancellationToken);
        return contactMessage.Id;
    }

    public async Task<IReadOnlyList<PriceHistoryData>?> ReadPriceHistoryAsync(int productId, string salesPlanKey,
        long? variantId, CancellationToken cancellationToken)
    {
        long? planId = await dbContext.SalesPlanReferences.AsNoTracking()
            .Where(plan => plan.StockOwnerType.IsSalesPlan && plan.StoreSalesPlanKey == salesPlanKey)
            .Select(plan => (long?)plan.Id).SingleOrDefaultAsync(cancellationToken);
        if (!planId.HasValue) return null;
        return await dbContext.StorePriceVersions.AsNoTracking()
            .Where(version => version.IdProduct == productId && version.IdSalesPlan == planId.Value &&
                              version.IdVariant == variantId && version.IdAccessory == null)
            .OrderBy(version => version.CreatedAtUtc).ThenBy(version => version.Id)
            .Select(version => new PriceHistoryData(version.Id, version.IdVariant, version.IdAccessory,
                version.PriceBeforeDiscountAmount, version.DiscountPercent, version.FinalPriceAmount,
                version.IsActive, version.CreatedAtUtc))
            .ToListAsync(cancellationToken);
    }
}
