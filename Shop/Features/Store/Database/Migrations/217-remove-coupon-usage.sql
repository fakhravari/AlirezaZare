SET NOCOUNT ON;
SET XACT_ABORT ON;

BEGIN TRY
    BEGIN TRANSACTION;
    IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'217-remove-coupon-usage')
    BEGIN
        IF NOT EXISTS (SELECT 1 FROM [Store].[SchemaMigration] WHERE [MigrationKey] = N'216-order-payment-request-required')
            THROW 52170, 'Migration 216 is required.', 1;
        IF EXISTS (SELECT 1 FROM [Store].[CouponUsage] AS usage LEFT JOIN [Store].[Order] AS orders ON orders.[Id] = usage.[IdCustomerOrder] WHERE orders.[Id] IS NULL OR orders.[IdCoupon] IS NULL OR orders.[IdCoupon] <> usage.[IdCoupon])
            THROW 52171, 'Coupon usage contains records not represented by the referenced order.', 1;
        DROP TABLE [Store].[CouponUsage];
        INSERT INTO [Store].[SchemaMigration] ([MigrationKey]) VALUES (N'217-remove-coupon-usage');
    END;
    COMMIT TRANSACTION;
END TRY
BEGIN CATCH
    IF XACT_STATE() <> 0 ROLLBACK TRANSACTION;
    THROW;
END CATCH;
