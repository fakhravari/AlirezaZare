SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL
        THROW 51890, 'Store.SchemaMigration is required.', 1;

    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration]
                   WHERE [MigrationKey] = N'189-store-slider-soft-delete')
    BEGIN
        IF OBJECT_ID(N'[Store].[Slider]', N'U') IS NULL
            THROW 51891, 'Store.Slider is required.', 1;

        IF COL_LENGTH(N'Store.Slider', N'IsActive') IS NULL
            ALTER TABLE [Store].[Slider]
                ADD [IsActive] bit NOT NULL
                    CONSTRAINT [DF_Store_Slider_IsActive] DEFAULT (1) WITH VALUES;

        INSERT [Store].[SchemaMigration] ([MigrationKey])
        VALUES (N'189-store-slider-soft-delete');
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
