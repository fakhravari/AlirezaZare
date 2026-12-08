SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL OR OBJECT_ID(N'[Store].[CatalogFeature]', N'U') IS NULL
        THROW 52030, 'Store.SchemaMigration and Store.CatalogFeature are required.', 1;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'203-catalog-feature-kind-name-unique')
    BEGIN
        IF EXISTS (SELECT 1 FROM [Store].[CatalogFeature] GROUP BY [Kind], [Name] HAVING COUNT(*) > 1)
            THROW 52031, 'Duplicate catalog feature names and kinds must be resolved before this migration.', 1;
        IF EXISTS (SELECT 1 FROM sys.indexes WHERE [object_id] = OBJECT_ID(N'[Store].[CatalogFeature]') AND [name] = N'UQ_Store_CatalogFeature_Kind_Name')
            DROP INDEX [UQ_Store_CatalogFeature_Kind_Name] ON [Store].[CatalogFeature];
        ALTER TABLE [Store].[CatalogFeature] ADD CONSTRAINT [UQ_Store_CatalogFeature_Kind_Name] UNIQUE ([Kind], [Name]);
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'203-catalog-feature-kind-name-unique');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
