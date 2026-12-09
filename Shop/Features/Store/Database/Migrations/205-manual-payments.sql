SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'205-manual-payments')
    BEGIN
        CREATE TABLE [Store].[ManualPayment] (
            [IdPaymentAttempt] numeric(30,0) NOT NULL CONSTRAINT [PK_Store_ManualPayment] PRIMARY KEY,
            [BankName] nvarchar(150) NOT NULL,
            [ReceiptReference] nvarchar(120) NOT NULL,
            [RecordedBy] nvarchar(128) NOT NULL,
            [RecordedAtUtc] datetime2(3) NOT NULL,
            CONSTRAINT [FK_Store_ManualPayment_PaymentAttempt] FOREIGN KEY ([IdPaymentAttempt]) REFERENCES [Store].[PaymentAttempt] ([Id])
        );
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'205-manual-payments');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
