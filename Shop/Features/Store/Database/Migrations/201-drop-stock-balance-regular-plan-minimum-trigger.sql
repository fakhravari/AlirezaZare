SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL OR OBJECT_ID(N'[Warehouse].[StockBalance]', N'U') IS NULL
        THROW 52010, 'Store.SchemaMigration and Warehouse.StockBalance are required.', 1;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'201-drop-stock-balance-regular-plan-minimum-trigger')
    BEGIN
        IF OBJECT_ID(N'[Warehouse].[TR_StockBalance_RegularPlanMinimumOnly]', N'TR') IS NOT NULL
            DROP TRIGGER [Warehouse].[TR_StockBalance_RegularPlanMinimumOnly];
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'201-drop-stock-balance-regular-plan-minimum-trigger');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
