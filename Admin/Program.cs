using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Shop.Admin.Security;
using Shop.Data.Helpers;
using Shop.Data.Infrastructure;
using Shop.Data.Infrastructure.Ftp;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddPersistentDataProtection(builder.Configuration, builder.Environment.ContentRootPath,
    builder.Environment.EnvironmentName);
builder.Services.AddScoped<MediaCdnViewDataFilter>();
builder.Services.AddControllersWithViews(delegate (global::Microsoft.AspNetCore.Mvc.MvcOptions options) { options.Filters.AddService<MediaCdnViewDataFilter>(); });
builder.Services.AddAuthentication("AdminCookie").AddCookie("AdminCookie", delegate (global::Microsoft.AspNetCore.Authentication.Cookies.CookieAuthenticationOptions options)
{
    options.Cookie.Name = "Shop.Admin.Session";
    options.Cookie.HttpOnly = true;
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.Strict;
    options.LoginPath = "/auth/login";
    options.AccessDeniedPath = "/auth/denied";
    options.SlidingExpiration = true;
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.EventsType = typeof(AdminCookieEvents);
});
builder.Services.AddAuthorization(delegate (global::Microsoft.AspNetCore.Authorization.AuthorizationOptions options) { options.FallbackPolicy = new AuthorizationPolicyBuilder().RequireAuthenticatedUser().Build(); });
builder.Services.AddRateLimiter(delegate (global::Microsoft.AspNetCore.RateLimiting.RateLimiterOptions options)
{
    options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    options.AddFixedWindowLimiter("admin-login", delegate (global::System.Threading.RateLimiting.FixedWindowRateLimiterOptions limiter)
    {
        limiter.PermitLimit = 5;
        limiter.Window = TimeSpan.FromMinutes(1);
        limiter.QueueLimit = 0;
        limiter.AutoReplenishment = true;
    });
});
builder.Services.AddScoped<AdminAuthentication>();
builder.Services.AddScoped<AdminCookieEvents>();
builder.Services.AddScoped<FtpMediaUploadService>();
builder.Services.Configure<MvcOptions>(delegate (global::Microsoft.AspNetCore.Mvc.MvcOptions options) { options.Filters.Add<AdminPermissionFilter>(); });

builder.Services.AddShopDatabase(builder.Configuration);
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped(delegate (global::System.IServiceProvider provider) { return provider.GetRequiredService<IHttpContextAccessor>().HttpContext!.User; });
builder.Services.AddAdminDataOperations();
builder.Services.AddHostedService<AdminBootstrapper>();

var app = builder.Build();

app.Use(async delegate (global::Microsoft.AspNetCore.Http.HttpContext context, global::System.Func<global::System.Threading.Tasks.Task> next)
{
    context.Response.OnStarting(delegate ()
    {
        context.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate, max-age=0";
        context.Response.Headers.Pragma = "no-cache";
        context.Response.Headers.Expires = "0";

        return Task.CompletedTask;
    });

    await next();
});

if (!app.Environment.IsDevelopment())
{
    app.UseExceptionHandler("/Home/Error");
    app.UseHsts();
}

app.UseHttpsRedirection();
app.UseStaticFiles();
app.UseRouting();
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();
app.MapControllerRoute(name: "areas", pattern: "{area:exists}/{controller=Dashboard}/{action=Index}/{id?}");
app.MapControllerRoute(name: "default", pattern: "{controller=Home}/{action=Index}/{id?}");

app.Run();
