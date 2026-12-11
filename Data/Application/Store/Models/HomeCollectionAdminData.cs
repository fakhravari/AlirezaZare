namespace Shop.Data.Application.Store.Models;

public sealed record HomeCollectionAdminData(
    IReadOnlyList<HomeCollectionProductData> Products,
    IReadOnlyList<HomeCollectionTabData> Tabs,
    IReadOnlyList<HomeCollectionCategoryData> Categories,
    bool TabsReady);
