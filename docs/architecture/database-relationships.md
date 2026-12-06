# نقشهٔ روابط پایگاه داده

این راهنما مدل دادهٔ فروشگاه و انبار را در هشت حوزه توضیح می‌دهد. هدف، پیدا کردن جدول‌های اصلی و دنبال کردن ارتباط آن‌هاست؛ این سند فهرست کامل ستون‌ها، همهٔ قیدها یا تصویری از داده‌های یک محیط زنده نیست. مرجع نگاشت برنامه [`ShopDbContext`](../../Data/Infrastructure/Persistence/ShopDbContext.cs) و مرجع تصمیم‌های schema و تاریخچهٔ migrationها [مدل و زیرساخت پایگاه داده](database.md) است. وضعیت هر پایگاه و نسخهٔ مستقر باید مستقل بررسی شود.

## راهنمای خواندن

در هر نمودار، پیکان از جدول دارای کلید خارجی به جدول مرجع می‌رود و نام روی پیکان نام ستون یا ستون‌های کلید خارجی است. یک جدول وابسته می‌تواند ردیف‌های متعدد داشته باشد که به یک ردیف مرجع اشاره می‌کنند؛ نمودار به‌تنهایی اجباری یا اختیاری بودن رابطه، یکتایی یا رفتار حذف را مشخص نمی‌کند. برای آن‌ها به property و نگاشت EF و schema واقعی مراجعه کنید. نام جدول‌ها به صورت `Schema.Table` نوشته شده است.

## نمای کلی

```mermaid
flowchart LR
    A["حساب مشتری"] --- B["سبد و سفارش"]
    B --- C["پرداخت و تخفیف"]
    B --- D["کالا و کاتالوگ"]
    B --- E["قیمت و طرح فروش"]
    B --- F["انبار و موجودی"]
    D --- E
    D --- F
    G["مدیریت و دسترسی"] --- F
    H["محتوا و جغرافیا"] --- A
    H --- D
```

خط‌های این نمای کلی، ارتباط مفهومی حوزه‌ها هستند؛ نمودارهای بعدی روابط جدول‌ها را نشان می‌دهند.

## ۱. حساب مشتری

```mermaid
flowchart LR
    Address["Account.Address"] -->|IdProfile| Profile["Account.Profile"]
    Address -->|IdCity, IdProvince, IdCountry| City["Geo.City"]
    Favorite["Account.Favorite"] -->|IdProfile| Profile
    Favorite -->|IdProduct| Product["Warehouse.Product"]
    Compare["Account.CompareItem"] -->|IdProfile| Profile
    Compare -->|IdProduct| Product
    Message["Account.Message"] -->|IdProfile| Profile
    Search["Account.RecentSearch"] -->|IdProfile| Profile
    Alert["Account.PriceAlert"] -->|IdProfile| Profile
    Alert -->|IdProduct| Product
```

`Profile` هویت داده‌ای مشتری در این حوزه است. علاقه‌مندی، مقایسه و هشدار قیمت، مشتری را به کالا مرتبط می‌کنند؛ نشانی علاوه بر پروفایل به مراجع جغرافیایی وابسته است. جزئیات رفتار حساب در [راهنمای حساب](../account/README.md) است.

## ۲. سبد و سفارش

```mermaid
flowchart LR
    Cart["Account.Cart"] -->|IdProfile| Profile["Account.Profile"]
    CartItem["Account.CartItem"] -->|IdCart| Cart
    CartItem -->|IdProduct| Product["Warehouse.Product"]
    CartItem -->|IdProduct, IdVariant| Variant["Warehouse.ProductVariant"]
    CartItem -->|IdSalesPlan| Plan["Warehouse.SalesPlanReference"]
    Accessory["Account.CartAccessory"] -->|IdCart| Cart
    Accessory -->|IdProductAccessory| ProductAccessory["Store.ProductAccessory"]
    Order["Store.Order"] -->|IdProfile| Profile
    Order -->|IdAddress| Address["Account.Address"]
    OrderItem["Store.OrderItem"] -->|IdOrder| Order
    OrderItem -->|IdProduct| Product
    OrderItem -->|IdProduct, IdVariant| Variant
    OrderItem -->|IdSalesPlan| Plan
    OrderItem -->|IdPriceVersion| Price["Store.PriceVersion"]
```

سبد و سفارش ساختارهای جداگانه‌اند. ردیف سبد کالا، تنوع و طرح فروش را مشخص می‌کند؛ ردیف سفارش علاوه بر آن‌ها به نسخهٔ قیمت ارجاع دارد. متعلقات سبد با کلید سبد، کالا، طرح و رابطهٔ متعلقه گروه‌بندی می‌شوند و رابطهٔ آن‌ها به شکل ردیف فرزند `CartItem` نمایش داده نشده است. جزئیات عملیاتی در [سبد](../store/cart.md) و [پرداخت](../store/payment.md) قرار دارد.

## ۳. پرداخت و تخفیف

```mermaid
flowchart LR
    Attempt["Store.PaymentAttempt"] -->|IdOrder| Order["Store.Order"]
    Attempt -->|IdStatus| PayStatus["Store.PaymentAttemptStatus"]
    Order -->|IdStatus| OrderStatus["Store.OrderStatus"]
    Order -->|IdBank| Bank["Store.Bank"]
    Order -->|IdCoupon| Coupon["Store.Coupon"]
    Usage["Store.CouponUsage"] -->|IdCoupon| Coupon
    Usage -->|IdCustomerOrder| Order
    Coupon -->|IdProfile| Profile["Account.Profile"]
```

وضعیت سفارش و وضعیت تلاش پرداخت دو مرجع جدا هستند. `PaymentAttempt` به سفارش مربوط است و `CouponUsage` مصرف کد را به سفارش و کد مرتبط می‌کند. نمودار به معنی موفق بودن پرداخت یا وجود دادهٔ نمونه در محیط فعلی نیست؛ قرارداد رفتار در [پرداخت](../store/payment.md) توضیح داده شده است.

## ۴. کالا و کاتالوگ

```mermaid
flowchart LR
    Product["Warehouse.Product"] -->|IdCategory| Category["Store.Category"]
    Product -->|IdBrand| Brand["Store.Brand"]
    Variant["Warehouse.ProductVariant"] -->|IdProduct| Product
    FeatureValue["Store.ProductCatalogFeatureValue"] -->|IdProduct| Product
    FeatureValue -->|IdFeature, Kind| Feature["Store.CatalogFeature"]
    FeatureValue -->|IdFeatureValue| Feature
    Asset["Store.ProductAsset"] -->|IdProduct| Product
    Asset -->|IdMediaType| MediaType["Store.ProductMediaType"]
    Feedback["Store.ProductFeedback"] -->|IdProduct| Product
```

جدول پایهٔ کالا در schema انبار است و دسته، برند و داده‌های نمایشی آن در schema فروشگاه‌اند. `CatalogFeature` هم ویژگی و هم مقدار فرزند آن را نمایش می‌دهد؛ جدول تخصیص به هر دو ارجاع دارد. شرح قرارداد و ساختار درخت در [پایگاه داده](database.md) و رفتار محصول در [محصول](../store/product.md) است.

## ۵. قیمت و طرح فروش

```mermaid
flowchart LR
    Offer["Store.ProductSalesPlanOffer"] -->|IdProduct| Product["Warehouse.Product"]
    Offer -->|IdSalesPlan| Plan["Warehouse.SalesPlanReference"]
    VariantOffer["Store.ProductVariantSalesPlanOffer"] -->|IdVariant| Variant["Warehouse.ProductVariant"]
    VariantOffer -->|IdSalesPlan| Plan
    Price["Store.PriceVersion"] -->|IdProduct| Product
    Price -->|IdVariant, IdProduct| Variant
    Price -->|IdSalesPlan| Plan
    OrderItem["Store.OrderItem"] -->|IdPriceVersion| Price
```

پیشنهاد فروش کالا و پیشنهاد تنوع هرکدام به طرح فروش مرتبط‌اند. `PriceVersion` ثبت قیمت را به کالا، تنوع و طرح متصل می‌کند و `OrderItem` به نسخهٔ قیمت ارجاع می‌دهد. قواعد و محدودیت‌های قیمت را در [طرح‌های فروش](../store/sales-plans.md) و [محصول](../store/product.md) دنبال کنید.

## ۶. انبار و موجودی

```mermaid
flowchart LR
    Variant["Warehouse.ProductVariant"] -->|IdProduct| Product["Warehouse.Product"]
    Item["Warehouse.InventoryItem"] -->|IdProduct| Product
    Item -->|IdVariant, IdProduct| Variant
    Balance["Warehouse.StockBalance"] -->|IdInventoryItem| Item
    Balance -->|IdWarehouse| Warehouse["Warehouse.Warehouse"]
    Balance -->|IdSalesPlanReference| Plan["Warehouse.SalesPlanReference"]
    Voucher["Warehouse.Voucher"] -->|IdWarehouse| Warehouse
    Line["Warehouse.VoucherLine"] -->|IdVoucher| Voucher
    Line -->|IdInventoryItem| Item
    Movement["Warehouse.StockMovement"] -->|IdVoucherLine| Line
    Movement -->|IdInventoryItem| Item
    Order["Store.Order"] -->|IdVoucher| Voucher
```

`InventoryItem` کالای قابل نگهداری را به محصول و تنوع مرتبط می‌کند. `StockBalance` مانده را در ارتباط با انبار و طرح فروش نگه می‌دارد؛ سند، ردیف سند و گردش، مسیر ثبت عملیات انبار را تشکیل می‌دهند. اتصال سفارش به سند به معنی وجود سند برای همهٔ سفارش‌ها نیست. برای مسیرهای اجرایی، [راهنمای مدیریت](../admin/README.md) و کد `Data/Infrastructure/Warehouse/` را ببینید.

## ۷. مدیریت و دسترسی

```mermaid
flowchart LR
    UserRole["Admin.SystemUserRole"] -->|IdUser| User["Admin.SystemUser"]
    UserRole -->|IdRole| Role["Admin.Role"]
    RolePermission["Admin.RolePermission"] -->|IdRole| Role
    RolePermission -->|IdPermission| Permission["Admin.Permission"]
    UserWarehouse["Admin.SystemUserWarehouse"] -->|IdUser| User
    UserWarehouse -->|IdWarehouse| Warehouse["Warehouse.Warehouse"]
```

دو جدول واسط، ارتباط کاربران با نقش‌ها و نقش‌ها با مجوزها را نگه می‌دارند. جدول سوم کاربران مدیریت را به انبارها مرتبط می‌کند. این مدل کاربران مدیریت را با پروفایل مشتری یکی فرض نمی‌کند.

## ۸. محتوا و جغرافیا

```mermaid
flowchart LR
    Article["Mag.MagazineArticle"] -->|IdCategory| Category["Mag.ArticleCategory"]
    Section["Mag.MagazineArticleSection"] -->|IdMagazineArticle| Article
    Source["Mag.MagazineArticleSource"] -->|IdMagazineArticle| Article
    Interaction["Account.ArticleInteraction"] -->|IdMagazineArticle| Article
    Interaction -->|IdProfile| Profile["Account.Profile"]
    Province["Geo.Province"] -->|IdCountry| Country["Geo.Country"]
    City["Geo.City"] -->|IdProvince| Province
    City -->|IdCountry| Country
    Address["Account.Address"] -->|IdCity, IdProvince, IdCountry| City
```

مقاله بخش‌ها و منابع خود را دارد و تعامل مقاله به مقاله و پروفایل مرتبط است. نشانی از رابطهٔ مرکب شهر، استان و کشور استفاده می‌کند؛ فقط نمایش نام شهر برای درک قید کامل کافی نیست. رفتار محتوا در [راهنمای محتوا](../content/README.md) آمده است.

## مسیر نمونه: از سبد تا انبار

۱. مشتری در `Account.Profile` شناخته می‌شود و سبد او در `Account.Cart` قرار می‌گیرد.
۲. `Account.CartItem` کالا، تنوع و طرح فروش انتخاب‌شده را به سبد وصل می‌کند.
۳. در مسیر ثبت سفارش، `Store.Order` و ردیف‌های `Store.OrderItem` استفاده می‌شوند؛ ردیف سفارش به `Store.PriceVersion` اشاره می‌کند.
۴. نتیجهٔ هر تلاش پرداخت در `Store.PaymentAttempt` و وضعیت‌های مرجع مربوط پیگیری می‌شود.
۵. در مسیر ارسال سفارش پرداخت‌شده، ارتباط سند انبار و عملیات موجودی از سرویس‌های انبار دنبال می‌شود؛ وجود یک رابطهٔ مدل به‌تنهایی وقوع موفق عملیات را اثبات نمی‌کند.

نقاط شروع بررسی کد: `Data/Infrastructure/Account/AccountCheckoutData.cs`، `Data/Infrastructure/Payments/PaymentService.cs`، `Data/Infrastructure/Warehouse/StorePaidOrderDispatchData.cs` و `Data/Infrastructure/Warehouse/WarehouseStockLedger.cs`. برای بررسی فیزیکی، schema و migrationهای اعمال‌شده روی همان پایگاه را با مدل تطبیق دهید.
