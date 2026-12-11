using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata;
using System.Linq.Expressions;
using System.Text.Json;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;

string connectionString = Environment.GetEnvironmentVariable("DATABASE_INVENTORY_CONNECTION") ?? throw new InvalidOperationException("Set DATABASE_INVENTORY_CONNECTION to the target database connection string.");
var options = new DbContextOptionsBuilder<ShopDbContext>().UseSqlServer(connectionString).Options;
await using var db = new ShopDbContext(options);
var mapped = db.Model.GetEntityTypes().Select(entity => (Schema: entity.GetSchema() ?? "dbo", Table: entity.GetTableName())).Where(entity => entity.Table is not null).Select(entity => $"{entity.Schema}.{entity.Table}").ToHashSet(StringComparer.OrdinalIgnoreCase);
await using var connection = new SqlConnection(connectionString);
await connection.OpenAsync();
await using var command = connection.CreateCommand();
command.CommandText = "SELECT DB_NAME(), HAS_PERMS_BY_NAME(DB_NAME(), 'DATABASE', 'VIEW DEFINITION')";
await using (var metadata = await command.ExecuteReaderAsync())
{
    await metadata.ReadAsync();
    Console.WriteLine($"database\t{metadata.GetString(0)}\tdatabase_view_definition\t{(metadata.IsDBNull(1) ? "unknown" : metadata.GetInt32(1))}");
}
command.CommandText = """
    SELECT SCHEMA_NAME(t.schema_id), t.name,
        (SELECT SUM(p.rows) FROM sys.partitions AS p WHERE p.object_id = t.object_id AND p.index_id IN (0, 1)),
        (SELECT COUNT(*) FROM sys.foreign_keys AS f WHERE f.parent_object_id = t.object_id OR f.referenced_object_id = t.object_id),
        (SELECT COUNT(DISTINCT d.referencing_id) FROM sys.sql_expression_dependencies AS d WHERE d.referenced_id = t.object_id)
    FROM sys.tables AS t WHERE t.is_ms_shipped = 0 ORDER BY SCHEMA_NAME(t.schema_id), t.name
    """;
Console.WriteLine("schema.table\tmapped_in_ef\trows\tforeign_keys\tvisible_module_dependencies");
var visible = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
await using var reader = await command.ExecuteReaderAsync();
while (await reader.ReadAsync())
{
    string name = $"{reader.GetString(0)}.{reader.GetString(1)}";
    visible.Add(name);
    Console.WriteLine($"{name}\t{mapped.Contains(name)}\t{(reader.IsDBNull(2) ? "unknown" : reader.GetInt64(2))}\t{reader.GetInt32(3)}\t{reader.GetInt32(4)}");
}
Console.WriteLine($"visible_tables\t{visible.Count}\tunmapped_visible_tables\t{visible.Count(name => !mapped.Contains(name))}");
foreach (string missing in mapped.Except(visible, StringComparer.OrdinalIgnoreCase).Order()) Console.WriteLine($"mapped_table_not_visible\t{missing}");
await reader.DisposeAsync();

var modelForeignKeys = db.Model.GetEntityTypes().SelectMany(entity => entity.GetForeignKeys().Select(foreignKey => new { Entity = entity, ForeignKey = foreignKey }))
    .Where(item => item.Entity.GetTableName() is not null && item.ForeignKey.GetConstraintName() is not null)
    .ToLookup(item => $"{item.Entity.GetSchema() ?? "dbo"}.{item.Entity.GetTableName()}.{item.ForeignKey.GetConstraintName()}", StringComparer.OrdinalIgnoreCase);
command.CommandText = """
    SELECT SCHEMA_NAME(t.schema_id), t.name, fk.name, fk.is_disabled, fk.is_not_trusted, fk.delete_referential_action
    FROM sys.foreign_keys AS fk JOIN sys.tables AS t ON t.object_id = fk.parent_object_id
    WHERE t.is_ms_shipped = 0 ORDER BY SCHEMA_NAME(t.schema_id), t.name, fk.name
    """;
int foreignKeys = 0, missingMappings = 0, missingDependentNavigations = 0, deleteActionMismatches = 0;
var databaseForeignKeyNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
await using var foreignKeyReader = await command.ExecuteReaderAsync();
while (await foreignKeyReader.ReadAsync())
{
    string name = $"{foreignKeyReader.GetString(0)}.{foreignKeyReader.GetString(1)}.{foreignKeyReader.GetString(2)}";
    databaseForeignKeyNames.Add(name);
    var modelMatches = modelForeignKeys[name].ToArray();
    foreignKeys++;
    if (modelMatches.Length == 0) missingMappings++;
    else if (modelMatches.All(item => item.ForeignKey.DependentToPrincipal is null)) missingDependentNavigations++;
    string status = modelMatches.Length == 0 ? "not_mapped_by_constraint_name" : modelMatches.All(item => item.ForeignKey.DependentToPrincipal is null) ? "no_dependent_navigation" : "dependent_navigation";
    Console.WriteLine($"foreign_key\t{name}\t{status}\tdisabled\t{foreignKeyReader.GetBoolean(3)}\tnot_trusted\t{foreignKeyReader.GetBoolean(4)}");
    byte databaseAction = foreignKeyReader.GetByte(5);
    if (modelMatches.Length > 0 && !modelMatches.Any(item => (item.ForeignKey.DeleteBehavior == DeleteBehavior.Cascade ? 1 : item.ForeignKey.DeleteBehavior == DeleteBehavior.SetNull ? 2 : 0) == databaseAction))
    {
        deleteActionMismatches++;
        Console.WriteLine($"foreign_key_delete_action_mismatch\t{name}\tdatabase_action\t{databaseAction}\tmodel\t{string.Join(",", modelMatches.Select(item => item.ForeignKey.DeleteBehavior))}");
    }
    if (status == "no_dependent_navigation" && modelMatches.Length == 1)
    {
        var modelMatch = modelMatches[0];
        Console.WriteLine($"navigation_candidate\t{name}\t{modelMatch.Entity.ClrType.FullName}\t{modelMatch.ForeignKey.PrincipalEntityType.ClrType.FullName}\t{string.Join(",", modelMatch.ForeignKey.Properties.Select(property => property.Name))}\t{modelMatch.ForeignKey.IsRequired}");
    }
}
Console.WriteLine($"foreign_keys\t{foreignKeys}\tunmatched_constraint_names\t{missingMappings}\twithout_dependent_navigation\t{missingDependentNavigations}");
Console.WriteLine($"foreign_key_delete_action_mismatches\t{deleteActionMismatches}");
foreach (var extra in modelForeignKeys.Where(group => !databaseForeignKeyNames.Contains(group.Key))) Console.WriteLine($"model_foreign_key_not_found_in_database\t{extra.Key}");
await foreignKeyReader.DisposeAsync();
command.CommandText = """
    SELECT SCHEMA_NAME(t.schema_id), t.name, fk.name, fkc.constraint_column_id, c.name, SCHEMA_NAME(rt.schema_id), rt.name, rc.name
    FROM sys.foreign_keys AS fk JOIN sys.foreign_key_columns AS fkc ON fkc.constraint_object_id = fk.object_id
    JOIN sys.tables AS t ON t.object_id = fk.parent_object_id JOIN sys.columns AS c ON c.object_id = t.object_id AND c.column_id = fkc.parent_column_id
    JOIN sys.tables AS rt ON rt.object_id = fk.referenced_object_id JOIN sys.columns AS rc ON rc.object_id = rt.object_id AND rc.column_id = fkc.referenced_column_id
    ORDER BY SCHEMA_NAME(t.schema_id), t.name, fk.name, fkc.constraint_column_id
    """;
var databaseColumns = new Dictionary<string, List<(string Column, string TargetTable, string TargetColumn)>>(StringComparer.OrdinalIgnoreCase);
await using var columnReader = await command.ExecuteReaderAsync();
while (await columnReader.ReadAsync())
{
    string name = $"{columnReader.GetString(0)}.{columnReader.GetString(1)}.{columnReader.GetString(2)}";
    if (!databaseColumns.TryGetValue(name, out var columns)) databaseColumns[name] = columns = [];
    columns.Add((columnReader.GetString(4), $"{columnReader.GetString(5)}.{columnReader.GetString(6)}", columnReader.GetString(7)));
}
int columnMismatches = 0;
foreach (var (name, columns) in databaseColumns)
{
    bool matches = modelForeignKeys[name].Any(item =>
    {
        var principal = item.ForeignKey.PrincipalEntityType;
        var dependentTable = StoreObjectIdentifier.Table(item.Entity.GetTableName()!, item.Entity.GetSchema());
        var principalTable = StoreObjectIdentifier.Table(principal.GetTableName()!, principal.GetSchema());
        string principalName = $"{principal.GetSchema() ?? "dbo"}.{principal.GetTableName()}";
        var modelColumns = item.ForeignKey.Properties.Zip(item.ForeignKey.PrincipalKey.Properties, (dependent, target) => (dependent.GetColumnName(dependentTable), principalName, target.GetColumnName(principalTable))).ToArray();
        return columns.Select(column => ((string?)column.Column, column.TargetTable, (string?)column.TargetColumn)).SequenceEqual(modelColumns);
    });
    if (!matches) { columnMismatches++; Console.WriteLine($"foreign_key_column_mismatch\t{name}"); }
}
Console.WriteLine($"foreign_key_column_mismatches\t{columnMismatches}");
int translatedNavigations = 0;
foreach (var group in modelForeignKeys.Where(group => databaseForeignKeyNames.Contains(group.Key)))
{
    foreach (var item in group.Where(item => item.ForeignKey.DependentToPrincipal is not null))
    {
        var navigation = item.ForeignKey.DependentToPrincipal!;
        var entityType = item.Entity.ClrType;
        var parameter = Expression.Parameter(entityType, "entity");
        var navigationExpression = Expression.Property(parameter, navigation.Name);
        var targetProperty = item.ForeignKey.PrincipalKey.Properties[0];
        var propertyExpression = Expression.Call(typeof(EF), nameof(EF.Property), [targetProperty.ClrType], navigationExpression, Expression.Constant(targetProperty.Name));
        var selector = Expression.Lambda(propertyExpression, parameter);
        var setMethod = typeof(DbContext).GetMethods().Single(method => method.Name == nameof(DbContext.Set) && method.IsGenericMethodDefinition && method.GetParameters().Length == 0);
        var source = (IQueryable)setMethod.MakeGenericMethod(entityType).Invoke(db, null)!;
        var query = source.Provider.CreateQuery(Expression.Call(typeof(Queryable), nameof(Queryable.Select), [entityType, targetProperty.ClrType], source.Expression, Expression.Quote(selector)));
        _ = query.ToQueryString();
        translatedNavigations++;
    }
}
Console.WriteLine($"translated_navigation_queries\t{translatedNavigations}");
string serializedProvince = JsonSerializer.Serialize(new GeoProvince { Country = new GeoCountry { CountryCode = "private" } });
using var serializedDocument = JsonDocument.Parse(serializedProvince);
if (serializedDocument.RootElement.TryGetProperty(nameof(GeoProvince.Country), out _)) throw new InvalidOperationException("The new geography navigation changed the serialized entity contract.");
Console.WriteLine("navigation_serialization_guard\tpassed");
