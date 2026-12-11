SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'215-remove-gateway-request-pending')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'214-remove-order-payment-verification-check')
            THROW 52150, 'Migration 214 is required.', 1;
        ALTER TABLE [Store].[OrderPayment] ADD [IdRequest] uniqueidentifier NULL;
        EXEC sys.sp_executesql N'UPDATE [Store].[OrderPayment] SET [IdRequest] = NEWID() WHERE [GatewayRequestPending] = 1;
            CREATE UNIQUE INDEX [UX_OrderPayment_IdRequest] ON [Store].[OrderPayment] ([IdRequest]) WHERE [IdRequest] IS NOT NULL;';
        ALTER TABLE [Store].[OrderPayment] DROP CONSTRAINT [DF_OrderPayment_GatewayRequestPending];
        ALTER TABLE [Store].[OrderPayment] DROP COLUMN [GatewayRequestPending];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'215-remove-gateway-request-pending');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
