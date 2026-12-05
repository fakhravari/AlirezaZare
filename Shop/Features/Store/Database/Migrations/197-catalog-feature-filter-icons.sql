SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'197-catalog-feature-filter-icons')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'196-payment-institution-logo-required')
            THROW 51970, 'Migration 196 must be applied first.', 1;
        IF COL_LENGTH(N'Store.CatalogFeature', N'IconClass') IS NULL
            ALTER TABLE [Store].[CatalogFeature] ADD [IconClass] varchar(100) NULL;
        EXEC(N'UPDATE [Store].[CatalogFeature] SET [IconClass] = CASE [Name]
            WHEN N''رنگ'' THEN ''bi-palette''
            WHEN N''تعداد سرعت'' THEN ''bi-speedometer2''
            WHEN N''روش آزمون'' THEN ''bi-search''
            WHEN N''روش گرمایش'' THEN ''bi-thermometer-half''
            WHEN N''ساختار چراغ'' THEN ''bi-lightbulb''
            WHEN N''ساختار مجموعه'' THEN ''bi-box-seam''
            WHEN N''فرم ابزار'' THEN ''bi-tools''
            WHEN N''فرم تستر'' THEN ''bi-search''
            WHEN N''فرم دستگاه'' THEN ''bi-gear''
            WHEN N''لوازم پیشنهادی'' THEN ''bi-box-seam''
            WHEN N''منبع تغذیه یا شیوهٔ عملکرد'' THEN ''bi-plug''
            WHEN N''نوع ابزار'' THEN ''bi-tools''
            WHEN N''نوع ابزار دستی'' THEN ''bi-tools''
            WHEN N''نوع روشنایی'' THEN ''bi-lightbulb''
            WHEN N''نوع سه‌نظام'' THEN ''bi-gear''
            WHEN N''نوع سوراخ‌کاری'' THEN ''bi-tools''
            WHEN N''نوع نمایش'' THEN ''bi-eye''
            WHEN N''نکتهٔ انتخاب'' THEN ''bi-check-circle''
            WHEN N''نکتهٔ ایمنی'' THEN ''bi-shield-check''
            WHEN N''کاربری'' THEN ''bi-grid''
            WHEN N''کاربری روشنایی'' THEN ''bi-lightbulb''
            WHEN N''کنترل فرایند'' THEN ''bi-sliders''
            WHEN N''کار اندازه‌گیری'' THEN ''bi-rulers''
            ELSE ''bi-sliders'' END
            WHERE [IdParent] IS NULL AND ([IconClass] IS NULL OR LEN(LTRIM(RTRIM([IconClass]))) = 0)');
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'197-catalog-feature-filter-icons');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
