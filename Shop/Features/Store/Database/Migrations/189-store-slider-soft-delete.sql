IF COL_LENGTH(N'Store.Slider', N'IsActive') IS NULL
BEGIN
    ALTER TABLE [Store].[Slider]
        ADD [IsActive] bit NOT NULL
            CONSTRAINT [DF_Store_Slider_IsActive] DEFAULT (1) WITH VALUES;
END;
