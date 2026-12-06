SET NOCOUNT ON;
SET XACT_ABORT ON;
SET ANSI_NULLS ON;
SET ANSI_PADDING ON;
SET ANSI_WARNINGS ON;
SET ARITHABORT ON;
SET CONCAT_NULL_YIELDS_NULL ON;
SET QUOTED_IDENTIFIER ON;
SET NUMERIC_ROUNDABORT OFF;

BEGIN TRY
    BEGIN TRANSACTION;
    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL OR OBJECT_ID(N'[Store].[Order]', N'U') IS NULL
        THROW 51920, 'Store.SchemaMigration and Store.Order are required.', 1;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'199-checkout-idempotency')
    BEGIN
        IF COL_LENGTH(N'Store.Order', N'CheckoutRequestId') IS NOT NULL OR COL_LENGTH(N'Store.Order', N'CheckoutRequestHash') IS NOT NULL
            THROW 51921, 'Checkout request columns already exist.', 1;
        ALTER TABLE [Store].[Order] ADD [CheckoutRequestId] uniqueidentifier NULL, [CheckoutRequestHash] varchar(64) NULL;
        EXEC sys.sp_executesql N'CREATE UNIQUE INDEX [UX_Order_CheckoutRequestId] ON [Store].[Order] ([CheckoutRequestId]) WHERE [CheckoutRequestId] IS NOT NULL;
            ALTER TABLE [Store].[Order] ADD CONSTRAINT [CK_Order_CheckoutRequest] CHECK (([CheckoutRequestId] IS NULL AND [CheckoutRequestHash] IS NULL) OR ([CheckoutRequestId] IS NOT NULL AND [CheckoutRequestHash] IS NOT NULL));';
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'199-checkout-idempotency');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
