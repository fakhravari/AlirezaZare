SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'192-product-purchase-limits')
    BEGIN
        IF OBJECT_ID(N'[Store].[InventoryPurchaseLimit]', N'U') IS NULL
        BEGIN
            CREATE TABLE [Store].[InventoryPurchaseLimit]
            (
                [IdInventoryItem] numeric(30,0) NOT NULL CONSTRAINT [PK_InventoryPurchaseLimit] PRIMARY KEY,
                [MaxCartQuantity] int NOT NULL CONSTRAINT [DF_InventoryPurchaseLimit_MaxCartQuantity] DEFAULT (0),
                [MinimumRemainingQuantity] int NOT NULL CONSTRAINT [DF_InventoryPurchaseLimit_MinimumRemainingQuantity] DEFAULT (0),
                CONSTRAINT [FK_InventoryPurchaseLimit_InventoryItem] FOREIGN KEY ([IdInventoryItem]) REFERENCES [Warehouse].[InventoryItem] ([Id]) ON DELETE CASCADE,
                CONSTRAINT [CK_InventoryPurchaseLimit_Quantities] CHECK ([MaxCartQuantity] >= 0 AND [MinimumRemainingQuantity] >= 0)
            );
            INSERT [Store].[InventoryPurchaseLimit] ([IdInventoryItem], [MaxCartQuantity], [MinimumRemainingQuantity])
            SELECT item.Id, CASE WHEN product.MaxPurchaseQuantity > 0 THEN product.MaxPurchaseQuantity ELSE 0 END, 0 FROM Warehouse.InventoryItem item JOIN Warehouse.Product product ON product.Id = item.IdProduct;
        END;
        IF OBJECT_ID(N'[Account].[CK_Account_CartItem_Quantity]', N'C') IS NOT NULL
            ALTER TABLE [Account].[CartItem] DROP CONSTRAINT [CK_Account_CartItem_Quantity];
        ALTER TABLE [Account].[CartItem] WITH CHECK ADD CONSTRAINT [CK_Account_CartItem_Quantity] CHECK ([Quantity] >= 1);
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'192-product-purchase-limits');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
