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
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'208-order-request-id')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'207-remove-checkout-request')
            THROW 52080, 'Migration 207 is required.', 1;
        ALTER TABLE [Store].[Order] ADD [RequestId] uniqueidentifier NULL;
        EXEC sys.sp_executesql N'CREATE UNIQUE INDEX [UX_Order_RequestId] ON [Store].[Order] ([RequestId]) WHERE [RequestId] IS NOT NULL;';
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'208-order-request-id');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
