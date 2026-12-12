SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'229-store-product-feedback-types')
    BEGIN
        IF OBJECT_ID(N'Store.ProductFeedbackType', N'U') IS NOT NULL
            THROW 52290, 'Store.ProductFeedbackType already exists without its migration marker.', 1;
        CREATE TABLE [Store].[ProductFeedbackType]
        (
            [Code] nvarchar(20) NOT NULL CONSTRAINT [PK_Store_ProductFeedbackType] PRIMARY KEY,
            [Name] nvarchar(100) NOT NULL,
            [MaxTextLength] int NOT NULL,
            [RequiresRating] bit NOT NULL
        );
        INSERT INTO [Store].[ProductFeedbackType] ([Code], [Name], [MaxTextLength], [RequiresRating]) VALUES (N'reviews', N'دیدگاه', 800, 1), (N'questions', N'پرسش', 600, 0);
        IF EXISTS (SELECT 1 FROM [Store].[ProductFeedback] feedback WHERE NOT EXISTS (SELECT 1 FROM [Store].[ProductFeedbackType] type WHERE type.[Code] = feedback.[FeedbackType]))
            THROW 52291, 'A product feedback item has an unknown type.', 1;
        ALTER TABLE [Store].[ProductFeedback] WITH CHECK ADD CONSTRAINT [FK_Store_ProductFeedback_Type] FOREIGN KEY ([FeedbackType]) REFERENCES [Store].[ProductFeedbackType] ([Code]);
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'229-store-product-feedback-types');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
