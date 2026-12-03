SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'193-remove-product-purchase-limit')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'192-product-purchase-limits')
            THROW 51931, 'Migration 192 must be applied first.', 1;
        IF COL_LENGTH(N'Warehouse.Product', N'MaxPurchaseQuantity') IS NULL
            THROW 51932, 'The legacy product purchase limit column was not found.', 1;
        IF OBJECT_ID(N'[Store].[LegacyProductPurchaseLimit]', N'U') IS NOT NULL
            THROW 51933, 'The legacy purchase limit archive already exists.', 1;
        CREATE TABLE [Store].[LegacyProductPurchaseLimit]
        (
            [IdProduct] numeric(30,0) NOT NULL CONSTRAINT [PK_LegacyProductPurchaseLimit] PRIMARY KEY,
            [MaxPurchaseQuantity] int NOT NULL
        );
        EXEC(N'INSERT [Store].[LegacyProductPurchaseLimit] ([IdProduct], [MaxPurchaseQuantity]) SELECT [Id], [MaxPurchaseQuantity] FROM [Warehouse].[Product]');
        DECLARE @defaultConstraint sysname = (SELECT dc.name FROM sys.default_constraints dc JOIN sys.columns c ON c.object_id = dc.parent_object_id AND c.column_id = dc.parent_column_id WHERE c.object_id = OBJECT_ID(N'[Warehouse].[Product]') AND c.name = N'MaxPurchaseQuantity');
        IF @defaultConstraint IS NOT NULL
        BEGIN
            DECLARE @dropDefault nvarchar(max) = N'ALTER TABLE [Warehouse].[Product] DROP CONSTRAINT ' + QUOTENAME(@defaultConstraint);
            EXEC sys.sp_executesql @dropDefault;
        END;
        ALTER TABLE [Warehouse].[Product] DROP COLUMN [MaxPurchaseQuantity];
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'193-remove-product-purchase-limit');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
