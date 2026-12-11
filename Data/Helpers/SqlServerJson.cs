namespace Shop.Data.Helpers;

public static class SqlServerJson
{
    public static string? Query(string? json, string path) =>
        throw new NotSupportedException("This function is translated to SQL Server JSON_QUERY.");
}