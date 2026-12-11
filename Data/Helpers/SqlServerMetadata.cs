namespace Shop.Data.Helpers;

public static class SqlServerMetadata
{
    public static int? ObjectId(string name, string type) =>
        throw new NotSupportedException("This function is translated to SQL Server OBJECT_ID.");
}