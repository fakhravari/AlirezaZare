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
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'206-payment-attempt-references')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'199-checkout-idempotency') OR NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'205-manual-payments')
            THROW 52060, 'Migrations 199 and 205 are required.', 1;
        CREATE TABLE [Store].[CheckoutRequest] (
            [RequestId] uniqueidentifier NOT NULL CONSTRAINT [PK_Store_CheckoutRequest] PRIMARY KEY,
            [RequestHash] varchar(64) NOT NULL,
            [IdOrder] numeric(30,0) NOT NULL CONSTRAINT [UQ_Store_CheckoutRequest_Order] UNIQUE,
            CONSTRAINT [FK_Store_CheckoutRequest_Order] FOREIGN KEY ([IdOrder]) REFERENCES [Store].[Order] ([Id])
        );
        EXEC sys.sp_executesql N'INSERT INTO [Store].[CheckoutRequest] ([RequestId], [RequestHash], [IdOrder])
            SELECT [CheckoutRequestId], [CheckoutRequestHash], [Id] FROM [Store].[Order] WHERE [CheckoutRequestId] IS NOT NULL;';
        DROP INDEX [UX_Order_CheckoutRequestId] ON [Store].[Order];
        ALTER TABLE [Store].[Order] DROP CONSTRAINT [CK_Order_CheckoutRequest];
        ALTER TABLE [Store].[Order] DROP COLUMN [CheckoutRequestId], [CheckoutRequestHash];

        ALTER TABLE [Store].[PaymentAttempt] ADD [BankName] nvarchar(150) NULL, [RecordedBy] nvarchar(128) NULL, [RecordedAtUtc] datetime2(3) NULL;
        DROP INDEX [UX_Store_PaymentAttempt_ReceiptReference] ON [Store].[PaymentAttempt];
        EXEC sys.sp_executesql N'UPDATE p SET p.ReceiptReference = m.ReceiptReference, p.BankName = m.BankName, p.RecordedBy = m.RecordedBy, p.RecordedAtUtc = m.RecordedAtUtc FROM [Store].[PaymentAttempt] p JOIN [Store].[ManualPayment] m ON m.IdPaymentAttempt = p.Id;';
        EXEC sys.sp_executesql N'IF EXISTS (SELECT [ReceiptReference] FROM [Store].[PaymentAttempt] WHERE [ReceiptReference] IS NOT NULL GROUP BY [ReceiptReference] HAVING COUNT(*) > 1)
            THROW 52061, ''Payment reference duplicates must be resolved before migration.'', 1;';
        DROP TABLE [Store].[ManualPayment];
        ALTER TABLE [Store].[PaymentAttempt] DROP CONSTRAINT [CK_Store_PaymentAttempt_Verification];
        DROP INDEX [UX_Store_PaymentAttempt_GatewayReference] ON [Store].[PaymentAttempt];
        EXEC sys.sp_rename N'Store.PaymentAttempt.GatewayReference', N'IdTransaction', N'COLUMN';
        EXEC sys.sp_rename N'Store.PaymentAttempt.ReceiptReference', N'IdRef', N'COLUMN';
        EXEC sys.sp_executesql N'CREATE UNIQUE INDEX [UX_Store_PaymentAttempt_IdTransaction] ON [Store].[PaymentAttempt] ([IdTransaction]) WHERE [IdTransaction] IS NOT NULL;
            CREATE UNIQUE INDEX [UX_Store_PaymentAttempt_IdRef] ON [Store].[PaymentAttempt] ([IdRef]) WHERE [IdRef] IS NOT NULL;
            ALTER TABLE [Store].[PaymentAttempt] WITH CHECK ADD CONSTRAINT [CK_Store_PaymentAttempt_Verification] CHECK ([IdStatus] <> 5 OR ([IdTransaction] IS NOT NULL AND [IdRef] IS NOT NULL AND [PaidAtUtc] IS NOT NULL));';
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'206-payment-attempt-references');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
