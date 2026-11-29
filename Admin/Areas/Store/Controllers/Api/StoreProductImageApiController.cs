using System.Text.RegularExpressions;
using FluentFTP;
using ImageMagick;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Shop.Data.Application.Store;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Infrastructure.Ftp;

namespace Shop.Admin.Areas.Store.Controllers.Api;

[Area("Store")]
[ApiController]
[Authorize(Roles = "system.full-access")]
[Route("api/admin/store/product-images")]
public sealed class StoreProductImageApiController(
    IStoreProductImageAdminData data,
    FtpMediaUploadService storage,
    IMediaCdnBaseUrlProvider mediaCdn,
    ILogger<StoreProductImageApiController> logger) : ControllerBase
{
    private const long MaximumFileSize = 10_000_000;
    private const long MaximumRequestSize = 55_000_000;
    private const int MaximumFiles = 10;
    private const string MainFolder = "content/products/images/main/";

    [HttpGet("{productId:long}")]
    public async Task<IActionResult> GetImages(long productId, CancellationToken cancellationToken)
    {
        if (!await data.ProductExistsAsync(productId, cancellationToken)) return NotFound();
        var images = await data.ReadImagesAsync(productId, cancellationToken);
        string cdnBaseUrl = await mediaCdn.GetBaseUrlAsync(cancellationToken);
        var items = images.Select(delegate (global::Shop.Data.Application.Store.Contracts.ProductImageData image)
        {
            return new ProductImageItem(image.Id, image.Path,
            ContentCdn.ToUrl(image.Path, cdnBaseUrl), ContentCdn.ToUrl(image.ThumbnailPath, cdnBaseUrl),
            image.IsDefault, image.SortOrder);
        }).ToArray();

        return Ok(new { images = items });
    }

    [HttpPost("{productId:long}")]
    [ValidateAntiForgeryToken]
    [RequestSizeLimit(MaximumRequestSize)]
    [RequestFormLimits(MultipartBodyLengthLimit = MaximumRequestSize)]
    public async Task<IActionResult> Upload(long productId, [FromForm] List<IFormFile> images,
        CancellationToken cancellationToken)
    {
        if (images is not { Count: > 0 and <= MaximumFiles } ||
            images.Any(delegate (global::Microsoft.AspNetCore.Http.IFormFile image) { return image.Length is <= 0 or > MaximumFileSize; }) ||
            images.Sum(delegate (global::Microsoft.AspNetCore.Http.IFormFile image) { return image.Length; }) > MaximumRequestSize)
            return BadRequest(new { title = "حداکثر ۱۰ تصویر و هرکدام حداکثر ۱۰ مگابایت انتخاب کنید." });

        string? productName = await data.ReadProductNameAsync(productId, cancellationToken);
        if (productName is null) return NotFound();

        var preparedImages = new List<PreparedImage>(images.Count);
        try
        {
            foreach (IFormFile image in images)
                preparedImages.Add(await PrepareImageAsync(image, productId, cancellationToken));
        }
        catch (InvalidDataException exception)
        {
            return BadRequest(new { title = exception.Message });
        }
        catch (Exception exception) when (exception is MagickException or NotSupportedException)
        {
            return BadRequest(new { title = "یکی از فایل‌های انتخاب‌شده تصویر معتبر و پشتیبانی‌شده نیست." });
        }

        AsyncFtpClient? ftp = null;
        var uploadedPaths = new List<string>();
        bool databaseSaved = false;
        try
        {
            ftp = await storage.ConnectAsync(cancellationToken);
            foreach (PreparedImage image in preparedImages)
            foreach (var variant in image.Variants)
            {
                string remotePath = "/" + variant.Path;
                var result = await ftp.UploadBytes(variant.Bytes, remotePath, FtpRemoteExists.Skip, true, null,
                    cancellationToken);
                if (result != FtpStatus.Success) throw new IOException("Image upload failed.");
                uploadedPaths.Add(remotePath);
            }

            var uploads = preparedImages.Select(delegate (global::Shop.Admin.Areas.Store.Controllers.Api.StoreProductImageApiController.PreparedImage image)
            {
                return new ProductImageUploadData(image.MainPath,
                GetVariantPath(image.MainPath, "card"), image.ThumbnailPath);
            }).ToArray();
            if (!await data.AddImagesAsync(productId, productName, uploads, cancellationToken)) return NotFound();

            databaseSaved = true;

            return Ok(new { message = "تصاویر کالا بارگذاری و ثبت شدند." });
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            logger.LogWarning(exception, "Product image upload failed for product {ProductId}", productId);
            if (!databaseSaved && ftp is not null)
                foreach (string path in uploadedPaths)
                    try
                    {
                        await ftp.DeleteFile(path, CancellationToken.None);
                    }
                    catch (Exception cleanupException)
                    {
                        logger.LogWarning(cleanupException, "Failed to clean up uploaded image");
                    }

            if (exception is OperationCanceledException) throw;

            return Problem(statusCode: 502, title: "بارگذاری انجام نشد؛ اتصال FTP و تنظیمات سرور را بررسی کنید.");
        }
        finally
        {
            ftp?.Dispose();
        }
    }

    [HttpPut("{productId:long}/default")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> SetDefault(long productId, [FromBody] ProductImageSelection input,
        CancellationToken cancellationToken)
    {
        if (!await data.SetDefaultAsync(productId, input.Path, cancellationToken)) return NotFound();

        return Ok(new { message = "تصویر پیش‌فرض کالا تغییر کرد." });
    }

    [HttpDelete("{productId:long}")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Delete(long productId, [FromQuery] string path,
        CancellationToken cancellationToken)
    {
        var image = await data.ReadImageAsync(productId, path, cancellationToken);
        if (image is null || !IsValidImagePath(path, productId)) return NotFound();
        if (image.IsDefault)
            return Conflict(new { title = "تصویر پیش‌فرض قابل حذف نیست؛ ابتدا تصویر دیگری را پیش‌فرض کنید." });

        try
        {
            using AsyncFtpClient ftp = await storage.ConnectAsync(cancellationToken);
            foreach (string variantPath in GetVariantPaths(path))
            {
                string remotePath = "/" + variantPath;
                if (await ftp.FileExists(remotePath, cancellationToken))
                    await ftp.DeleteFile(remotePath, cancellationToken);
                if (await ftp.FileExists(remotePath, cancellationToken))
                    throw new IOException($"FTP image file remains after deletion: {variantPath}");
            }
        }
        catch (Exception exception) when (exception is not OperationCanceledException)
        {
            logger.LogWarning(exception, "Product image files could not be deleted for product {ProductId}", productId);

            return Problem(statusCode: 502,
                title: "تصویر از FTP حذف نشد؛ رکورد گالری حفظ شد. اتصال FTP را بررسی کنید.");
        }

        if (!await data.DeleteImageRecordAsync(productId, path, cancellationToken)) return NotFound();

        return Ok(new { message = "تصویر از گالری کالا حذف شد." });
    }

    [HttpPut("{productId:long}/order")]
    [ValidateAntiForgeryToken]
    public async Task<IActionResult> Reorder(long productId, [FromBody] ProductImageOrder input,
        CancellationToken cancellationToken)
    {
        if (input.Ids is null || !await data.ReorderAsync(productId, input.Ids, cancellationToken))
            return BadRequest(new { title = "فهرست تصاویر تغییر کرده است؛ دوباره تلاش کنید." });
        return Ok(new { message = "ترتیب تصاویر ذخیره شد." });
    }

    private static async Task<PreparedImage> PrepareImageAsync(IFormFile image, long productId,
        CancellationToken cancellationToken)
    {
        await using var stream = image.OpenReadStream();
        byte[] header = new byte[12];
        if (await stream.ReadAsync(header, cancellationToken) < header.Length ||
            !(header.AsSpan(0, 3).SequenceEqual(new byte[] { 0xff, 0xd8, 0xff }) ||
              header.AsSpan(0, 8).SequenceEqual(new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }) ||
              (header.AsSpan(0, 4).SequenceEqual("RIFF"u8) && header.AsSpan(8, 4).SequenceEqual("WEBP"u8))))
            throw new InvalidDataException("فقط تصویر JPEG، PNG یا WebP مجاز است.");

        stream.Position = 0;
        var info = new MagickImageInfo(stream);
        if ((long)info.Width * info.Height > 40_000_000)
            throw new InvalidDataException("ابعاد یکی از تصاویر بیش از حد مجاز است.");

        stream.Position = 0;
        using var source = new MagickImage(stream);
        source.AutoOrient();
        string filename = $"product-{productId}-{Guid.NewGuid():N}.webp";
        var variants = new List<ImageVariant>(3);
        foreach (var variant in new[]
                     { (Folder: "main", Size: 1600), (Folder: "card", Size: 800), (Folder: "thumbnail", Size: 256) })
        {
            using var resized = source.Clone();
            resized.Resize(new MagickGeometry((uint)variant.Size, (uint)variant.Size) { Greater = true });
            resized.Strip();
            resized.Quality = 85;
            variants.Add(new ImageVariant($"content/products/images/{variant.Folder}/{filename}",
                resized.ToByteArray(MagickFormat.WebP)));
        }

        return new PreparedImage(variants[0].Path, variants[2].Path, variants);
    }

    private static string GetVariantPath(string mainPath, string variant)
    {
        return mainPath.Replace(MainFolder, $"content/products/images/{variant}/", StringComparison.Ordinal);
    }

    private static string[] GetVariantPaths(string mainPath)
    {
        return [mainPath, GetVariantPath(mainPath, "card"), GetVariantPath(mainPath, "thumbnail")];
    }

    private static bool IsValidImagePath(string? path, long productId)
    {
        return !string.IsNullOrWhiteSpace(path) && path.StartsWith(MainFolder, StringComparison.Ordinal) &&
        Regex.IsMatch(path, $"^content/products/images/main/product-{productId}-[a-f0-9]{{32}}\\.webp$",
            RegexOptions.CultureInvariant);
    }

    public sealed record ProductImageSelection(string Path);

    public sealed record ProductImageItem(
        decimal Id,
        string Path,
        string? Url,
        string? ThumbnailUrl,
        bool IsDefault,
        int SortOrder);

    public sealed record ProductImageOrder(decimal[] Ids);

    private sealed record ImageVariant(string Path, byte[] Bytes);

    private sealed record PreparedImage(string MainPath, string ThumbnailPath, IReadOnlyList<ImageVariant> Variants);
}
