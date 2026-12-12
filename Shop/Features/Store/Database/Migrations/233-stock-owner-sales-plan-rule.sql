SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'233-stock-owner-sales-plan-rule')
    BEGIN
        IF COL_LENGTH(N'Warehouse.StockOwnerType', N'IsSalesPlan') IS NOT NULL
            THROW 52330, 'Stock owner sales plan rule already exists without the migration marker.', 1;
        IF NOT EXISTS (SELECT 1 FROM [Warehouse].[StockOwnerType] WHERE [Id] = 1)
            THROW 52331, 'The existing sales plan owner type was not found.', 1;
        ALTER TABLE [Warehouse].[StockOwnerType] ADD [IsSalesPlan] bit NULL;
        EXEC(N'UPDATE [Warehouse].[StockOwnerType] SET [IsSalesPlan] = CASE WHEN [Id] = 1 THEN 1 ELSE 0 END; ALTER TABLE [Warehouse].[StockOwnerType] ALTER COLUMN [IsSalesPlan] bit NOT NULL; CREATE UNIQUE INDEX [UX_Warehouse_StockOwnerType_IsSalesPlan] ON [Warehouse].[StockOwnerType] ([IsSalesPlan]) WHERE [IsSalesPlan] = 1;');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'233-stock-owner-sales-plan-rule');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
