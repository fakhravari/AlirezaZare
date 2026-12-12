SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'222-product-code-prefix')
    BEGIN
        ALTER TABLE [Store].[SiteSetting] ADD [ProductCodePrefix] varchar(20) NOT NULL CONSTRAINT [DF_Store_SiteSetting_ProductCodePrefix] DEFAULT ('bsp');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'222-product-code-prefix');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
