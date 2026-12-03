# نقشهٔ سیستم

این صفحه نقطهٔ شروع شناسایی سامانه است: پروژهٔ مسئول، مسیر درخواست و راهنمای هر حوزه را نشان می‌دهد. رفتار نهایی را با کد و تنظیمات محیط مقصد تطبیق دهید.

## پروژه‌ها و مسئولیت‌ها

| پروژه | مسئولیت | نقطهٔ ورود |
|---|---|---|
| `Shop/` | فروشگاه عمومی، صفحات مشتری، API حساب، سفارش و پرداخت | `Shop/Program.cs`، `Shop/Controllers/`، `Shop/Views/` |
| `Admin/` | پنل مدیریت فروشگاه، انبار، محتوا و کاربران | `Admin/Program.cs`، `Admin/Areas/`، `Admin/Controllers/` |
| `Data/` | مدل دامنه، قراردادها، عملیات داده و اتصال به SQL Server | `Data/Application/`، `Data/Domain/`، `Data/Infrastructure/` |
| `Cdn/` | برنامهٔ مستقل ارائهٔ فایل‌های ثابت محتوا | `Cdn/Program.cs` و `Cdn/wwwroot/content/` |

چهار پروژه در `Shop.sln` هستند و در فایل‌های پروژه هدف `.NET 10` دارند. Shop و Admin به Data ارجاع دارند؛ Cdn پروژهٔ مستقلی است. نشانی عملیاتی فایل‌ها و محل ذخیرهٔ بارگذاری‌شده به تنظیمات محیط وابسته است؛ [راهنمای رسانه](../media/images.md) را ببینید.

## مسیر درخواست و داده

```text
مرورگر → route / Controller در Shop یا Admin → قرارداد کاربردی در Data/Application
       → پیاده‌سازی در Data/Infrastructure → ShopDbContext → SQL Server
       ← پاسخ API یا View ← JavaScript و CSS صفحه
```

ثبت سرویس‌های مشترک و اتصال SQL Server در `Data/Infrastructure/DependencyInjection.cs` و ثبت سرویس‌های مختص هر برنامه در `Shop/Program.cs` و `Admin/Program.cs` است. entityها در `Data/Domain/` و نگاشت جداول و روابط در `Data/Infrastructure/Persistence/ShopDbContext.cs` قرار دارند. برخی adapterهای مخصوص فروشگاه در `Shop/Services/` هستند. Controller، route و مجوز را در [نقشهٔ مسیرها](routing.md) و منبع داده و مرز هر لایه را در [منابع داده](data-sources.md) دنبال کنید.

## مرزها و قواعد کار

| مرز | مسئولیت و قاعده |
|---|---|
| HTTP و هویت | Shop و Admin ورودی، نشست، مجوز و پاسخ HTTP را مدیریت می‌کنند. مجوز هر endpoint را از کنترلر و پیکربندی همان برنامه بررسی کنید؛ دسترسی به یک صفحه به معنی مجوز همهٔ عملیات آن نیست. |
| عملیات و داده | قرارداد عملیات در `Data/Application/` و خواندن، ذخیره و تراکنش در `Data/Infrastructure/` است. Controllerهای Shop و Admin برای عملیات داده از قراردادها استفاده می‌کنند؛ مرز تفصیلی در [منابع داده](data-sources.md) است. |
| مدل و پایگاه | entity در `Data/Domain/` و نگاشت EF در `ShopDbContext` قرار دارد. تغییر schema باید با مدل، برنامهٔ مصرف‌کننده و migration هماهنگ باشد؛ اجرای migration در هر محیط جداگانه بررسی می‌شود. |
| رابط و مالکیت | View و asset هر برنامه مالک رابط همان برنامه‌اند. قبل از تغییر component، مالک و ترتیب بارگذاری را از `tools/ui-owners.json` و [راهنمای رابط](../frontend/README.md) پیدا کنید. |
| اطلاعات مرورگر | state مرورگر برای تعامل است؛ هویت کاربر از نشست و قیمت، موجودی و مالکیت سفارش از سرور بررسی می‌شوند. |
| رسانه و محتوا | فایل‌های رابط و محتوای CDN مسیرهای جدا دارند. آپلود از مسیر مدیریت و سرویس رسانه انجام می‌شود؛ مسیر فایل ذخیره‌شده را با URL نهایی یکی فرض نکنید. |

برای هر تغییر، راهنمای حوزهٔ مسئول را به‌روز کنید، خروجی ساخت و فایل موقت را خارج از checkout نگه دارید و بررسی‌های متناسب را طبق [روند کار](../AGENTS.md) و [کیفیت](../development/quality.md) اجرا کنید.

## یافتن قابلیت

| قابلیت | شروع در کد | راهنما |
|---|---|---|
| کاتالوگ، جست‌وجو و محصول | `Shop/Controllers/ProductController.cs`، `Shop/Services/DatabaseCatalogSource.cs` | [کاتالوگ](../store/catalog.md)، [محصول](../store/product.md) |
| طرح، قیمت و موجودی | `Shop/Services/DatabaseSalesPlanSource.cs`، `Data/Application/Store/`، `Data/Infrastructure/Warehouse/` | [طرح‌های فروش](../store/sales-plans.md)، [مدیریت](../admin/README.md) |
| حساب، ورود و نشانی | `Shop/Controllers/Account/`، `Data/Infrastructure/Account/`، `Data/Infrastructure/Identity/` | [حساب](../account/profile.md) |
| سبد، کوپن و ثبت سفارش | `Shop/Controllers/Account/AccountCartController.cs`، `Shop/Controllers/Account/AccountCheckoutController.cs`، `Data/Infrastructure/Account/AccountCheckoutData.cs` | [سبد و checkout](../store/cart.md) |
| پرداخت | `Shop/Controllers/PaymentController.cs`، `Data/Infrastructure/Payments/PaymentService.cs` | [پرداخت](../store/payment.md) |
| عملیات فروشگاه و انبار | `Admin/Areas/Store/`، `Admin/Areas/Warehouse/`، `Data/Infrastructure/Store/` و `Data/Infrastructure/Warehouse/` | [پنل مدیریت](../admin/README.md) |
| مجله و صفحه‌های محتوایی | `Shop/Controllers/MagazineController.cs` و کنترلرهای محتوای Admin | [محتوا](../content/pages.md) |
| تصویر و بارگذاری رسانه | `Admin/Areas/Store/Controllers/Api/StoreMediaUploadApiController.cs`، `Data/Infrastructure/Ftp/` | [رسانه](../media/images.md) |
| SEO و crawl | `Shop/Controllers/SeoController.cs`، `Shop/Seo/` | [SEO](../seo/metadata.md) |
| رابط مشترک و مالک فایل | `Shop/wwwroot/`، `Admin/wwwroot/`، `tools/ui-owners.json` | [رابط کاربری](../frontend/README.md) |

## جریان خرید

کالا و طرح از داده‌های فروشگاه و انبار خوانده می‌شوند. انتخاب‌ها ابتدا در سبد مرورگر و سپس برای کاربر واردشده در سبد حساب ذخیره می‌شوند. `POST /api/account/checkout` سبد و نشانی متعلق به حساب را می‌خواند، قیمت و موجودی را بررسی می‌کند و سفارش و اقلام را در تراکنش ثبت می‌کند. مبلغ و وضعیت پرداخت را نباید از state مرورگر نتیجه گرفت؛ جزئیات در [سبد](../store/cart.md) و [پرداخت](../store/payment.md) آمده است.

در ثبت سرویس فعلی، درگاه پرداخت `UnconfiguredPaymentGateway` است؛ وجود گزینهٔ پرداخت به معنی اتصال عملیاتی به بانک نیست. موجودی سفارشِ در انتظار پرداخت رزرو نمی‌شود.

## پایگاه، محیط و بررسی

SQL Server منبع دادهٔ برنامه است؛ ساختار و سابقهٔ migration در [دیتابیس](database.md) ثبت شده‌اند. موجودبودن فایل migration، اجرای آن در پایگاه مقصد را ثابت نمی‌کند؛ marker، schema و نسخهٔ مستقر برنامه را جداگانه بررسی کنید. دادهٔ آزمایشی و نتایج تاریخی را وضعیت زنده فرض نکنید.

برای راه‌اندازی، مسیر خروجی ساخت، محیط و اطلاعات اتصال، [setup](../development/setup.md) و برای کنترل‌ها [کیفیت](../development/quality.md) را ببینید. مقادیر محرمانه را در مستندات ثبت نکنید.

[معماری](README.md) · [فهرست کل مستندات](../README.md)

بازبینی ساختار و نقاط ورود: ۳ دسامبر ۲۰۲۶.
