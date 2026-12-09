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
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'210-payment-attempt-bank')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'209-order-id-request')
            THROW 52100, 'Migration 209 is required.', 1;
        EXEC sys.sp_executesql N'IF EXISTS (SELECT 1 FROM [Store].[PaymentAttempt] p WHERE p.BankName IS NOT NULL AND (SELECT COUNT(*) FROM [Store].[Bank] b WHERE b.NameFa = p.BankName) <> 1)
            THROW 52101, ''Existing manual payment bank names must match exactly one bank.'', 1;
        IF EXISTS (SELECT 1 FROM [Store].[Order] o JOIN [Store].[Bank] b ON b.Id = o.IdBank WHERE b.Code <> ''zarinpal'' AND NOT EXISTS (SELECT 1 FROM [Store].[PaymentAttempt] p WHERE p.IdOrder = o.Id))
            THROW 52102, ''An order without payment attempts has a different payment bank; preserve its selection before migration.'', 1;';
        ALTER TABLE [Store].[PaymentAttempt] ADD [IdBank] bigint NULL;
        EXEC sys.sp_executesql N'UPDATE p SET IdBank = COALESCE((SELECT b.Id FROM [Store].[Bank] b WHERE b.NameFa = p.BankName), o.IdBank) FROM [Store].[PaymentAttempt] p JOIN [Store].[Order] o ON o.Id = p.IdOrder;';
        EXEC sys.sp_executesql N'ALTER TABLE [Store].[PaymentAttempt] ALTER COLUMN [IdBank] bigint NOT NULL; ALTER TABLE [Store].[PaymentAttempt] WITH CHECK ADD CONSTRAINT [FK_PaymentAttempt_Bank] FOREIGN KEY ([IdBank]) REFERENCES [Store].[Bank] ([Id]); CREATE INDEX [IX_PaymentAttempt_IdBank] ON [Store].[PaymentAttempt] ([IdBank]);';
        ALTER TABLE [Store].[PaymentAttempt] DROP COLUMN [BankName], [RecordedBy], [RecordedAtUtc];
        ALTER TABLE [Store].[Order] DROP CONSTRAINT [FK_Store_Order_Bank];
        IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'[Store].[Order]') AND name = N'IX_Order_IdBank') DROP INDEX [IX_Order_IdBank] ON [Store].[Order];
        IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'[Store].[Order]') AND name = N'IX_Store_Order_IdBank') DROP INDEX [IX_Store_Order_IdBank] ON [Store].[Order];
        ALTER TABLE [Store].[Order] DROP COLUMN [IdBank];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'210-payment-attempt-bank');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
