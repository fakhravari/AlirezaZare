SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'228-store-catalog-feature-kinds')
    BEGIN
        IF OBJECT_ID(N'Store.CatalogFeatureKind', N'U') IS NOT NULL
            THROW 52280, 'Store.CatalogFeatureKind already exists without its migration marker.', 1;
        CREATE TABLE [Store].[CatalogFeatureKind]
        (
            [Id] tinyint NOT NULL CONSTRAINT [PK_Store_CatalogFeatureKind] PRIMARY KEY,
            [Name] nvarchar(100) NOT NULL,
            [SortOrder] int NOT NULL
        );
        INSERT INTO [Store].[CatalogFeatureKind] ([Id], [Name], [SortOrder]) VALUES (1, N'تنوع قیمتی', 1), (2, N'ویژگی نمایشی و جست‌وجو', 2);
        IF EXISTS (SELECT 1 FROM [Store].[CatalogFeature] feature WHERE NOT EXISTS (SELECT 1 FROM [Store].[CatalogFeatureKind] kind WHERE kind.[Id] = feature.[Kind]))
            THROW 52281, 'A catalog feature has an unknown kind.', 1;
        ALTER TABLE [Store].[CatalogFeature] WITH CHECK ADD CONSTRAINT [FK_Store_CatalogFeature_Kind] FOREIGN KEY ([Kind]) REFERENCES [Store].[CatalogFeatureKind] ([Id]);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'228-store-catalog-feature-kinds');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
