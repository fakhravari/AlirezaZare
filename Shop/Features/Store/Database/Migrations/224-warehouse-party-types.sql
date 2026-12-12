SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'224-warehouse-party-types')
    BEGIN
        IF OBJECT_ID(N'Warehouse.PartyType', N'U') IS NOT NULL
            THROW 52240, 'Warehouse.PartyType already exists without its migration marker.', 1;
        CREATE TABLE [Warehouse].[PartyType]
        (
            [Code] nvarchar(30) NOT NULL CONSTRAINT [PK_Warehouse_PartyType] PRIMARY KEY,
            [Name] nvarchar(100) NOT NULL,
            [SortOrder] int NOT NULL
        );
        INSERT INTO [Warehouse].[PartyType] ([Code], [Name], [SortOrder]) VALUES
            (N'Person', N'شخص', 1), (N'Organization', N'سازمان', 2), (N'Warehouse', N'انبار', 3), (N'Other', N'سایر', 4);
        IF EXISTS (SELECT 1 FROM [Warehouse].[Party] party WHERE NOT EXISTS (SELECT 1 FROM [Warehouse].[PartyType] type WHERE type.[Code] = party.[PartyType]))
            THROW 52241, 'A warehouse party has an unknown type.', 1;
        IF OBJECT_ID(N'Warehouse.CK_Warehouse_Party_Type', N'C') IS NOT NULL
            ALTER TABLE [Warehouse].[Party] DROP CONSTRAINT [CK_Warehouse_Party_Type];
        ALTER TABLE [Warehouse].[Party] WITH CHECK ADD CONSTRAINT [FK_Warehouse_Party_PartyType] FOREIGN KEY ([PartyType]) REFERENCES [Warehouse].[PartyType] ([Code]);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'224-warehouse-party-types');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
