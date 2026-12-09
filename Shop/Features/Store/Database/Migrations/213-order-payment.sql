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
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'213-order-payment')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'211-payment-attempt-status-range')
            THROW 52130, 'Migration 211 is required.', 1;
        IF NOT EXISTS (SELECT 1 FROM [Store].[OrderStatus] WHERE [Id] = 4 AND [NameEn] = N'Payment confirmed') OR NOT EXISTS (SELECT 1 FROM [Store].[OrderStatus] WHERE [Id] = 5 AND [NameEn] = N'Pending payment')
            THROW 52131, 'Order status 4 must be Payment confirmed and 5 must be Pending payment.', 1;

        DROP TRIGGER IF EXISTS [Store].[TR_Order_Status4PaymentAttempt];
        DROP TRIGGER IF EXISTS [Store].[TR_PaymentAttempt_OrderStatus4];
        ALTER TABLE [Store].[PaymentAttempt] DROP CONSTRAINT [FK_PaymentAttempt_Status], [CK_Store_PaymentAttempt_Verification];
        DROP INDEX [UX_Store_PaymentAttempt_VerifiedOrder] ON [Store].[PaymentAttempt];
        UPDATE [Store].[PaymentAttempt]
        SET [IdStatus] = CASE WHEN [IdStatus] = 5 THEN 4 ELSE 5 END,
            [IdTransaction] = CASE WHEN [IdStatus] = 4 THEN NULL ELSE [IdTransaction] END,
            [IdRef] = CASE WHEN [IdStatus] = 4 THEN NULL ELSE [IdRef] END,
            [PaidAtUtc] = CASE WHEN [IdStatus] = 4 THEN NULL ELSE [PaidAtUtc] END;
        EXEC sys.sp_rename N'Store.PaymentAttempt', N'OrderPayment';
        EXEC sys.sp_executesql N'
            ALTER TABLE [Store].[OrderPayment] ADD [GatewayRequestPending] bit NOT NULL CONSTRAINT [DF_OrderPayment_GatewayRequestPending] DEFAULT (0);
            ALTER TABLE [Store].[OrderPayment] WITH CHECK ADD CONSTRAINT [FK_OrderPayment_OrderStatus] FOREIGN KEY ([IdStatus]) REFERENCES [Store].[OrderStatus] ([Id]);
            CREATE UNIQUE INDEX [UX_Store_PaymentAttempt_VerifiedOrder] ON [Store].[OrderPayment] ([IdOrder]) WHERE [IdStatus] = 4;';
        EXEC sys.sp_executesql N'ALTER TABLE [Store].[OrderPayment] WITH CHECK ADD CONSTRAINT [CK_Store_PaymentAttempt_Verification] CHECK (
            ([IdStatus] = 4 AND [IdTransaction] IS NOT NULL AND [IdRef] IS NOT NULL AND [PaidAtUtc] IS NOT NULL AND [GatewayRequestPending] = 0)
            OR ([IdStatus] = 5 AND [IdRef] IS NULL AND [PaidAtUtc] IS NULL));';
        DROP TABLE [Store].[PaymentAttemptStatus];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'213-order-payment');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
