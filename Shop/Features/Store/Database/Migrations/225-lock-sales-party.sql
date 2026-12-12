SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'225-lock-sales-party')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Warehouse].[Party] WITH (UPDLOCK, HOLDLOCK) WHERE [Id] = 3 AND [IsActive] = 1 AND [IsSystemSalesParty] = 1)
            THROW 52250, 'Active system sales party must have ID 3.', 1;
        IF EXISTS (SELECT 1 FROM [Warehouse].[Party] WHERE [IsSystemSalesParty] = 1 AND [Id] <> 3)
            THROW 52251, 'Another party is marked as the system sales party.', 1;
        CREATE TABLE [Warehouse].[SystemSalesPartyGuard]
        (
            [IdParty] bigint NOT NULL CONSTRAINT [PK_Warehouse_SystemSalesPartyGuard] PRIMARY KEY,
            CONSTRAINT [CK_Warehouse_SystemSalesPartyGuard_Id] CHECK ([IdParty] = 3),
            CONSTRAINT [FK_Warehouse_SystemSalesPartyGuard_Party] FOREIGN KEY ([IdParty]) REFERENCES [Warehouse].[Party] ([Id])
        );
        INSERT INTO [Warehouse].[SystemSalesPartyGuard] ([IdParty]) VALUES (3);
        ALTER TABLE [Warehouse].[Party] WITH CHECK ADD CONSTRAINT [CK_Warehouse_Party_SystemSalesActive] CHECK ([Id] <> 3 OR [IsActive] = 1);
        DROP INDEX [UX_Warehouse_Party_SystemSales] ON [Warehouse].[Party];
        ALTER TABLE [Warehouse].[Party] DROP CONSTRAINT [DF_Warehouse_Party_IsSystemSalesParty];
        ALTER TABLE [Warehouse].[Party] DROP COLUMN [IsSystemSalesParty];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'225-lock-sales-party');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
