SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL
        THROW 51900, 'Store.SchemaMigration is required.', 1;

    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration]
                   WHERE [MigrationKey] = N'190-magazine-reference-relations')
    BEGIN
        IF OBJECT_ID(N'[Mag].[MagazineArticle]', N'U') IS NULL
            THROW 51901, 'Mag.MagazineArticle is required.', 1;
        IF OBJECT_ID(N'[Mag].[ArticleCategory]', N'U') IS NULL
            THROW 51902, 'Mag.ArticleCategory is required.', 1;
        IF OBJECT_ID(N'[Mag].[ArticleBranch]', N'U') IS NULL
            THROW 51903, 'Mag.ArticleBranch is required.', 1;
        IF OBJECT_ID(N'[Mag].[ArticleTopic]', N'U') IS NULL
            THROW 51904, 'Mag.ArticleTopic is required.', 1;
        IF OBJECT_ID(N'[Mag].[ArticleArea]', N'U') IS NULL
            THROW 51905, 'Mag.ArticleArea is required.', 1;

        DELETE refItem
        FROM [Mag].[ArticleCategory] AS refItem
        WHERE NOT EXISTS (SELECT 1 FROM [Mag].[MagazineArticle] AS article WHERE article.[IdCategory] = refItem.[Id]);

        DELETE refItem
        FROM [Mag].[ArticleBranch] AS refItem
        WHERE NOT EXISTS (SELECT 1 FROM [Mag].[MagazineArticle] AS article WHERE article.[IdBranch] = refItem.[Id]);

        DELETE refItem
        FROM [Mag].[ArticleTopic] AS refItem
        WHERE NOT EXISTS (SELECT 1 FROM [Mag].[MagazineArticle] AS article WHERE article.[IdTopic] = refItem.[Id]);

        DELETE refItem
        FROM [Mag].[ArticleArea] AS refItem
        WHERE NOT EXISTS (SELECT 1 FROM [Mag].[MagazineArticle] AS article WHERE article.[IdArea] = refItem.[Id]);

        INSERT [Store].[SchemaMigration] ([MigrationKey])
        VALUES (N'190-magazine-reference-relations');
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
