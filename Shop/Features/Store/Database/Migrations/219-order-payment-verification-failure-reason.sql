SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'219-order-payment-verification-failure-reason')
    BEGIN
        IF OBJECT_ID(N'[Store].[OrderPayment]', N'U') IS NULL THROW 52190, 'Store.OrderPayment is required.', 1;
        IF COL_LENGTH(N'Store.OrderPayment', N'VerificationFailureReason') IS NULL ALTER TABLE [Store].[OrderPayment] ADD [VerificationFailureReason] nvarchar(500) NULL;
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'219-order-payment-verification-failure-reason');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
