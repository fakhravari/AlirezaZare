SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'221-voucher-id-as-number')
    BEGIN
        IF COL_LENGTH(N'Warehouse.Voucher', N'VoucherNumber') IS NULL
            THROW 52210, 'Warehouse.Voucher.VoucherNumber is missing before migration 221.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_expression_dependencies WHERE referenced_id = OBJECT_ID(N'Warehouse.Voucher') AND referenced_minor_id = COLUMNPROPERTY(OBJECT_ID(N'Warehouse.Voucher'), N'VoucherNumber', 'ColumnId'))
            THROW 52212, 'A database object depends on Warehouse.Voucher.VoucherNumber.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_modules WHERE definition LIKE N'%VoucherNumber%' AND definition LIKE N'%Voucher%')
            THROW 52213, 'A SQL module may reference VoucherNumber; review it before migration.', 1;
        DECLARE @warehouseDateIndex sysname = N'IX_Warehouse_WarehouseDocument_Warehouse_Date';
        DECLARE @replaceWarehouseDateIndex bit = 0;
        IF EXISTS (SELECT 1 FROM sys.indexes WHERE object_id = OBJECT_ID(N'Warehouse.Voucher') AND name = @warehouseDateIndex)
        BEGIN
            IF NOT EXISTS (SELECT 1 FROM sys.indexes AS i WHERE i.object_id = OBJECT_ID(N'Warehouse.Voucher') AND i.name = @warehouseDateIndex AND i.type = 2 AND i.is_unique = 0 AND i.is_disabled = 0 AND i.has_filter = 0 AND i.fill_factor = 0 AND i.is_padded = 0 AND i.allow_row_locks = 1 AND i.allow_page_locks = 1 AND i.data_space_id = (SELECT data_space_id FROM sys.data_spaces WHERE name = N'PRIMARY') AND (SELECT COUNT(*) FROM sys.index_columns AS ic WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id) = 3 AND EXISTS (SELECT 1 FROM sys.index_columns AS ic JOIN sys.columns AS col ON col.object_id = ic.object_id AND col.column_id = ic.column_id WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.key_ordinal = 1 AND ic.is_descending_key = 0 AND col.name = N'IdWarehouse') AND EXISTS (SELECT 1 FROM sys.index_columns AS ic JOIN sys.columns AS col ON col.object_id = ic.object_id AND col.column_id = ic.column_id WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.key_ordinal = 2 AND ic.is_descending_key = 0 AND col.name = N'VoucherDate') AND EXISTS (SELECT 1 FROM sys.index_columns AS ic JOIN sys.columns AS col ON col.object_id = ic.object_id AND col.column_id = ic.column_id WHERE ic.object_id = i.object_id AND ic.index_id = i.index_id AND ic.key_ordinal = 3 AND ic.is_descending_key = 0 AND col.name = N'VoucherNumber'))
                THROW 52215, 'The warehouse date index has an unexpected definition.', 1;
            SET @replaceWarehouseDateIndex = 1;
            DROP INDEX [IX_Warehouse_WarehouseDocument_Warehouse_Date] ON [Warehouse].[Voucher];
        END;
        IF EXISTS (SELECT 1 FROM sys.indexes AS i JOIN sys.index_columns AS ic ON ic.object_id = i.object_id AND ic.index_id = i.index_id JOIN sys.columns AS col ON col.object_id = ic.object_id AND col.column_id = ic.column_id WHERE i.object_id = OBJECT_ID(N'Warehouse.Voucher') AND col.name = N'VoucherNumber' AND (i.filter_definition IS NOT NULL OR (SELECT COUNT(*) FROM sys.index_columns AS allColumns WHERE allColumns.object_id = i.object_id AND allColumns.index_id = i.index_id) <> 1))
            THROW 52214, 'A composite or filtered index references VoucherNumber.', 1;

        DECLARE @defaultName sysname = (SELECT dc.name FROM sys.default_constraints AS dc JOIN sys.columns AS col ON col.default_object_id = dc.object_id WHERE col.object_id = OBJECT_ID(N'Warehouse.Voucher') AND col.name = N'VoucherNumber');
        DECLARE @sql nvarchar(max);
        IF @defaultName IS NOT NULL
        BEGIN
            SET @sql = N'ALTER TABLE [Warehouse].[Voucher] DROP CONSTRAINT ' + QUOTENAME(@defaultName);
            EXEC sys.sp_executesql @sql;
        END;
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
            IF @isConstraint = 1 SET @sql = N'ALTER TABLE [Warehouse].[Voucher] DROP CONSTRAINT ' + QUOTENAME(@indexName);
            ELSE SET @sql = N'DROP INDEX ' + QUOTENAME(@indexName) + N' ON [Warehouse].[Voucher]';
            EXEC sys.sp_executesql @sql;
            FETCH NEXT FROM voucherIndexes INTO @indexName, @isConstraint;
        END;
        CLOSE voucherIndexes;
        DEALLOCATE voucherIndexes;
        ALTER TABLE [Warehouse].[Voucher] DROP COLUMN [VoucherNumber];
        IF @replaceWarehouseDateIndex = 1
            CREATE INDEX [IX_Warehouse_WarehouseDocument_Warehouse_Date] ON [Warehouse].[Voucher] ([IdWarehouse], [VoucherDate], [Id]);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'221-voucher-id-as-number');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
