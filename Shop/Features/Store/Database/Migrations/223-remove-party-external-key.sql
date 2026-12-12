SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'223-remove-party-external-key')
    BEGIN
        IF COL_LENGTH(N'Warehouse.Party', N'ExternalPartyKey') IS NULL
            THROW 52230, 'Warehouse.Party.ExternalPartyKey is required.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_modules WHERE [definition] LIKE N'%ExternalPartyKey%')
            THROW 52231, 'A SQL module references ExternalPartyKey.', 1;
        IF COL_LENGTH(N'Warehouse.Party', N'IsSystemSalesParty') IS NULL
            ALTER TABLE [Warehouse].[Party] ADD [IsSystemSalesParty] bit NOT NULL CONSTRAINT [DF_Warehouse_Party_IsSystemSalesParty] DEFAULT (0);
        EXEC(N'UPDATE [Warehouse].[Party] SET [IsSystemSalesParty] = 1 WHERE [ExternalPartyKey] = N''STORE-SALES''');
        IF EXISTS (SELECT 1 FROM sys.indexes WHERE [object_id] = OBJECT_ID(N'Warehouse.Party') AND [name] = N'UX_Warehouse_Party_ExternalKey')
            DROP INDEX [UX_Warehouse_Party_ExternalKey] ON [Warehouse].[Party];
        ALTER TABLE [Warehouse].[Party] DROP COLUMN [ExternalPartyKey];
        EXEC(N'CREATE UNIQUE INDEX [UX_Warehouse_Party_SystemSales] ON [Warehouse].[Party] ([IsSystemSalesParty]) WHERE [IsSystemSalesParty] = 1');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'223-remove-party-external-key');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
