SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'232-stock-owner-deletion-rule')
    BEGIN
        IF COL_LENGTH(N'Warehouse.StockOwnerType', N'CanDeleteOwners') IS NOT NULL
            THROW 52320, 'Stock owner deletion rule already exists without the migration marker.', 1;
        IF NOT EXISTS (SELECT 1 FROM [Warehouse].[StockOwnerType] WHERE [Id] = 2)
            THROW 52321, 'The existing stock owner type was not found.', 1;
        ALTER TABLE [Warehouse].[StockOwnerType] ADD [CanDeleteOwners] bit NULL;
        EXEC(N'UPDATE [Warehouse].[StockOwnerType] SET [CanDeleteOwners] = CASE WHEN [Id] = 2 THEN 1 ELSE 0 END; ALTER TABLE [Warehouse].[StockOwnerType] ALTER COLUMN [CanDeleteOwners] bit NOT NULL;');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'232-stock-owner-deletion-rule');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
