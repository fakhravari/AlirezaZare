SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'225-account-message-categories')
    BEGIN
        IF OBJECT_ID(N'Account.MessageCategory', N'U') IS NOT NULL
            THROW 52250, 'Account.MessageCategory already exists without its migration marker.', 1;
        CREATE TABLE [Account].[MessageCategory]
        (
            [Code] nvarchar(40) NOT NULL CONSTRAINT [PK_Account_MessageCategory] PRIMARY KEY,
            [Name] nvarchar(100) NOT NULL,
            [SortOrder] int NOT NULL
        );
        INSERT INTO [Account].[MessageCategory] ([Code], [Name], [SortOrder]) VALUES
            (N'notice', N'اطلاعیه', 1), (N'support', N'پشتیبانی', 2), (N'orders', N'سفارش', 3), (N'products', N'محصولات', 4);
        IF EXISTS (SELECT 1 FROM [Account].[Message] message WHERE NOT EXISTS (SELECT 1 FROM [Account].[MessageCategory] category WHERE category.[Code] = message.[Category]))
            THROW 52251, 'An account message has an unknown category.', 1;
        ALTER TABLE [Account].[Message] WITH CHECK ADD CONSTRAINT [FK_Account_Message_Category] FOREIGN KEY ([Category]) REFERENCES [Account].[MessageCategory] ([Code]);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'225-account-message-categories');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
