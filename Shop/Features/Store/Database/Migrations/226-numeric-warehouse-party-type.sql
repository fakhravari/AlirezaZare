SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'226-numeric-warehouse-party-type')
    BEGIN
        IF (SELECT COUNT(*) FROM [Warehouse].[PartyType]) <> 4 OR EXISTS (SELECT 1 FROM [Warehouse].[PartyType] WHERE [Code] NOT IN (N'Person', N'Organization', N'Warehouse', N'Other'))
            THROW 52260, 'Unexpected warehouse party types; numeric mapping requires review.', 1;
        IF EXISTS (SELECT 1 FROM [Warehouse].[Party] party WHERE NOT EXISTS (SELECT 1 FROM [Warehouse].[PartyType] type WHERE type.[Code] = party.[PartyType]))
            THROW 52261, 'A warehouse party has an unknown type.', 1;
        ALTER TABLE [Warehouse].[PartyType] ADD [Id] int NULL;
        EXEC(N'UPDATE [Warehouse].[PartyType] SET [Id] = CASE [Code] WHEN N''Person'' THEN 1 WHEN N''Organization'' THEN 2 WHEN N''Warehouse'' THEN 3 WHEN N''Other'' THEN 4 END');
        ALTER TABLE [Warehouse].[PartyType] ALTER COLUMN [Id] int NOT NULL;
        ALTER TABLE [Warehouse].[Party] ADD [IdPartyType] int NULL;
        EXEC(N'UPDATE party SET [IdPartyType] = type.[Id] FROM [Warehouse].[Party] party JOIN [Warehouse].[PartyType] type ON type.[Code] = party.[PartyType]');
        ALTER TABLE [Warehouse].[Party] ALTER COLUMN [IdPartyType] int NOT NULL;
        ALTER TABLE [Warehouse].[Party] DROP CONSTRAINT [FK_Warehouse_Party_PartyType];
        ALTER TABLE [Warehouse].[Party] DROP CONSTRAINT [CK_Warehouse_Party_WarehouseLink];
        ALTER TABLE [Warehouse].[PartyType] DROP CONSTRAINT [PK_Warehouse_PartyType];
        ALTER TABLE [Warehouse].[PartyType] ADD CONSTRAINT [PK_Warehouse_PartyType] PRIMARY KEY ([Id]);
        CREATE UNIQUE INDEX [UX_Warehouse_PartyType_Code] ON [Warehouse].[PartyType] ([Code]);
        ALTER TABLE [Warehouse].[Party] DROP COLUMN [PartyType];
        EXEC(N'ALTER TABLE [Warehouse].[Party] WITH CHECK ADD CONSTRAINT [FK_Warehouse_Party_PartyType] FOREIGN KEY ([IdPartyType]) REFERENCES [Warehouse].[PartyType] ([Id])');
        EXEC(N'ALTER TABLE [Warehouse].[Party] WITH CHECK ADD CONSTRAINT [CK_Warehouse_Party_WarehouseLink] CHECK ([IdPartyType] = 3 AND [IdWarehouse] IS NOT NULL OR [IdPartyType] <> 3 AND [IdWarehouse] IS NULL)');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'226-numeric-warehouse-party-type');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
