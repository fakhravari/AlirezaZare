using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Shop.Data.Infrastructure.Persistence;

var options = new DbContextOptionsBuilder<ShopDbContext>().UseSqlServer("Server=localhost;Database=master;Integrated Security=true;TrustServerCertificate=true").Options;
using var context = new ShopDbContext(options);
string search = "كِتاب ۱۲۳%_[~";
string sql = context.Products.WhereSearch(product => product.NameFa.Contains(search) || product.ProductKey.Contains(search)).ToQueryString();
if (!sql.Contains("LIKE") || !sql.Contains("REPLACE") || !sql.Contains("[کك]تاب [1۱١][2۲٢][3۳٣]~%~_~[~~") || !sql.Contains("ESCAPE N'~'")) throw new InvalidOperationException(sql);
string nestedSql = context.StorePriceVersions.WhereSearch(version => context.Products.Any(product => product.Id == version.IdProduct && product.NameFa.Contains(search))).ToQueryString();
if (!nestedSql.Contains("LIKE") || !nestedSql.Contains("EXISTS")) throw new InvalidOperationException(nestedSql);
if (args.Contains("--live"))
{
    var samples = context.Database.SqlQueryRaw<string>("SELECT NCHAR(1603)+NCHAR(1616)+NCHAR(1578)+NCHAR(1575)+NCHAR(1576)+N' '+NCHAR(1777)+NCHAR(1778)+NCHAR(1779) AS Value UNION ALL SELECT NCHAR(1705)+NCHAR(1578)+NCHAR(1575)+NCHAR(1576)+NCHAR(8204)+N' '+N'123' UNION ALL SELECT N'100%_[~' UNION ALL SELECT N'100XYZ'");
    foreach (var (input, expected) in new[] { ("کتاب 123", 2), ("كِتاب ۱۲۳", 2), ("100%_[~", 1), ("100%", 1), ("missing", 0) })
    {
        var matches = samples.WhereSearch(value => value.Contains(input)).ToList();
        if (matches.Count != expected) throw new InvalidOperationException($"Live SQL search returned {matches.Count} matches for {input}; expected {expected}.");
    }
    Console.WriteLine("Live SQL search verified.");
}
Console.WriteLine("Search SQL translation verified.");
