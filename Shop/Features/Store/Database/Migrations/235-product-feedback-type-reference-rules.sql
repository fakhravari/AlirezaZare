SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'235-product-feedback-type-reference-rules')
    BEGIN
        IF EXISTS (SELECT 1 FROM [Store].[ProductFeedback] feedback JOIN [Store].[ProductFeedbackType] type ON type.[Code] = feedback.[FeedbackType] WHERE (type.[RequiresRating] = 1 AND feedback.[Rating] IS NULL) OR (type.[RequiresRating] = 0 AND feedback.[Rating] IS NOT NULL))
            THROW 52350, 'Existing feedback rating does not match its reference type.', 1;
        ALTER TABLE [Store].[ProductFeedbackType] ADD CONSTRAINT [UQ_Store_ProductFeedbackType_Code_RequiresRating] UNIQUE ([Code], [RequiresRating]);
        ALTER TABLE [Store].[ProductFeedback] DROP CONSTRAINT [CK_Store_ProductFeedback_Type];
        ALTER TABLE [Store].[ProductFeedback] DROP CONSTRAINT [CK_Store_ProductFeedback_Rating];
        ALTER TABLE [Store].[ProductFeedback] ADD [HasRating] AS CONVERT(bit, CASE WHEN [Rating] IS NULL THEN 0 ELSE 1 END) PERSISTED;
        EXEC(N'ALTER TABLE [Store].[ProductFeedback] WITH CHECK ADD CONSTRAINT [CK_Store_ProductFeedback_Rating] CHECK ([Rating] IS NULL OR [Rating] BETWEEN 1 AND 5), CONSTRAINT [FK_Store_ProductFeedback_Type_Rating] FOREIGN KEY ([FeedbackType], [HasRating]) REFERENCES [Store].[ProductFeedbackType] ([Code], [RequiresRating]);');
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'235-product-feedback-type-reference-rules');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
