SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'218-remove-legacy-product-purchase-limit')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'193-remove-product-purchase-limit')
            THROW 52180, 'Migration 193 is required.', 1;
        DROP TABLE IF EXISTS [Store].[LegacyProductPurchaseLimit];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'218-remove-legacy-product-purchase-limit');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
