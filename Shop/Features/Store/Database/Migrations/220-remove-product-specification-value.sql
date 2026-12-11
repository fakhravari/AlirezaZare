SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'220-remove-product-specification-value')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'183-catalog-feature-tree')
            THROW 52200, 'Migration 183 is required.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_modules WHERE [definition] LIKE N'%ProductSpecificationValue%')
            THROW 52201, 'A SQL module references ProductSpecificationValue.', 1;
        DROP TABLE IF EXISTS [Store].[ProductSpecificationValue];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'220-remove-product-specification-value');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
