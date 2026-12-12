SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'234-catalog-feature-kind-references')
    BEGIN
        IF (SELECT COUNT(*) FROM [Store].[CatalogFeatureKind] WHERE [IsPriceVariant] = 1) <> 1 OR (SELECT COUNT(*) FROM [Store].[CatalogFeatureKind] WHERE [IsPriceVariant] = 0) <> 1
            THROW 52340, 'Exactly one catalog feature kind must exist for each category.', 1;
        IF EXISTS (SELECT 1 FROM [Store].[ProductCatalogFeatureValue] link JOIN [Store].[CatalogFeatureKind] kind ON kind.[Id] = link.[Kind] WHERE kind.[IsPriceVariant] <> 0)
            THROW 52341, 'A product feature has a price variant kind.', 1;
        IF EXISTS (SELECT 1 FROM [Store].[VariantCatalogFeatureValue] link JOIN [Store].[CatalogFeatureKind] kind ON kind.[Id] = link.[Kind] WHERE kind.[IsPriceVariant] <> 1)
            THROW 52342, 'A variant feature has a display kind.', 1;
        ALTER TABLE [Store].[CatalogFeatureKind] ADD CONSTRAINT [UQ_Store_CatalogFeatureKind_Id_IsPriceVariant] UNIQUE ([Id], [IsPriceVariant]);
        CREATE UNIQUE INDEX [UX_Store_CatalogFeatureKind_IsPriceVariant] ON [Store].[CatalogFeatureKind] ([IsPriceVariant]);
        ALTER TABLE [Store].[CatalogFeature] DROP CONSTRAINT [CK_Store_CatalogFeature_Kind];
        ALTER TABLE [Store].[ProductCatalogFeatureValue] DROP CONSTRAINT [CK_Store_ProductCatalogFeatureValue_Kind];
        ALTER TABLE [Store].[VariantCatalogFeatureValue] DROP CONSTRAINT [CK_Store_VariantCatalogFeatureValue_Kind];
        ALTER TABLE [Store].[ProductCatalogFeatureValue] ADD [IsPriceVariant] bit NOT NULL CONSTRAINT [DF_Store_ProductCatalogFeatureValue_IsPriceVariant] DEFAULT (0);
        ALTER TABLE [Store].[VariantCatalogFeatureValue] ADD [IsPriceVariant] bit NOT NULL CONSTRAINT [DF_Store_VariantCatalogFeatureValue_IsPriceVariant] DEFAULT (1);
        EXEC(N'ALTER TABLE [Store].[ProductCatalogFeatureValue] WITH CHECK ADD CONSTRAINT [CK_Store_ProductCatalogFeatureValue_IsPriceVariant] CHECK ([IsPriceVariant] = 0), CONSTRAINT [FK_Store_ProductCatalogFeatureValue_KindReference] FOREIGN KEY ([Kind], [IsPriceVariant]) REFERENCES [Store].[CatalogFeatureKind] ([Id], [IsPriceVariant]); ALTER TABLE [Store].[VariantCatalogFeatureValue] WITH CHECK ADD CONSTRAINT [CK_Store_VariantCatalogFeatureValue_IsPriceVariant] CHECK ([IsPriceVariant] = 1), CONSTRAINT [FK_Store_VariantCatalogFeatureValue_KindReference] FOREIGN KEY ([Kind], [IsPriceVariant]) REFERENCES [Store].[CatalogFeatureKind] ([Id], [IsPriceVariant]);');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'234-catalog-feature-kind-references');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
