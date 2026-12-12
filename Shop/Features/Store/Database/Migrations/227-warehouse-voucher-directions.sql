SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'227-warehouse-voucher-directions')
    BEGIN
        IF OBJECT_ID(N'Warehouse.VoucherDirection', N'U') IS NOT NULL
            THROW 52270, 'Warehouse.VoucherDirection already exists without its migration marker.', 1;
        CREATE TABLE [Warehouse].[VoucherDirection]
        (
            [Code] char(1) NOT NULL CONSTRAINT [PK_Warehouse_VoucherDirection] PRIMARY KEY,
            [Name] nvarchar(100) NOT NULL,
            [SortOrder] int NOT NULL
        );
        INSERT INTO [Warehouse].[VoucherDirection] ([Code], [Name], [SortOrder]) VALUES ('R', N'رسید', 1), ('I', N'حواله', 2);
        IF EXISTS (SELECT 1 FROM [Warehouse].[VoucherType] voucher WHERE NOT EXISTS (SELECT 1 FROM [Warehouse].[VoucherDirection] direction WHERE direction.[Code] = voucher.[Direction]))
            THROW 52271, 'A warehouse voucher type has an unknown direction.', 1;
        ALTER TABLE [Warehouse].[VoucherType] WITH CHECK ADD CONSTRAINT [FK_Warehouse_VoucherType_Direction] FOREIGN KEY ([Direction]) REFERENCES [Warehouse].[VoucherDirection] ([Code]);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'227-warehouse-voucher-directions');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
