SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL OR OBJECT_ID(N'[Warehouse].[WarehouseStockOwner]', N'U') IS NULL
        THROW 52000, 'Store.SchemaMigration and Warehouse.WarehouseStockOwner are required.', 1;

    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'200-rename-warehouse-stock-owner-sales-plan')
    BEGIN
        IF COL_LENGTH(N'Warehouse.WarehouseStockOwner', N'IdStockOwner') IS NULL OR COL_LENGTH(N'Warehouse.WarehouseStockOwner', N'IdSalesPlan') IS NOT NULL
            THROW 52001, 'Expected IdStockOwner without an existing IdSalesPlan column.', 1;

        IF EXISTS (SELECT 1 FROM sys.sql_expression_dependencies AS dependency
                   JOIN sys.sql_modules AS module ON module.object_id = dependency.referencing_id
                   WHERE dependency.referenced_id = OBJECT_ID(N'[Warehouse].[WarehouseStockOwner]')
                     AND (dependency.referenced_minor_id = COLUMNPROPERTY(OBJECT_ID(N'[Warehouse].[WarehouseStockOwner]'), N'IdStockOwner', 'ColumnId')
                          OR module.definition LIKE N'%IdStockOwner%'))
            THROW 52002, 'SQL modules referencing IdStockOwner must be updated before this migration.', 1;

        EXEC sys.sp_rename N'Warehouse.WarehouseStockOwner.IdStockOwner', N'IdSalesPlan', N'COLUMN';
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'200-rename-warehouse-stock-owner-sales-plan');
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
