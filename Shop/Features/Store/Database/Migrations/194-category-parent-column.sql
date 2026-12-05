SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'194-category-parent-column')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'193-remove-product-purchase-limit')
            THROW 51940, 'Migration 193 must be applied first.', 1;
        IF COL_LENGTH(N'Store.Category', N'IdParentCategory') IS NULL OR COL_LENGTH(N'Store.Category', N'IdParent') IS NOT NULL
            THROW 51941, 'The category parent column is not in the expected state.', 1;
        IF EXISTS (SELECT 1 FROM sys.sql_modules WHERE definition LIKE N'%IdParentCategory%' AND object_id <> OBJECT_ID(N'Store.TR_Category_TreePath'))
            THROW 51942, 'A SQL module references IdParentCategory; update it before renaming the column.', 1;
        DECLARE @TriggerDefinition nvarchar(max) = OBJECT_DEFINITION(OBJECT_ID(N'Store.TR_Category_TreePath'));
        DECLARE @TriggerDisabled bit = (SELECT is_disabled FROM sys.triggers WHERE object_id = OBJECT_ID(N'Store.TR_Category_TreePath'));
        IF @TriggerDefinition IS NOT NULL AND (CHARINDEX(N'CREATE TRIGGER', UPPER(@TriggerDefinition)) = 0 OR CHARINDEX(N'IdParentCategory', @TriggerDefinition) = 0)
            THROW 51943, 'The category tree trigger is not in the expected state.', 1;
        EXEC sys.sp_rename N'Store.Category.IdParentCategory', N'IdParent', N'COLUMN';
        IF @TriggerDefinition IS NOT NULL
        BEGIN
            SET @TriggerDefinition = STUFF(@TriggerDefinition, CHARINDEX(N'CREATE TRIGGER', UPPER(@TriggerDefinition)), LEN(N'CREATE'), N'ALTER');
            SET @TriggerDefinition = REPLACE(@TriggerDefinition, N'IdParentCategory', N'IdParent');
            EXEC sys.sp_executesql @TriggerDefinition;
            IF @TriggerDisabled = 1 DISABLE TRIGGER [Store].[TR_Category_TreePath] ON [Store].[Category];
        END;
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'194-category-parent-column');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
