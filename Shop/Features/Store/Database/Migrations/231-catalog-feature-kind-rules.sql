SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'231-catalog-feature-kind-rules')
    BEGIN
        IF COL_LENGTH(N'Store.CatalogFeatureKind', N'IsPriceVariant') IS NOT NULL
            THROW 52310, 'Catalog feature kind rules already exist without the migration marker.', 1;
        ALTER TABLE [Store].[CatalogFeatureKind] ADD [IsPriceVariant] bit NULL, [MaxFeatureNameLength] int NULL, [MaxValueNameLength] int NULL;
        EXEC(N'UPDATE [Store].[CatalogFeatureKind] SET [IsPriceVariant] = CASE [Id] WHEN 1 THEN 1 WHEN 2 THEN 0 END, [MaxFeatureNameLength] = CASE [Id] WHEN 1 THEN 80 WHEN 2 THEN 200 END, [MaxValueNameLength] = CASE [Id] WHEN 1 THEN 100 WHEN 2 THEN 300 END;');
        EXEC(N'IF EXISTS (SELECT 1 FROM [Store].[CatalogFeatureKind] WHERE [IsPriceVariant] IS NULL OR [MaxFeatureNameLength] IS NULL OR [MaxValueNameLength] IS NULL) THROW 52311, ''A feature kind has no known rules.'', 1;');
        EXEC(N'ALTER TABLE [Store].[CatalogFeatureKind] ALTER COLUMN [IsPriceVariant] bit NOT NULL; ALTER TABLE [Store].[CatalogFeatureKind] ALTER COLUMN [MaxFeatureNameLength] int NOT NULL; ALTER TABLE [Store].[CatalogFeatureKind] ALTER COLUMN [MaxValueNameLength] int NOT NULL;');
        EXEC(N'ALTER TABLE [Store].[CatalogFeatureKind] WITH CHECK ADD CONSTRAINT [CK_Store_CatalogFeatureKind_NameLengths] CHECK ([MaxFeatureNameLength] BETWEEN 1 AND 200 AND [MaxValueNameLength] BETWEEN 1 AND 300);');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'231-catalog-feature-kind-rules');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
