SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'214-remove-order-payment-verification-check')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'213-order-payment')
            THROW 52140, 'Migration 213 is required.', 1;
        ALTER TABLE [Store].[OrderPayment] DROP CONSTRAINT IF EXISTS [CK_Store_PaymentAttempt_Verification];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'214-remove-order-payment-verification-check');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
