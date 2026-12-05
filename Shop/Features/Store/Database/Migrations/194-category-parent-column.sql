SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'194-category-parent-column')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'193-remove-product-purchase-limit')
            THROW 51940, 'Migration 193 must be applied first.', 1;
        IF COL_LENGTH(N'Store.Category', N'IdParentCategory') IS NULL OR COL_LENGTH(N'Store.Category', N'IdParent') IS NOT NULL
            THROW 51941, 'The category parent column is not in the expected state.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_modules WHERE definition LIKE N'%IdParentCategory%')
            THROW 51942, 'A SQL module references IdParentCategory; update it before renaming the column.', 1;
        EXEC sys.sp_rename N'Store.Category.IdParentCategory', N'IdParent', N'COLUMN';
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'194-category-parent-column');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
