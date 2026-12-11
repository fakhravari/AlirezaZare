namespace Shop.Data.Application.Store.Models;

public sealed record HomeCollectionCandidatesPage(IReadOnlyList<HomeCollectionCandidateData> Items, bool More);
