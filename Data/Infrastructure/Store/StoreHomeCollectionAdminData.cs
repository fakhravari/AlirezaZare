using Shop.Data.Application.Store.Models;
using System.Data;
using Microsoft.EntityFrameworkCore;
using Shop.Data.Helpers;
using Shop.Data.Application.Store.Contracts;
using Shop.Data.Domain.Store.Entities;
using Shop.Data.Infrastructure.Persistence;
using Shop.Data.Application.Store.Models.Enums;

namespace Shop.Data.Infrastructure.Store;

public sealed class StoreHomeCollectionAdminData(ShopDbContext db) : IStoreHomeCollectionAdminData
{
    public async Task<HomeCollectionAdminData> ReadAsync(CancellationToken cancellationToken)
    {
        var collection = await db.StoreProductCollections.AsNoTracking()
            .SingleOrDefaultAsync(item => item.CollectionKey == "selected", cancellationToken);
        var selected = collection is null
            ? []
            : await db.StoreProductCollectionItems.AsNoTracking()
                .Where(item => item.IdCollection == collection.Id)
                .OrderBy(item => item.SortOrder).ThenBy(item => item.Id)
                .Select(item => new HomeCollectionProductData(item.Id, item.Product.Id, item.Product.NameFa,
                    item.Product.Category == null ? "بدون دسته" : item.Product.Category.TreePathNames,
                    item.Product.ProductKey, item.SortOrder, item.Product.IsStoreEnabled))
                .ToListAsync(cancellationToken);
        var categoryTree = await ReadCategoryTreeAsync(cancellationToken);
        bool tabsReady = await db.HasHomeCategoryTabsAsync(cancellationToken);
        var tabs = tabsReady
            ? await db.StoreHomeCategoryTabs.AsNoTracking()
                .OrderBy(tab => tab.SortOrder).ThenBy(tab => tab.Id)
                .Select(tab => new HomeCollectionTabData(tab.Id, tab.Category.Id, tab.Category.TreePathNames,
                    tab.SortOrder, tab.IsActive, tab.Category.IsActive,
                    categoryTree.Counts.GetValueOrDefault(tab.Category.Id))).ToListAsync(cancellationToken)
            : [];
        var selectedCategoryIds =
            tabs.Select(tab => { return tab.CategoryId; }).ToHashSet();
        var categories = categoryTree.Categories
            .Where(category => { return category.IsActive && categoryTree.Counts.GetValueOrDefault(category.Id) > 0 &&
                       !selectedCategoryIds.Contains(category.Id); })
            .OrderBy(category => category.SortOrder).ThenBy(category => category.Id)
            .Select(category => { return new HomeCollectionCategoryData(category.Id, category.Path,
                    categoryTree.Counts.GetValueOrDefault(category.Id)); })
            .ToList();
        return new HomeCollectionAdminData(selected, tabs, categories, tabsReady);
    }

    private async Task<CategoryTreeData> ReadCategoryTreeAsync(CancellationToken cancellationToken)
    {
        var categories = await db.StoreCategories.AsNoTracking()
            .Select(category => new CategoryNode(category.Id, category.IdParentCategory, category.TreePathNames,
                category.IsActive, category.SortOrder))
            .ToListAsync(cancellationToken);
        var directCounts = await db.Products.AsNoTracking()
            .Where(product => product.IdCategory.HasValue)
            .GroupBy(product => product.IdCategory!.Value)
            .Select(group => new { CategoryId = group.Key, Count = group.Count() })
            .ToDictionaryAsync(item => item.CategoryId, item => item.Count, cancellationToken);
        var children = categories
            .Where(category => { return category.ParentId.HasValue; })
            .GroupBy(category => { return category.ParentId!.Value; })
            .ToDictionary(
                group =>
                {
                    return group.Key;
                },
                group =>
                {
                    return group
                        .Select(category => { return category.Id; }).ToArray();
                });
        var counts = new Dictionary<long, int>();

        int CountBranch(long categoryId, HashSet<long> visiting)
        {
            if (counts.TryGetValue(categoryId, out int cached)) return cached;
            if (!visiting.Add(categoryId)) return directCounts.GetValueOrDefault(categoryId);
            int total = directCounts.GetValueOrDefault(categoryId);
            if (children.TryGetValue(categoryId, out var childIds))
                foreach (long childId in childIds)
                    total = checked(total + CountBranch(childId, visiting));
            visiting.Remove(categoryId);
            counts[categoryId] = total;
            return total;
        }

        foreach (var category in categories) CountBranch(category.Id, []);
        return new CategoryTreeData(categories, counts);
    }

    private async Task<long[]> ReadAssignedCategoryBranchIdsAsync(CancellationToken cancellationToken)
    {
        bool tabsReady = await db.HasHomeCategoryTabsAsync(cancellationToken);
        if (!tabsReady) return [];
        var assignedIds = await db.StoreHomeCategoryTabs.AsNoTracking().Select(tab => tab.IdCategory)
            .ToListAsync(cancellationToken);
        return await ReadCategoryBranchIdsAsync(assignedIds, cancellationToken);
    }

    private async Task<long[]> ReadCategoryBranchIdsAsync(IReadOnlyCollection<long> rootIds,
        CancellationToken cancellationToken)
    {
        if (rootIds.Count == 0) return [];
        var categories = await db.StoreCategories.AsNoTracking()
            .Select(category => new CategoryNode(category.Id, category.IdParentCategory, category.TreePathNames,
                category.IsActive, category.SortOrder))
            .ToListAsync(cancellationToken);
        var children = categories.Where(category => category.ParentId.HasValue)
            .GroupBy(category => category.ParentId!.Value)
            .ToDictionary(group => group.Key, group => group.Select(category => category.Id).ToArray());
        var branchIds = new HashSet<long>();
        var pending = new Stack<long>(rootIds);
        while (pending.TryPop(out long categoryId))
        {
            if (!branchIds.Add(categoryId) || !children.TryGetValue(categoryId, out var childIds)) continue;
            foreach (long childId in childIds) pending.Push(childId);
        }

        return branchIds.ToArray();
    }

    public async Task<HomeCollectionCandidatesPage> ReadCandidatesAsync(string search, int page,
        CancellationToken cancellationToken)
    {
        long[] categoryIds = await ReadAssignedCategoryBranchIdsAsync(cancellationToken);
        var selectedProductIds = db.StoreProductCollectionItems.AsNoTracking()
            .Where(item => db.StoreProductCollections.Any(collection =>
                collection.Id == item.IdCollection && collection.CollectionKey == "selected"))
            .Select(item => item.IdProduct);
        var products = db.Products.AsNoTracking().WhereSearch(item => item.IsStoreEnabled && item.IdCategory.HasValue &&
                                                                      categoryIds.Contains(item.IdCategory.Value) &&
                                                                      !selectedProductIds.Contains(item.Id) &&
                                                                      (search == "" || item.NameFa.Contains(search) ||
                                                                       item.ProductKey.Contains(search)));
        const int pageSize = 30;
        var rows = await products.OrderBy(item => item.NameFa).ThenBy(item => item.Id)
            .Skip((page - 1) * pageSize).Take(pageSize + 1)
            .Select(item => new HomeCollectionCandidateData(item.Id, item.NameFa, item.ProductKey))
            .ToListAsync(cancellationToken);
        return new HomeCollectionCandidatesPage(rows.Take(pageSize).ToArray(), rows.Count > pageSize);
    }

    public async Task<HomeCollectionMutationStatus> AddProductsAsync(IReadOnlyCollection<decimal> productIds,
        CancellationToken cancellationToken)
    {
        decimal[] ids = productIds.Distinct().ToArray();
        if (ids.Length == 0 || ids.Length > 100) return HomeCollectionMutationStatus.InvalidProduct;
        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,
            cancellationToken);
        long[] categoryIds = await ReadAssignedCategoryBranchIdsAsync(cancellationToken);
        int availableCount = await db.Products.CountAsync(item => ids.Contains(item.Id) && item.IsStoreEnabled &&
                                                                  item.IdCategory.HasValue &&
                                                                  categoryIds.Contains(item.IdCategory.Value),
            cancellationToken);
        if (availableCount != ids.Length)
            return HomeCollectionMutationStatus.InvalidProduct;

        var collection = await db.StoreProductCollections.SingleOrDefaultAsync(item =>
            item.CollectionKey == "selected", cancellationToken);
        if (collection is null)
        {
            collection = new StoreProductCollection { CollectionKey = "selected", Name = "محصولات منتخب" };
            db.StoreProductCollections.Add(collection);
            await db.SaveChangesAsync(cancellationToken);
        }

        var existing = await db.StoreProductCollectionItems.Where(item => item.IdCollection == collection.Id)
            .Select(item => item.IdProduct).ToListAsync(cancellationToken);
        decimal[] toAdd = ids.Except(existing).ToArray();
        if (toAdd.Length > 0)
        {
            int last = await db.StoreProductCollectionItems.Where(item => item.IdCollection == collection.Id)
                .MaxAsync(item => (int?)item.SortOrder, cancellationToken) ?? 0;
            if ((long)last + toAdd.Length * 10L > int.MaxValue)
                return HomeCollectionMutationStatus.SortOrderLimit;
            db.StoreProductCollectionItems.AddRange(toAdd.Select((id, index) =>
            {
                return new StoreProductCollectionItem
                    { IdCollection = collection.Id, IdProduct = id, SortOrder = last + (index + 1) * 10 };
            }));
            await db.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return HomeCollectionMutationStatus.Saved;
    }

    public async Task<HomeCollectionMutationStatus> UpdateProductAsync(long id, int sortOrder, string operation,
        CancellationToken cancellationToken)
    {
        var item = await db.StoreProductCollectionItems
            .SingleOrDefaultAsync(entry => entry.Id == id && entry.Collection.CollectionKey == "selected", cancellationToken);
        if (item is null) return HomeCollectionMutationStatus.NotFound;
        if (operation == "remove") db.StoreProductCollectionItems.Remove(item);
        else if (operation == "save" && sortOrder >= 0) item.SortOrder = sortOrder;
        else return HomeCollectionMutationStatus.InvalidOperation;
        await db.SaveChangesAsync(cancellationToken);
        return HomeCollectionMutationStatus.Saved;
    }

    public async Task<HomeCollectionMutationStatus> UpdateProductsOrderAsync(IReadOnlyList<decimal> itemIds,
        IReadOnlyList<int> sortOrders, CancellationToken cancellationToken)
    {
        if (itemIds.Count == 0 || itemIds.Count > 500 || itemIds.Count != sortOrders.Count ||
            sortOrders.Any(order => order < 0))
            return HomeCollectionMutationStatus.InvalidOperation;
        decimal[] ids = itemIds.Distinct().ToArray();
        if (ids.Length != itemIds.Count) return HomeCollectionMutationStatus.InvalidOperation;
        var items = await db.StoreProductCollectionItems
            .Where(entry => ids.Contains(entry.Id) && entry.Collection.CollectionKey == "selected")
            .ToListAsync(cancellationToken);
        if (items.Count != ids.Length) return HomeCollectionMutationStatus.NotFound;
        var ordersById = ids.Select((id, index) => new { id, order = sortOrders[index] })
            .ToDictionary(x => x.id, x => x.order);
        foreach (var item in items) item.SortOrder = ordersById[item.Id];
        await db.SaveChangesAsync(cancellationToken);
        return HomeCollectionMutationStatus.Saved;
    }

    public async Task<HomeCollectionMutationStatus> AddCategoriesAsync(IReadOnlyCollection<long> categoryIds,
        CancellationToken cancellationToken)
    {
        long[] ids = categoryIds.Distinct().ToArray();
        if (ids.Length == 0 || ids.Length > 50) return HomeCollectionMutationStatus.InvalidCategory;

        await using var transaction = await db.Database.BeginTransactionAsync(IsolationLevel.Serializable,
            cancellationToken);
        var categoryTree = await ReadCategoryTreeAsync(cancellationToken);
        var eligibleIds = categoryTree.Categories
            .Where(category => { return category.IsActive && categoryTree.Counts.GetValueOrDefault(category.Id) > 0; })
            .Select(category => { return category.Id; }).ToHashSet();
        if (ids.Any(id => { return !eligibleIds.Contains(id); }))
            return HomeCollectionMutationStatus.InvalidCategory;

        var existing = await db.StoreHomeCategoryTabs.Where(item => ids.Contains(item.IdCategory))
            .Select(item => item.IdCategory).ToListAsync(cancellationToken);
        long[] toAdd = ids.Except(existing).ToArray();
        if (toAdd.Length > 0)
        {
            int last = await db.StoreHomeCategoryTabs.MaxAsync(item => (int?)item.SortOrder, cancellationToken) ?? 0;
            if ((long)last + toAdd.Length * 10L > int.MaxValue)
                return HomeCollectionMutationStatus.SortOrderLimit;
            db.StoreHomeCategoryTabs.AddRange(toAdd.Select((id, index) =>
            {
                return new StoreHomeCategoryTab
                    { IdCategory = id, SortOrder = last + (index + 1) * 10, IsActive = true };
            }));
            await db.SaveChangesAsync(cancellationToken);
        }

        await transaction.CommitAsync(cancellationToken);
        return HomeCollectionMutationStatus.Saved;
    }

    public async Task<HomeCollectionMutationStatus> UpdateCategoryAsync(long id, int sortOrder, bool isActive,
        string operation, CancellationToken cancellationToken)
    {
        await using var transaction =
            await db.Database.BeginTransactionAsync(IsolationLevel.Serializable, cancellationToken);
        var tab = await db.StoreHomeCategoryTabs.SingleOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (tab is null) return HomeCollectionMutationStatus.NotFound;
        if (operation == "remove")
        {
            long[] categoryIds = await ReadCategoryBranchIdsAsync([tab.IdCategory], cancellationToken);
            var items = await db.StoreProductCollectionItems.Where(item =>
                    db.StoreProductCollections.Any(collection =>
                        collection.Id == item.IdCollection && collection.CollectionKey == "selected") &&
                    db.Products.Any(product =>
                        product.Id == item.IdProduct && product.IdCategory.HasValue &&
                        categoryIds.Contains(product.IdCategory.Value)))
                .ToListAsync(cancellationToken);
            db.StoreProductCollectionItems.RemoveRange(items);
            db.StoreHomeCategoryTabs.Remove(tab);
        }
        else if (operation == "save" && sortOrder >= 0)
        {
            tab.SortOrder = sortOrder;
            tab.IsActive = isActive;
        }
        else return HomeCollectionMutationStatus.InvalidOperation;

        await db.SaveChangesAsync(cancellationToken);
        await transaction.CommitAsync(cancellationToken);
        return HomeCollectionMutationStatus.Saved;
    }

    private sealed record CategoryNode(long Id, long? ParentId, string Path, bool IsActive, int SortOrder);

    private sealed record CategoryTreeData(
        IReadOnlyList<CategoryNode> Categories,
        IReadOnlyDictionary<long, int> Counts);
}
