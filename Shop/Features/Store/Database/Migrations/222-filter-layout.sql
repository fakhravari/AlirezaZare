SET NOCOUNT ON;
SET XACT_ABORT ON;
BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'222-filter-layout')
    BEGIN
        IF COL_LENGTH(N'Store.SiteSetting', N'FilterLayoutJson') IS NOT NULL THROW 52220, 'FilterLayoutJson already exists without migration marker.', 1;
        ALTER TABLE [Store].[SiteSetting] ADD [FilterLayoutJson] nvarchar(max) NOT NULL CONSTRAINT [DF_Store_SiteSetting_FilterLayoutJson] DEFAULT (N'{}');
        EXEC sys.sp_executesql N'ALTER TABLE [Store].[SiteSetting] ADD CONSTRAINT [CK_Store_SiteSetting_FilterLayoutJson] CHECK (ISJSON([FilterLayoutJson]) = 1);';
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'222-filter-layout');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
