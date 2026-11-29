SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL
        THROW 51880, 'Store.SchemaMigration is required.', 1;

    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration]
                   WHERE [MigrationKey] = N'188-remove-warehouse-voucher-return-flag')
    BEGIN
        IF OBJECT_ID(N'[Warehouse].[VoucherType]', N'U') IS NULL
            THROW 51881, 'Warehouse.VoucherType is required.', 1;

        DECLARE @DefaultConstraint sysname;
        SELECT @DefaultConstraint = dc.[name]
        FROM sys.default_constraints AS dc
        INNER JOIN sys.columns AS c
            ON c.[object_id] = dc.[parent_object_id]
           AND c.[column_id] = dc.[parent_column_id]
        WHERE dc.[parent_object_id] = OBJECT_ID(N'[Warehouse].[VoucherType]')
          AND c.[name] = N'IsReturn';

        IF @DefaultConstraint IS NOT NULL
        BEGIN
            DECLARE @DropConstraintSql nvarchar(max) =
                N'ALTER TABLE [Warehouse].[VoucherType] DROP CONSTRAINT ' + QUOTENAME(@DefaultConstraint);
            EXEC sys.sp_executesql @DropConstraintSql;
        END;

        IF COL_LENGTH(N'Warehouse.VoucherType', N'IsReturn') IS NOT NULL
            ALTER TABLE [Warehouse].[VoucherType] DROP COLUMN [IsReturn];

        INSERT [Store].[SchemaMigration] ([MigrationKey])
        VALUES (N'188-remove-warehouse-voucher-return-flag');
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
