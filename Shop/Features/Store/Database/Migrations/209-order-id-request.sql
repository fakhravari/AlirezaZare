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
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'209-order-id-request')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'208-order-request-id')
            THROW 52090, 'Migration 208 is required.', 1;
        DROP INDEX [UX_Order_RequestId] ON [Store].[Order];
        EXEC sys.sp_rename N'Store.Order.RequestId', N'IdRequest', N'COLUMN';
        EXEC sys.sp_executesql N'CREATE UNIQUE INDEX [UX_Order_IdRequest] ON [Store].[Order] ([IdRequest]) WHERE [IdRequest] IS NOT NULL;';
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'209-order-id-request');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
