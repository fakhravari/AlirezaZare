SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL OR OBJECT_ID(N'[Warehouse].[SalesPlanReference]', N'U') IS NULL
        THROW 52020, 'Store.SchemaMigration and Warehouse.SalesPlanReference are required.', 1;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'202-consolidate-sales-plan-identifiers')
    BEGIN
        IF COL_LENGTH(N'Warehouse.SalesPlanReference', N'Code') IS NULL OR COL_LENGTH(N'Warehouse.SalesPlanReference', N'PlanType') IS NULL OR COL_LENGTH(N'Warehouse.SalesPlanReference', N'UpdatedAtUtc') IS NULL
            THROW 52021, 'Expected legacy sales plan columns are missing.', 1;
        IF EXISTS (SELECT 1 FROM [Warehouse].[SalesPlanReference] WHERE LEN([StoreSalesPlanKey]) NOT BETWEEN 1 AND 64 OR [StoreSalesPlanKey] COLLATE Latin1_General_100_BIN2 LIKE '%[^a-z0-9-]%' OR [StoreSalesPlanKey] LIKE '-%' OR [StoreSalesPlanKey] LIKE '%-' OR [StoreSalesPlanKey] LIKE '%--%')
            THROW 52022, 'Existing sales plan identifiers must be valid slugs.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_expression_dependencies AS dependency JOIN sys.sql_modules AS module ON module.object_id = dependency.referencing_id WHERE dependency.referenced_id = OBJECT_ID(N'[Warehouse].[SalesPlanReference]') AND (dependency.referenced_minor_id IN (COLUMNPROPERTY(OBJECT_ID(N'[Warehouse].[SalesPlanReference]'), N'Code', 'ColumnId'), COLUMNPROPERTY(OBJECT_ID(N'[Warehouse].[SalesPlanReference]'), N'PlanType', 'ColumnId'), COLUMNPROPERTY(OBJECT_ID(N'[Warehouse].[SalesPlanReference]'), N'UpdatedAtUtc', 'ColumnId')) OR module.definition LIKE N'%PlanType%' OR module.definition LIKE N'%UpdatedAtUtc%'))
            THROW 52023, 'SQL modules referencing legacy columns must be updated first.', 1;
        IF OBJECT_ID(N'[Store].[LegacySalesPlanFields]', N'U') IS NOT NULL
            THROW 52024, 'Legacy sales plan archive already exists.', 1;
        EXEC sys.sp_executesql N'SELECT [Id], [StoreSalesPlanKey], [Code], [PlanType], [UpdatedAtUtc] INTO [Store].[LegacySalesPlanFields] FROM [Warehouse].[SalesPlanReference]; ALTER TABLE [Warehouse].[SalesPlanReference] DROP COLUMN [Code], [PlanType], [UpdatedAtUtc];';
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'202-consolidate-sales-plan-identifiers');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
