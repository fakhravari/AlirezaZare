using System.Data.Common;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Shop.Data.Application.Store;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Infrastructure.Persistence;

namespace Shop.Data.Infrastructure.Media;

public sealed class StoreMediaCdnBaseUrlProvider(ShopDbContext dbContext, IOptions<MediaCdnOptions> options)
    : IMediaCdnBaseUrlProvider
{
    private string? _requestBaseUrl;

    public async Task<string> GetBaseUrlAsync(CancellationToken cancellationToken = default)
    {
        if (_requestBaseUrl is not null) return _requestBaseUrl;

        string configuredFallback = MediaCdnOptions.NormalizeBaseUrl(options.Value.BaseUrl);
        string? databaseValue;
        try
        {
            databaseValue = await dbContext.StoreSiteIdentities.AsNoTracking().Where(setting => setting.Id == 1)
                .Select(setting => setting.MediaCdnBaseUrl).SingleOrDefaultAsync(cancellationToken);
        }
        catch (DbException)
        {
            return configuredFallback;
        }

        if (string.IsNullOrWhiteSpace(databaseValue)) return _requestBaseUrl = configuredFallback;

        try
        {
            return _requestBaseUrl = MediaCdnOptions.NormalizeBaseUrl(databaseValue);
        }
        catch (InvalidOperationException)
        {
            return _requestBaseUrl = configuredFallback;
        }
    }
}