using System.Text.Encodings.Web;
using System.Text.Unicode;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.Identity;
using Shop.Data.Helpers;
using Shop.Data.Infrastructure;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddPersistentDataProtection(builder.Configuration, builder.Environment.ContentRootPath, builder.Environment.EnvironmentName);
builder.Services.AddScoped<MediaCdnViewDataFilter>();
builder.Services.AddControllersWithViews(delegate (global::Microsoft.AspNetCore.Mvc.MvcOptions options) { options.Filters.AddService<MediaCdnViewDataFilter>(); });
builder.Services.AddAntiforgery(delegate (global::Microsoft.AspNetCore.Antiforgery.AntiforgeryOptions options) { options.HeaderName = "RequestVerificationToken"; });
builder.Services.AddAuthorization();
builder.Services.AddAuthentication("ShopCookie").AddCookie("ShopCookie", delegate (global::Microsoft.AspNetCore.Authentication.Cookies.CookieAuthenticationOptions options)
{
    options.Cookie.Name = "Shop.Session";
    options.Cookie.Path = "/";
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.SameAsRequest;
    options.Cookie.SameSite = SameSiteMode.Lax;
    options.ExpireTimeSpan = TimeSpan.FromDays(30);
    options.SlidingExpiration = true;
    options.Events.OnRedirectToLogin = delegate (global::Microsoft.AspNetCore.Authentication.RedirectContext<global::Microsoft.AspNetCore.Authentication.Cookies.CookieAuthenticationOptions> context)
    {
        context.Response.StatusCode = 401;
        return Task.CompletedTask;
    };
});
builder.Services.AddShopDatabase(builder.Configuration);
builder.Services.AddResponseCompression(delegate (global::Microsoft.AspNetCore.ResponseCompression.ResponseCompressionOptions options) { options.EnableForHttps = true; });
builder.Services.AddRateLimiter(delegate (global::Microsoft.AspNetCore.RateLimiting.RateLimiterOptions options)
{
    options.AddPolicy("email-code", delegate (global::Microsoft.AspNetCore.Http.HttpContext context)
    {
        return RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        delegate (string _)
        {
            return new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(5),
                QueueLimit = 0,
                AutoReplenishment = true
            };
        });
    });
    options.AddPolicy("account-password", delegate (global::Microsoft.AspNetCore.Http.HttpContext context)
    {
        return RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        delegate (string _)
        {
            return new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true
            };
        });
    });
    options.AddPolicy("product-feedback", delegate (global::Microsoft.AspNetCore.Http.HttpContext context)
    {
        return RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        delegate (string _)
        {
            return new FixedWindowRateLimiterOptions
            {
                PermitLimit = 12,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true
            };
        });
    });
    options.AddPolicy("order-tracking", delegate (global::Microsoft.AspNetCore.Http.HttpContext context)
    {
        return RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        delegate (string _)
        {
            return new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true
            };
        });
    });
    options.AddPolicy("contact-form", delegate (global::Microsoft.AspNetCore.Http.HttpContext context)
    {
        return RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        delegate (string _)
        {
            return new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true
            };
        });
    });
    options.AddPolicy("newsletter", delegate (global::Microsoft.AspNetCore.Http.HttpContext context)
    {
        return RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        delegate (string _)
        {
            return new FixedWindowRateLimiterOptions
            {
                PermitLimit = 5,
                Window = TimeSpan.FromMinutes(10),
                QueueLimit = 0,
                AutoReplenishment = true
            };
        });
    });
});
builder.Services.AddSingleton<IPasswordHasher<string>, PasswordHasher<string>>();
builder.Services.AddScoped<Shop.Data.Application.Store.Contracts.IPaymentGateway, Shop.Services.UnconfiguredPaymentGateway>();
builder.Services.AddScoped<Shop.Data.Infrastructure.Payments.PaymentService>();
builder.Services.AddScoped<Shop.Services.IMagazineContentSource, Shop.Services.DatabaseMagazineContentSource>();
builder.Services.AddScoped<Shop.Services.DatabaseCatalogSource>();
builder.Services.AddScoped<Shop.Services.ICatalogSource>(delegate (global::System.IServiceProvider services) { return services.GetRequiredService<Shop.Services.DatabaseCatalogSource>(); });
builder.Services.AddScoped<Shop.Services.DatabaseSalesPlanSource>();
builder.Services.AddScoped<Shop.Data.Application.Store.Contracts.ICheckoutSalesPlans>(delegate (global::System.IServiceProvider services) { return services.GetRequiredService<Shop.Services.DatabaseSalesPlanSource>(); });
builder.Services.AddScoped<Shop.Services.IProductPurchaseConfigurationSource>(delegate (global::System.IServiceProvider services) { return services.GetRequiredService<Shop.Services.DatabaseSalesPlanSource>(); });
builder.Services.AddScoped<Shop.Services.DatabaseProfilePageDataSource>();
builder.Services.AddScoped<Shop.Services.IProfilePageDataSource>(delegate (global::System.IServiceProvider services) { return services.GetRequiredService<Shop.Services.DatabaseProfilePageDataSource>(); });
builder.Services.AddScoped<Shop.Data.Application.Account.Contracts.IAccountStateQueryService,Shop.Data.Infrastructure.Account.AccountStateQueryService>();
builder.Services.AddScoped<Shop.Data.Application.Account.Contracts.IAccountCheckoutData, Shop.Data.Infrastructure.Account.AccountCheckoutData>();
var persianHtmlEncoderSettings = new TextEncoderSettings(UnicodeRanges.BasicLatin, UnicodeRanges.Arabic);
persianHtmlEncoderSettings.AllowCharacter('\u200C');
builder.Services.AddWebEncoders(delegate (global::Microsoft.Extensions.WebEncoders.WebEncoderOptions options) { options.TextEncoderSettings = persianHtmlEncoderSettings; });
builder.Services.Configure<Shop.Models.SeoMetadataOptions>(builder.Configuration.GetSection("Seo"));
builder.Services.AddMemoryCache();
builder.Services.AddScoped<Shop.Services.DatabaseSiteIdentitySource>();
builder.Services.AddScoped<Shop.Middleware.SiteIdentityRequestContext>();
builder.Services.AddScoped<Microsoft.Extensions.Options.IOptions<Shop.Models.SiteIdentityOptions>, Shop.Middleware.RequestSiteIdentityOptions>();
builder.Services.AddOptions<Shop.Models.ApiClientOptions>().BindConfiguration("ApiClient").Validate(delegate (global::Shop.Models.ApiClientOptions options)
{
    return options.BasePath.StartsWith("~/", StringComparison.Ordinal)
        && options.BasePath.EndsWith("/", StringComparison.Ordinal)
        && !options.BasePath.Contains("..", StringComparison.Ordinal)
        && !options.BasePath.Contains("?", StringComparison.Ordinal)
        && !options.BasePath.Contains("#", StringComparison.Ordinal);
},
    "ApiClient:BasePath must be a local application path ending in '/'.").Validate(
    delegate (global::Shop.Models.ApiClientOptions options) { return options.TimeoutMilliseconds is >= 1000 and <= 120000; },
    "ApiClient:TimeoutMilliseconds must be between 1000 and 120000.").ValidateOnStart();
builder.Services.Configure<Microsoft.AspNetCore.Routing.RouteOptions>(delegate (global::Microsoft.AspNetCore.Routing.RouteOptions options) { options.LowercaseUrls = true; });

var app = builder.Build();
if (Uri.TryCreate(builder.Configuration["Seo:SiteUrl"], UriKind.Absolute, out var canonicalSite)
    && (canonicalSite.Scheme == Uri.UriSchemeHttp || canonicalSite.Scheme == Uri.UriSchemeHttps)
    && string.IsNullOrEmpty(canonicalSite.UserInfo)
    && canonicalSite.AbsolutePath == "/"
    && string.IsNullOrEmpty(canonicalSite.Query)
    && string.IsNullOrEmpty(canonicalSite.Fragment))
{
    app.Use(async delegate (global::Microsoft.AspNetCore.Http.HttpContext context, global::System.Func<global::System.Threading.Tasks.Task> next)
    {
        string requestHost = context.Request.Host.Host;
        bool localDevelopmentHost = app.Environment.IsDevelopment()
                                    && (string.Equals(requestHost, "localhost", StringComparison.OrdinalIgnoreCase)
                                        || System.Net.IPAddress.TryParse(requestHost, out var address) &&
                                        System.Net.IPAddress.IsLoopback(address));
        if (!localDevelopmentHost &&
            !string.Equals(requestHost, canonicalSite.Host, StringComparison.OrdinalIgnoreCase))
        {
            var target = new UriBuilder(canonicalSite)
            {
                Path = context.Request.PathBase.Add(context.Request.Path).Value ?? "/",
                Query = context.Request.QueryString.HasValue ? context.Request.QueryString.Value![1..] : string.Empty
            };
            context.Response.Redirect(target.Uri.ToString(), permanent: true, preserveMethod: true);

            return;
        }

        await next();
    });
}

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Error");
    app.UseHsts();
}

app.UseResponseCompression();
app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = delegate (global::Microsoft.AspNetCore.StaticFiles.StaticFileResponseContext context)
    {
        var contentType = context.Context.Response.ContentType ?? string.Empty;
        var maxAge = contentType.StartsWith("image/", StringComparison.OrdinalIgnoreCase)
                     || contentType.StartsWith("font/", StringComparison.OrdinalIgnoreCase)
            ? "public,max-age=604800,stale-while-revalidate=86400"
            : "public,max-age=86400,stale-while-revalidate=3600";
        context.Context.Response.Headers.CacheControl = maxAge;
    }
});
app.UseRouting();
app.UseMiddleware<Shop.Middleware.SiteIdentityRequestMiddleware>();
app.Use(async delegate (global::Microsoft.AspNetCore.Http.HttpContext context, global::System.Func<global::System.Threading.Tasks.Task> next)
{
    if (context.Request.Path.StartsWithSegments("/api"))
    {
        context.Response.Headers.CacheControl = "no-store, no-cache, max-age=0";
        context.Response.Headers.Pragma = "no-cache";
        context.Response.Headers.Expires = "0";
    }

    await next();
});
app.UseAuthentication();
app.UseAuthorization();
app.UseStatusCodePagesWithReExecute("/Error/{0}");
app.UseRateLimiter();
app.MapControllerRoute("default", "{controller=Home}/{action=Index}/{id?}");
app.MapGet("/healthz", () => Results.Ok(new { status = "ok" })).AllowAnonymous();
app.Run();
