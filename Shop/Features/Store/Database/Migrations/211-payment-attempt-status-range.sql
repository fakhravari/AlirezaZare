SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'211-payment-attempt-status-range')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'210-payment-attempt-bank')
            THROW 52110, 'Migration 210 is required.', 1;
        IF EXISTS (SELECT 1 FROM [Store].[PaymentAttempt] WHERE [IdStatus] NOT IN (4, 5) OR [IdStatus] IS NULL)
            THROW 52111, 'Existing payment attempt statuses must be 4 or 5.', 1;
        ALTER TABLE [Store].[PaymentAttempt] WITH CHECK ADD CONSTRAINT [CK_PaymentAttempt_IdStatus_Range] CHECK ([IdStatus] IN (4, 5));
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'211-payment-attempt-status-range');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
