SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;

    IF OBJECT_ID(N'[Store].[SchemaMigration]', N'U') IS NULL
        THROW 51910, 'Store.SchemaMigration is required.', 1;

    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'191-cart-accessories-by-product-plan')
    BEGIN
        EXEC sys.sp_executesql N'IF OBJECT_ID(N''[Account].[Cart]'', N''U'') IS NULL OR OBJECT_ID(N''[Account].[CartItem]'', N''U'') IS NULL OR OBJECT_ID(N''[Account].[CartItemAccessory]'', N''U'') IS NULL
    THROW 51911, ''Account cart tables are required.'', 1;
IF OBJECT_ID(N''[Account].[CartAccessory]'', N''U'') IS NOT NULL
    THROW 51916, ''Account.CartAccessory already exists.'', 1;
IF OBJECT_ID(N''[Store].[ProductAccessory]'', N''U'') IS NULL OR OBJECT_ID(N''[Warehouse].[SalesPlanReference]'', N''U'') IS NULL
    THROW 51912, ''Product accessory and sales plan tables are required.'', 1;
IF COL_LENGTH(N''Account.CartItemAccessory'', N''IdCartItem'') IS NULL OR COL_LENGTH(N''Account.CartItemAccessory'', N''IdProductAccessory'') IS NULL
    THROW 51913, ''The expected Account.CartItemAccessory structure is required.'', 1;
IF EXISTS
(
    SELECT 1 FROM [Account].[CartItem] AS leftItem
    INNER JOIN [Account].[CartItem] AS rightItem ON rightItem.[IdCart] = leftItem.[IdCart] AND rightItem.[IdProduct] = leftItem.[IdProduct] AND rightItem.[IdSalesPlan] = leftItem.[IdSalesPlan] AND rightItem.[Id] > leftItem.[Id]
    WHERE EXISTS
    (
        SELECT [IdProductAccessory] FROM [Account].[CartItemAccessory] WHERE [IdCartItem] = leftItem.[Id]
        EXCEPT
        SELECT [IdProductAccessory] FROM [Account].[CartItemAccessory] WHERE [IdCartItem] = rightItem.[Id]
    ) OR EXISTS
    (
        SELECT [IdProductAccessory] FROM [Account].[CartItemAccessory] WHERE [IdCartItem] = rightItem.[Id]
        EXCEPT
        SELECT [IdProductAccessory] FROM [Account].[CartItemAccessory] WHERE [IdCartItem] = leftItem.[Id]
    )
)
    THROW 51914, ''Cart lines with the same product and plan have different accessory selections.'', 1;
IF EXISTS
(
    SELECT 1 FROM [Account].[CartItemAccessory] AS selection
    INNER JOIN [Account].[CartItem] AS item ON item.[Id] = selection.[IdCartItem]
    INNER JOIN [Store].[ProductAccessory] AS productAccessory ON productAccessory.[Id] = selection.[IdProductAccessory]
    WHERE productAccessory.[IdProduct] <> item.[IdProduct]
)
    THROW 51915, ''A cart accessory does not belong to its cart item product.'', 1;
IF EXISTS (SELECT 1 FROM sys.foreign_keys WHERE referenced_object_id = OBJECT_ID(N''[Account].[CartItemAccessory]''))
    THROW 51917, ''Other tables reference Account.CartItemAccessory.'', 1;

SELECT MIN(selection.[Id]) AS [Id], item.[IdCart], item.[IdProduct], item.[IdSalesPlan], selection.[IdProductAccessory]
INTO #CartAccessoryByProductPlan
FROM [Account].[CartItemAccessory] AS selection
INNER JOIN [Account].[CartItem] AS item ON item.[Id] = selection.[IdCartItem]
GROUP BY item.[IdCart], item.[IdProduct], item.[IdSalesPlan], selection.[IdProductAccessory];

CREATE TABLE [Account].[CartAccessory]
(
    [Id] numeric(30,0) IDENTITY(1,1) NOT NULL CONSTRAINT [PK_CartAccessory] PRIMARY KEY,
    [IdCart] numeric(30,0) NOT NULL,
    [IdProduct] numeric(30,0) NOT NULL,
    [IdSalesPlan] bigint NOT NULL,
    [IdProductAccessory] numeric(30,0) NOT NULL,
    CONSTRAINT [FK_Account_CartAccessory_Cart] FOREIGN KEY ([IdCart]) REFERENCES [Account].[Cart] ([Id]) ON DELETE CASCADE,
    CONSTRAINT [FK_Account_CartAccessory_Product] FOREIGN KEY ([IdProduct]) REFERENCES [Warehouse].[Product] ([Id]),
    CONSTRAINT [FK_Account_CartAccessory_SalesPlan] FOREIGN KEY ([IdSalesPlan]) REFERENCES [Warehouse].[SalesPlanReference] ([Id]),
    CONSTRAINT [FK_Account_CartAccessory_ProductAccessory] FOREIGN KEY ([IdProductAccessory]) REFERENCES [Store].[ProductAccessory] ([Id])
);

EXEC sys.sp_executesql N''SET IDENTITY_INSERT [Account].[CartAccessory] ON;
INSERT [Account].[CartAccessory] ([Id], [IdCart], [IdProduct], [IdSalesPlan], [IdProductAccessory])
SELECT [Id], [IdCart], [IdProduct], [IdSalesPlan], [IdProductAccessory] FROM #CartAccessoryByProductPlan;
SET IDENTITY_INSERT [Account].[CartAccessory] OFF;
CREATE INDEX [IX_CartAccessory_IdProductAccessory] ON [Account].[CartAccessory] ([IdProductAccessory]);
CREATE INDEX [IX_CartAccessory_IdProduct] ON [Account].[CartAccessory] ([IdProduct]);
CREATE INDEX [IX_CartAccessory_IdSalesPlan] ON [Account].[CartAccessory] ([IdSalesPlan]);
CREATE UNIQUE INDEX [UQ_Account_CartAccessory_Cart_Product_Plan_Accessory] ON [Account].[CartAccessory] ([IdCart], [IdProduct], [IdSalesPlan], [IdProductAccessory]);'';

DROP TABLE [Account].[CartItemAccessory];';
        INSERT [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'191-cart-accessories-by-product-plan');
    END;

    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
