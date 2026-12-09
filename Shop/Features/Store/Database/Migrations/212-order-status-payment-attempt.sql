SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'212-order-status-payment-attempt')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'211-payment-attempt-status-range')
            THROW 52120, 'Migration 211 is required.', 1;
        DECLARE @LockCount bigint;
        SELECT @LockCount = COUNT_BIG(*) FROM [Store].[Order] WITH (TABLOCKX, HOLDLOCK);
        SELECT @LockCount = COUNT_BIG(*) FROM [Store].[PaymentAttempt] WITH (TABLOCKX, HOLDLOCK);
        IF EXISTS (SELECT 1 FROM [Store].[Order] o WHERE o.[IdStatus] = 4 AND NOT EXISTS (SELECT 1 FROM [Store].[PaymentAttempt] p WHERE p.[IdOrder] = o.[Id] AND p.[IdStatus] = 4))
            THROW 52121, 'Existing orders with status 4 require a payment attempt with status 4.', 1;
        EXEC sys.sp_executesql N'CREATE TRIGGER [Store].[TR_Order_Status4PaymentAttempt] ON [Store].[Order] AFTER INSERT, UPDATE AS
        BEGIN
            SET NOCOUNT ON;
            IF EXISTS (SELECT 1 FROM inserted i WHERE i.[IdStatus] = 4 AND NOT EXISTS (SELECT 1 FROM [Store].[PaymentAttempt] p WITH (UPDLOCK, HOLDLOCK) WHERE p.[IdOrder] = i.[Id] AND p.[IdStatus] = 4))
                THROW 52122, ''Order status 4 requires a payment attempt with status 4.'', 1;
        END';
        EXEC sys.sp_executesql N'CREATE TRIGGER [Store].[TR_PaymentAttempt_OrderStatus4] ON [Store].[PaymentAttempt] AFTER UPDATE, DELETE AS
        BEGIN
            SET NOCOUNT ON;
            IF EXISTS (SELECT 1 FROM deleted d JOIN [Store].[Order] o WITH (UPDLOCK, HOLDLOCK) ON o.[Id] = d.[IdOrder] WHERE d.[IdStatus] = 4 AND o.[IdStatus] = 4 AND NOT EXISTS (SELECT 1 FROM [Store].[PaymentAttempt] p WITH (UPDLOCK, HOLDLOCK) WHERE p.[IdOrder] = o.[Id] AND p.[IdStatus] = 4))
                THROW 52123, ''Order status 4 requires a payment attempt with status 4.'', 1;
        END';
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'212-order-status-payment-attempt');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
