SET NOCOUNT ON;
SET XACT_ABORT ON;
SET TRANSACTION ISOLATION LEVEL SERIALIZABLE;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'204-create-unvaried-inventory-items')
    BEGIN
        INSERT INTO [Warehouse].[InventoryItem] ([IdProduct], [IdVariant], [IsActive])
        SELECT product.[Id], NULL, 1
        FROM [Warehouse].[Product] AS product
        WHERE product.[IsWarehouseEnabled] = 1
          AND NOT EXISTS (SELECT 1 FROM [Warehouse].[ProductVariant] AS variant WHERE variant.[IdProduct] = product.[Id] AND variant.[IsActive] = 1)
          AND NOT EXISTS (SELECT 1 FROM [Warehouse].[InventoryItem] AS item WHERE item.[IdProduct] = product.[Id] AND item.[IdVariant] IS NULL);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'204-create-unvaried-inventory-items');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
