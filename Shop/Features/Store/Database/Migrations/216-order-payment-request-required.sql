SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'216-order-payment-request-required')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'215-remove-gateway-request-pending')
            THROW 52160, 'Migration 215 is required.', 1;
        IF EXISTS (SELECT 1 FROM [Store].[OrderPayment] WHERE [IdTransaction] LIKE N'[_][_]gateway[_]pending[_][_]:%')
            THROW 52161, 'An existing transaction uses the reserved pending reference prefix.', 1;
        UPDATE [Store].[OrderPayment] SET [IdTransaction] = N'__gateway_pending__:' + CONVERT(nvarchar(36), [IdRequest]) WHERE [IdRequest] IS NOT NULL AND [IdTransaction] IS NULL AND [IdStatus] = 5;
        UPDATE [Store].[OrderPayment] SET [IdRequest] = NEWID() WHERE [IdRequest] IS NULL;
        DROP INDEX [UX_OrderPayment_IdRequest] ON [Store].[OrderPayment];
        ALTER TABLE [Store].[OrderPayment] ALTER COLUMN [IdRequest] uniqueidentifier NOT NULL;
        CREATE UNIQUE INDEX [UX_OrderPayment_IdRequest] ON [Store].[OrderPayment] ([IdRequest]);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'216-order-payment-request-required');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
