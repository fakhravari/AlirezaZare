SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'198-category-feature-filter-settings')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'197-catalog-feature-filter-icons')
            THROW 51980, 'Migration 197 must be applied first.', 1;
        IF OBJECT_ID(N'[Store].[CategoryFeatureFilterSetting]', N'U') IS NULL
        BEGIN
            CREATE TABLE [Store].[CategoryFeatureFilterSetting]
            (
                [IdCategory] bigint NOT NULL,
                [IdFeature] bigint NOT NULL,
                [IsVisible] bit NOT NULL,
                CONSTRAINT [PK_CategoryFeatureFilterSetting] PRIMARY KEY ([IdCategory], [IdFeature]),
                CONSTRAINT [FK_CategoryFeatureFilterSetting_Category] FOREIGN KEY ([IdCategory]) REFERENCES [Store].[Category] ([Id]),
                CONSTRAINT [FK_CategoryFeatureFilterSetting_Feature] FOREIGN KEY ([IdFeature]) REFERENCES [Store].[CatalogFeature] ([Id])
            );
            CREATE INDEX [IX_CategoryFeatureFilterSetting_Feature] ON [Store].[CategoryFeatureFilterSetting] ([IdFeature]);
        END;
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'198-category-feature-filter-settings');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
