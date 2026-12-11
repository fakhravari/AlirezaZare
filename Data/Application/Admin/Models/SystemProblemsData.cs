namespace Shop.Data.Application.Admin.Models;

public sealed record SystemProblemsData(
    IReadOnlyList<SystemProblemCheckData> Checks,
    SystemProblemCheckData Selected,
    IReadOnlyList<SystemProblemRowData> Rows,
    int Page,
    int LastPage,
    DateTimeOffset CheckedAtUtc);
