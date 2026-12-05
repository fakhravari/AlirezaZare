SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'195-brand-logo-and-sort-order')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'194-category-parent-column')
            THROW 51950, 'Migration 194 must be applied first.', 1;
        IF COL_LENGTH(N'Store.Brand', N'LogoPath') IS NULL OR COL_LENGTH(N'Store.Brand', N'SortOrder') IS NOT NULL
            THROW 51951, 'The brand table is not in the expected state.', 1;
        UPDATE [Store].[Brand] SET [LogoPath] = N'content/brands/brand-placeholder.svg' WHERE [LogoPath] IS NULL OR LEN(LTRIM(RTRIM([LogoPath]))) = 0;
        ALTER TABLE [Store].[Brand] ALTER COLUMN [LogoPath] nvarchar(500) NOT NULL;
        ALTER TABLE [Store].[Brand] ADD [SortOrder] int NOT NULL CONSTRAINT [DF_Store_Brand_SortOrder] DEFAULT (0);
        ALTER TABLE [Store].[Brand] ADD CONSTRAINT [CK_Store_Brand_LogoPath] CHECK (LEN(LTRIM(RTRIM([LogoPath]))) > 0);
        EXEC(N'ALTER TABLE [Store].[Brand] ADD CONSTRAINT [CK_Store_Brand_SortOrder] CHECK ([SortOrder] >= 0)');
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'195-brand-logo-and-sort-order');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
