SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'207-remove-checkout-request')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'206-payment-attempt-references')
            THROW 52070, 'Migration 206 is required.', 1;
        DROP TABLE IF EXISTS [Store].[CheckoutRequest];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'207-remove-checkout-request');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
