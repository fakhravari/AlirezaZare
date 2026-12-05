SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'196-payment-institution-logo-required')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'195-brand-logo-and-sort-order')
            THROW 51960, 'Migration 195 must be applied first.', 1;
        IF COL_LENGTH(N'Store.Bank', N'LogoPath') IS NULL
            THROW 51961, 'The bank logo column was not found.', 1;
        UPDATE [Store].[Bank]
        SET [LogoPath] = CASE LOWER([Code])
            WHEN 'zarinpal' THEN N'content/payments/zarinpal.svg'
            WHEN 'snappay' THEN N'content/payments/snappay.svg'
            ELSE N'content/payments/payment-placeholder.svg' END
        WHERE [LogoPath] IS NULL OR LEN(LTRIM(RTRIM([LogoPath]))) = 0;
        ALTER TABLE [Store].[Bank] ALTER COLUMN [LogoPath] nvarchar(500) NOT NULL;
        ALTER TABLE [Store].[Bank] ADD CONSTRAINT [CK_Store_Bank_LogoPath] CHECK (LEN(LTRIM(RTRIM([LogoPath]))) > 0);
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'196-payment-institution-logo-required');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
