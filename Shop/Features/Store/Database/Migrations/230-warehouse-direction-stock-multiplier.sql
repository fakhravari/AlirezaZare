SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'230-warehouse-direction-stock-multiplier')
    BEGIN
        IF COL_LENGTH(N'Warehouse.VoucherDirection', N'StockMultiplier') IS NOT NULL
            THROW 52300, 'StockMultiplier already exists without its migration marker.', 1;
        ALTER TABLE [Warehouse].[VoucherDirection] ADD [StockMultiplier] smallint NULL;
        EXEC(N'UPDATE [Warehouse].[VoucherDirection] SET [StockMultiplier] = CASE [Code] WHEN ''R'' THEN 1 WHEN ''I'' THEN -1 END');
        EXEC(N'IF EXISTS (SELECT 1 FROM [Warehouse].[VoucherDirection] WHERE [StockMultiplier] IS NULL) THROW 52301, ''A voucher direction has no known stock multiplier.'', 1;');
        EXEC(N'ALTER TABLE [Warehouse].[VoucherDirection] ALTER COLUMN [StockMultiplier] smallint NOT NULL;');
        EXEC(N'ALTER TABLE [Warehouse].[VoucherDirection] WITH CHECK ADD CONSTRAINT [CK_Warehouse_VoucherDirection_StockMultiplier] CHECK ([StockMultiplier] IN (-1, 1));');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'230-warehouse-direction-stock-multiplier');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
