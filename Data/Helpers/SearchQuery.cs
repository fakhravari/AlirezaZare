using System.Globalization;
using System.Linq.Expressions;
using System.Text;
using Microsoft.EntityFrameworkCore;

namespace Shop.Data.Helpers;

public static class SearchQuery
{
    private static readonly string IgnoredCharacters = new(Enumerable.Range(0x0600, 0x0300)
        .Select(code => (char)code).Where(character => IsIgnored(character))
        .Concat("\u061c\u200b\u200c\u200d\u200e\u200f\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069\ufeff")
        .Distinct().ToArray());

    private static readonly string IgnoredReplacements = new('\u0640', IgnoredCharacters.Length);

    internal static string Translate(string value, string characters, string replacements)
    {
        throw new NotSupportedException("This function is translated to SQL Server TRANSLATE.");
    }

    private static bool IsIgnored(char character)
    {
        return character == '\u0640' || CharUnicodeInfo.GetUnicodeCategory(character) is UnicodeCategory.NonSpacingMark
            or UnicodeCategory.SpacingCombiningMark or UnicodeCategory.EnclosingMark or UnicodeCategory.Format;
    }

    public static IQueryable<T> WhereSearch<T>(this IQueryable<T> source, Expression<Func<T, bool>> predicate)
    {
        return source.Where((Expression<Func<T, bool>>)new SearchVisitor().Visit(predicate));
    }

    private static string Pattern(string value)
    {
        var pattern = new StringBuilder("%");
        foreach (char character in value.Normalize(NormalizationForm.FormKC))
        {
            if (IgnoredCharacters.Contains(character)) continue;
            if (character is 'ی' or 'ي' or 'ى') pattern.Append("[یيى]");
            else if (character is 'ک' or 'ك') pattern.Append("[کك]");
            else if (character is >= '0' and <= '9' or >= '۰' and <= '۹' or >= '٠' and <= '٩')
            {
                int number = character >= '۰' ? character - '۰' : character >= '٠' ? character - '٠' : character - '0';
                pattern.Append('[').Append((char)('0' + number)).Append((char)('۰' + number))
                    .Append((char)('٠' + number)).Append(']');
            }
            else if (character is '%' or '_' or '[' or '~') pattern.Append('~').Append(character);
            else pattern.Append(character);
        }

        return pattern.Append('%').ToString();
    }

    private sealed class SearchVisitor : ExpressionVisitor
    {
        protected override Expression VisitMethodCall(MethodCallExpression node)
        {
            if (node.Object?.Type != typeof(string) || node.Method.Name != nameof(string.Contains) ||
                node.Arguments.Count != 1 ||
                node.Arguments[0].Type != typeof(string)) return base.VisitMethodCall(node);
            var value = Expression.Lambda<Func<string>>(node.Arguments[0]).Compile()();
            Expression text = Visit(node.Object);
            var functions = Expression.Property(null, typeof(EF), nameof(EF.Functions));
            text = Expression.Call(typeof(RelationalDbFunctionsExtensions),
                nameof(RelationalDbFunctionsExtensions.Collate), [typeof(string)], functions, text,
                Expression.Constant("Latin1_General_100_BIN2"));
            text = Expression.Call(
                typeof(SearchQuery).GetMethod(nameof(Translate),
                    System.Reflection.BindingFlags.Static | System.Reflection.BindingFlags.NonPublic)!, text,
                Expression.Constant(IgnoredCharacters), Expression.Constant(IgnoredReplacements));
            var replace = typeof(string).GetMethod(nameof(string.Replace), [typeof(string), typeof(string)])!;
            text = Expression.Call(text, replace, Expression.Constant("\u0640"), Expression.Constant(""));
            text = Expression.Call(typeof(RelationalDbFunctionsExtensions),
                nameof(RelationalDbFunctionsExtensions.Collate), [typeof(string)], functions, text,
                Expression.Constant("Persian_100_CI_AI"));
            return Expression.Call(typeof(DbFunctionsExtensions), nameof(DbFunctionsExtensions.Like), Type.EmptyTypes,
                functions, text, Expression.Constant(Pattern(value)), Expression.Constant("~"));
        }
    }
}