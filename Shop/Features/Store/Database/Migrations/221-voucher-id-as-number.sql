SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'221-voucher-id-as-number')
    BEGIN
        IF COL_LENGTH(N'Warehouse.Voucher', N'VoucherNumber') IS NULL
            THROW 52210, 'Warehouse.Voucher.VoucherNumber is missing before migration 221.', 1;
        IF OBJECT_ID(N'Warehouse.VoucherLegacyNumber221', N'U') IS NOT NULL
            THROW 52211, 'The legacy voucher number archive already exists.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_expression_dependencies WHERE referenced_id = OBJECT_ID(N'Warehouse.Voucher') AND referenced_minor_id = COLUMNPROPERTY(OBJECT_ID(N'Warehouse.Voucher'), N'VoucherNumber', 'ColumnId'))
            THROW 52212, 'A database object depends on Warehouse.Voucher.VoucherNumber.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_modules WHERE definition LIKE N'%VoucherNumber%' AND definition LIKE N'%Voucher%')
            THROW 52213, 'A SQL module may reference VoucherNumber; review it before migration.', 1;
        IF EXISTS (SELECT 1 FROM sys.indexes AS i JOIN sys.index_columns AS ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns AS col ON col.object_id = ic.object_id AND col.column_id = ic.column_id WHERE i.object_id = OBJECT_ID(N'Warehouse.Voucher') AND col.name = N'VoucherNumber' AND (i.filter_definition IS NOT NULL OR (SELECT COUNT(*) FROM sys.index_columns AS allColumns WHERE allColumns.object_id = i.object_id AND allColumns.index_id = i.index_id) <> 1))
            THROW 52214, 'A composite or filtered index references VoucherNumber.', 1;

        CREATE TABLE [Warehouse].[VoucherLegacyNumber221] ([VoucherId] numeric(30,0) NOT NULL PRIMARY KEY, [VoucherNumber] bigint NOT NULL);
        EXEC sys.sp_executesql N'INSERT INTO [Warehouse].[VoucherLegacyNumber221] ([VoucherId], [VoucherNumber]) SELECT [Id], [VoucherNumber] FROM [Warehouse].[Voucher] WITH (TABLOCKX, HOLDLOCK);';

        DECLARE @defaultName sysname = (SELECT dc.name FROM sys.default_constraints AS dc JOIN sys.columns AS col ON col.default_object_id = dc.object_id WHERE col.object_id = OBJECT_ID(N'Warehouse.Voucher') AND col.name = N'VoucherNumber');
        IF @defaultName IS NOT NULL EXEC (N'ALTER TABLE [Warehouse].[Voucher] DROP CONSTRAINT ' + QUOTENAME(@defaultName));
        DECLARE @indexName sysname, @isConstraint bit;
        DECLARE voucherIndexes CURSOR LOCAL FAST_FORWARD FOR
            SELECT i.name, CONVERT(bit, CASE WHEN kc.object_id IS NULL THEN 0 ELSE 1 END)
            FROM sys.indexes AS i JOIN sys.index_columns AS ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id
            JOIN sys.columns AS col ON col.object_id = ic.object_id AND col.column_id = ic.column_id
            LEFT JOIN sys.key_constraints AS kc ON kc.parent_object_id = i.object_id AND kc.unique_index_id = i.index_id
            WHERE i.object_id = OBJECT_ID(N'Warehouse.Voucher') AND col.name = N'VoucherNumber' AND i.name IS NOT NULL;
        OPEN voucherIndexes;
        FETCH NEXT FROM voucherIndexes INTO @indexName, @isConstraint;
        WHILE @@FETCH_STATUS = 0
        BEGIN
            IF @isConstraint = 1 EXEC (N'ALTER TABLE [Warehouse].[Voucher] DROP CONSTRAINT ' + QUOTENAME(@indexName));
            ELSE EXEC (N'DROP INDEX ' + QUOTENAME(@indexName) + N' ON [Warehouse].[Voucher]');
            FETCH NEXT FROM voucherIndexes INTO @indexName, @isConstraint;
        END;
        CLOSE voucherIndexes;
        DEALLOCATE voucherIndexes;
        ALTER TABLE [Warehouse].[Voucher] DROP COLUMN [VoucherNumber];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'221-voucher-id-as-number');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
