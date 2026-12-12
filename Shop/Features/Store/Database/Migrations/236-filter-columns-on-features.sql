SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'236-filter-columns-on-features')
    BEGIN
        IF COL_LENGTH(N'Store.AttributeDefinition', N'FilterColumns') IS NOT NULL OR COL_LENGTH(N'Store.CatalogFeature', N'FilterColumns') IS NOT NULL THROW 52360, 'FilterColumns exists without migration marker.', 1;
        ALTER TABLE [Store].[AttributeDefinition] ADD [FilterColumns] tinyint NOT NULL CONSTRAINT [DF_Store_AttributeDefinition_FilterColumns] DEFAULT (2);
        ALTER TABLE [Store].[CatalogFeature] ADD [FilterColumns] tinyint NOT NULL CONSTRAINT [DF_Store_CatalogFeature_FilterColumns] DEFAULT (2);
        EXEC sys.sp_executesql N'
            UPDATE [Store].[AttributeDefinition] SET [FilterColumns] = 1 WHERE [AttributeKey] IN (N''category'', N''availability'');
            IF NOT EXISTS (SELECT 1 FROM [Store].[AttributeDefinition] WHERE [AttributeKey] = N''sales-plan'')
                INSERT [Store].[AttributeDefinition] ([AttributeKey], [Label], [FilterKey], [IsFilterable], [IsHighlight], [IsActive], [FilterColumns]) VALUES (N''sales-plan'', N''طرح فروش'', N''salesPlan'', 1, 0, 1, 1);
            ALTER TABLE [Store].[AttributeDefinition] ADD CONSTRAINT [CK_Store_AttributeDefinition_FilterColumns] CHECK ([FilterColumns] IN (1, 2));
            ALTER TABLE [Store].[CatalogFeature] ADD CONSTRAINT [CK_Store_CatalogFeature_FilterColumns] CHECK ([FilterColumns] IN (1, 2));';
        IF COL_LENGTH(N'Store.SiteSetting', N'FilterLayoutJson') IS NOT NULL
        BEGIN
            EXEC sys.sp_executesql N'
                IF EXISTS (SELECT 1 FROM [Store].[SiteSetting] CROSS APPLY OPENJSON([FilterLayoutJson]) AS setting WHERE (setting.[type] <> 2 OR TRY_CONVERT(int, setting.[value]) IS NULL OR TRY_CONVERT(int, setting.[value]) NOT IN (1, 2)) OR (NOT EXISTS (SELECT 1 FROM [Store].[AttributeDefinition] AS attribute WHERE attribute.[AttributeKey] = (CASE setting.[key] WHEN N''product-group'' THEN N''category'' ELSE setting.[key] END) COLLATE DATABASE_DEFAULT) AND NOT EXISTS (SELECT 1 FROM [Store].[CatalogFeature] AS feature WHERE setting.[key] COLLATE DATABASE_DEFAULT = N''feature-'' + CONVERT(nvarchar(20), feature.[Id]) AND feature.[IdParent] IS NULL))) THROW 52361, ''Unrecognized filter layout; migration cannot discard it.'', 1;
                UPDATE attribute SET [FilterColumns] = CONVERT(tinyint, setting.[value]) FROM [Store].[AttributeDefinition] AS attribute CROSS JOIN [Store].[SiteSetting] AS site CROSS APPLY OPENJSON(site.[FilterLayoutJson]) AS setting WHERE attribute.[AttributeKey] = (CASE setting.[key] WHEN N''product-group'' THEN N''category'' ELSE setting.[key] END) COLLATE DATABASE_DEFAULT;
                UPDATE feature SET [FilterColumns] = CONVERT(tinyint, setting.[value]) FROM [Store].[CatalogFeature] AS feature CROSS JOIN [Store].[SiteSetting] AS site CROSS APPLY OPENJSON(site.[FilterLayoutJson]) AS setting WHERE feature.[IdParent] IS NULL AND setting.[key] COLLATE DATABASE_DEFAULT = N''feature-'' + CONVERT(nvarchar(20), feature.[Id]);
                ALTER TABLE [Store].[SiteSetting] DROP CONSTRAINT [CK_Store_SiteSetting_FilterLayoutJson];
                ALTER TABLE [Store].[SiteSetting] DROP CONSTRAINT [DF_Store_SiteSetting_FilterLayoutJson];
                ALTER TABLE [Store].[SiteSetting] DROP COLUMN [FilterLayoutJson];';
        END;
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'236-filter-columns-on-features');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
