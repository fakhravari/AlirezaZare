(function (window, document) {
  "use strict";
  if (window.HNCatalog) return;
  const element = document.querySelector("#storeCatalog");
  if (!element) throw new Error("The shared #storeCatalog data block is missing.");
  const data = JSON.parse(element.textContent);
  if (data.schemaVersion !== 2) throw new Error("Unsupported catalog schemaVersion.");
  const relation = (collection, id) => {
    if (!Object.prototype.hasOwnProperty.call(collection, id))
      throw new Error("Unknown catalog relation: " + id);
    return collection[id];
  };
  const freeze = (value) => {
    if (value && typeof value === "object" && !Object.isFrozen(value)) {
      Object.values(value).forEach(freeze);
      Object.freeze(value);
    }
    return value;
  };
  const mergeSpecs = (shared = [], specific = []) => {
    const merged = new Map();
    for (const pair of [...shared, ...specific]) {
      if (!Array.isArray(pair) || pair.length < 2) continue;
      const label = String(pair[0] ?? "").trim();
      const value = String(pair[1] ?? "").trim();
      if (label && value) merged.set(label.toLocaleLowerCase("fa"), [label, value]);
    }
    return [...merged.values()];
  };
  const normalizeSpecGroups = (groups = []) => groups
    .filter((group) => group && typeof group.title === "string" && Array.isArray(group.specs))
    .map((group) => ({title: group.title.trim(), specs: group.specs.filter((pair) =>
      Array.isArray(pair) && String(pair[0] ?? "").trim() && String(pair[1] ?? "").trim())
      .map(([label, value]) => [String(label).trim(), String(value).trim()])}))
    .filter((group) => group.title && group.specs.length);
  const specificationGroups = data.specificationGroups || {};
  const specificationCategories = data.specificationCategories || {};
  const specificationFeatures = data.specificationFeatures || {};
  const resolveSpecificationValues = (assignments = []) => {
    const categories = new Map();
    for (const assignment of assignments) {
      const feature = relation(specificationFeatures, assignment.featureId);
      const category = relation(specificationCategories, feature.categoryId);
      const group = relation(specificationGroups, category.groupId);
      const categoryKey = `${category.groupId}:${feature.categoryId}`;
      if (!categories.has(categoryKey)) categories.set(categoryKey, {
        groupOrder: Number(group.order) || 0,
        categoryOrder: Number(category.order) || 0,
        featureOrder: Number(feature.order) || 0,
        groupName: String(group.name || "").trim(),
        categoryName: String(category.name || "").trim(),
        groupId: category.groupId,
        categoryId: feature.categoryId,
        specs: [],
      });
      categories.get(categoryKey).specs.push([String(feature.label || "").trim(), String(assignment.value || "").trim()]);
    }
    return [...categories.values()]
      .sort((a, b) => a.groupOrder - b.groupOrder || a.categoryOrder - b.categoryOrder)
      .map((category) => ({
        title: `${category.groupName} · ${category.categoryName}`,
        order: category.groupOrder * 10000 + category.categoryOrder,
        specs: category.specs.filter(([label, value]) => label && value),
      }))
      .filter((category) => category.specs.length)
      .map(({title, specs}) => ({title, specs}));
  };
  const attributeDefinitions = data.attributeDefinitions || {};
  const colorDefinitions = Object.fromEntries((data.catalogFeatureOptions || [])
    .filter((item) => item.kind === 2 && item.featureName === "رنگ")
    .map((item) => {
      const id = String(item.valueKey || item.valueId);
      return [id, {id, fa: item.valueName, en: item.nameEn || item.valueName,
        hex: item.hexCode || "#64748b", slug: id}];
    }));
  const categoryEntries = Object.entries(data.categories).map(([id, category]) => ({
    id, slug: String(category.slug || "").trim(), en: String(category.en || "").trim(),
    fa: String(category.fa || "").trim(), label: String(category.fa || "").trim(),
    parentId: category.parentId === null ? null : String(category.parentId || ""),
    path: [], storedPath: [...(category.path || [])],
  }));
  const categoryEntriesBySlug = new Map(categoryEntries.map((category) => [category.slug, category]));
  const categoryEntriesById = new Map(categoryEntries.map((category) => [category.id, category]));
  const categoryFeatureFilterSettings = new Map();
  for (const setting of data.categoryFeatureFilterSettings || []) {
    const categoryId = String(setting.categoryId), featureId = String(setting.featureId);
    if (!categoryFeatureFilterSettings.has(categoryId)) categoryFeatureFilterSettings.set(categoryId, new Map());
    categoryFeatureFilterSettings.get(categoryId).set(featureId, setting.isVisible === true);
  }
  const isFeatureFilterVisible = (categoryId, featureId) => {
    const visited = new Set();
    let current = categoryEntriesById.get(String(categoryId));
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      const settings = categoryFeatureFilterSettings.get(current.id);
      if (settings?.has(String(featureId))) return settings.get(String(featureId));
      current = current.parentId === null ? null : categoryEntriesById.get(current.parentId);
    }
    return true;
  };
  const filterableProductColors = product => (product.colors || []).filter(color => (product.catalogFeatures || []).some(item =>
    item.kind === 2 && item.featureName === "رنگ" && String(item.valueKey || item.valueId) === String(color.slug) && isFeatureFilterVisible(product.categoryId, item.featureId)));
  const normalizeCategoryLabel = (value) => String(value ?? "").trim()
    .toLocaleLowerCase("fa").replace(/[يى]/g, "ی").replace(/ك/g, "ک")
    .replace(/[\u200c\u200f\s]+/g, " ");
  const categoryEntriesByLabel = new Map(categoryEntries.map((category) =>
    [normalizeCategoryLabel(category.fa), category]));
  const categoryPathFromParents = (category) => {
    const path = [];
    const visited = new Set();
    let current = category;
    while (current) {
      if (visited.has(current.id)) throw new Error("Category parent cycle: " + current.id);
      visited.add(current.id);
      path.push(current.fa);
      if (current.parentId === null) {
        current = null;
      } else {
        const parent = categoryEntriesById.get(current.parentId);
        if (!parent) throw new Error("Unknown category parent: " + current.parentId);
        current = parent;
      }
      if (path.length > categoryEntries.length) throw new Error("Invalid category parent chain.");
    }
    return path.reverse();
  };
  for (const category of categoryEntries) {
    if (!category.id || !category.slug || !category.en || !category.fa ||
        (category.parentId !== null && !category.parentId))
      throw new Error("Invalid category node: " + category.id);
    const derivedPath = categoryPathFromParents(category);
    if (derivedPath.length !== category.storedPath.length ||
        !derivedPath.every((segment, index) =>
          normalizeCategoryLabel(segment) === normalizeCategoryLabel(category.storedPath[index])))
      throw new Error("Category parent/path mismatch: " + category.id);
    category.path = derivedPath;
    delete category.storedPath;
    freeze(category);
  }
  const categoryEntriesByPath = new Map(categoryEntries.map((category) =>
    [JSON.stringify(category.path.map(normalizeCategoryLabel)), category]));
  const categoryForPath = (path) => {
    const segments = (Array.isArray(path) ? path : [path]).map(normalizeCategoryLabel).filter(Boolean);
    if (!segments.length) return null;
    const exactPath = categoryEntriesByPath.get(JSON.stringify(segments));
    return exactPath || (segments.length === 1 ? categoryEntriesByLabel.get(segments[0]) || null : null);
  };
  const categorySearchUrl = (category, fallback) => {
    const params = new URLSearchParams();
    if (category?.slug) params.set("product-group", category.slug);
    else params.set("q", String(fallback || "ابزار و تجهیزات").trim());
    return "/Search?" + params.toString();
  };
  const categoryUrl = (path) => {
    const segments = Array.isArray(path) ? path : [path];
    return categorySearchUrl(categoryForPath(segments), segments.at(-1));
  };
  const categoryUrlForLabels = (labels) => {
    const rawValues = Array.isArray(labels) ? labels : [labels];
    const values = rawValues.map(normalizeCategoryLabel).filter(Boolean);
    const category = categoryForPath(rawValues) || [...values].reverse()
      .map((label) => categoryEntriesByLabel.get(label)).find(Boolean);
    return categorySearchUrl(category, values.at(-1));
  };
  const categoryForSlug = (slug) => categoryEntriesBySlug.get(String(slug || "")) ||
    categoryEntriesById.get(String(slug || "")) || null;
  const categoryForLabel = (label) => categoryEntriesByLabel.get(normalizeCategoryLabel(label)) || null;
  const categoryContains = (selectedSlug, productCategory) => {
    const selected = categoryForSlug(selectedSlug) || categoryForLabel(selectedSlug);
    let current = categoryForSlug(productCategory) || categoryForLabel(productCategory);
    while (current) {
      if (current.id === selected?.id) return true;
      current = current.parentId === null ? null : categoryEntriesById.get(current.parentId);
    }
    return false;
  };
  const categoryMatchesPath = (slug, path) => {
    const candidate = categoryForPath(path);
    return !!candidate && categoryContains(slug, candidate.id);
  };
  const normalizeLabel = (value) => String(value ?? "").trim().toLocaleLowerCase("fa").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\u200f\s]+/g, " ");
  const unusableAttributeValue = (value) => /وابسته به|بر اساس مدل|بررسی .* پیش از|اقلام.*متفاوت/i.test(value);
  let inventoryVariants = [];
  try { inventoryVariants = JSON.parse(document.querySelector("#storeSalesPlans")?.textContent || "{}").inventoryVariants || []; } catch { inventoryVariants = []; }
  const variantsByProduct = new Map();
  for (const variant of Array.isArray(inventoryVariants) ? inventoryVariants : []) {
    const productId = Number(variant.productId);
    if (!variantsByProduct.has(productId)) variantsByProduct.set(productId, []);
    variantsByProduct.get(productId).push(variant);
  }
  const ids = new Set();
  const products = data.products.map((product) => {
    if (!Number.isSafeInteger(product.id) || product.id < 1 || ids.has(product.id))
      throw new Error("Invalid/duplicate product id: " + product.id);
    ids.add(product.id);
    const brand = relation(data.brands, product.brandId);
    const category = relation(data.categories, product.categoryId);
    const resolvedCategory = categoryEntriesById.get(product.categoryId);
    if (!resolvedCategory) throw new Error("Unknown catalog category node: " + product.categoryId);
    const media = relation(data.media, product.mediaId);
    if (brand.countryCode) relation(data.countries, brand.countryCode);
    const colors = (product.catalogFeatures || [])
      .filter((item) => item.kind === 2 && item.featureName === "رنگ")
      .map((item) => relation(colorDefinitions, item.valueKey || String(item.valueId)));
    const detail = (() => {
      const sharedDetail = relation(data.details, product.detailId);
      const sharedSpecGroups = [
        ...(sharedDetail.specs?.length ? [{title: "ویژگی‌های عمومی", specs: sharedDetail.specs}] : []),
        ...normalizeSpecGroups(sharedDetail.specGroups),
      ];
      const productSpecGroups = [
        ...normalizeSpecGroups(product.specGroups),
        ...resolveSpecificationValues(product.specificationValues || []),
      ];
      const managedSpecs = new Map();
      for (const item of product.catalogFeatures || []) {
        if (item.kind !== 2 || !item.featureName || !item.valueName) continue;
        if (!managedSpecs.has(item.featureName)) managedSpecs.set(item.featureName, new Set());
        managedSpecs.get(item.featureName).add(item.valueName);
      }
      if (managedSpecs.size) productSpecGroups.push({title: "ویژگی‌های کالا", specs: [...managedSpecs].map(([label, values]) => [label, [...values].join("، ")])});
      return {...sharedDetail, specs: mergeSpecs(sharedDetail.specs), sharedSpecGroups, productSpecGroups};
    })();
    const resolvedSpecs = mergeSpecs(
      detail.sharedSpecGroups.flatMap((group) => group.specs),
      [...(product.specs || []),
        ...detail.productSpecGroups.flatMap((group) => group.specs)],
    );
    const specValueByLabel = new Map(resolvedSpecs.map(([label, value]) => [normalizeLabel(label), value]));
    const attributeValues = Object.entries(attributeDefinitions).flatMap(([key, definition]) => {
      let value = "";
      if (definition.source === "specs" || definition.source === "variants") return [];
      else if (definition.source?.startsWith("spec:")) value = specValueByLabel.get(normalizeLabel(definition.source.slice(5))) || "";
      else if (definition.source === "country") value = relation(data.countries, brand.countryCode).fa;
      else if (definition.source === "color") value = colors.map((color) => color.fa).filter(Boolean).join("، ");
      else value = String(({brand: brand.fa, type: category.fa})[definition.source] ?? product[definition.source] ?? "").trim();
      if (!value || unusableAttributeValue(value)) return [];
      return [{key, label: definition.label, icon: definition.icon, value,
        filterKey: definition.filterKey || "", is_filterable: definition.is_filterable === true,
        is_highlight: definition.is_highlight === true}];
    });
    const technicalDefinition = Object.values(attributeDefinitions).find((definition) => definition.source === "specs");
    const variantDefinition = Object.values(attributeDefinitions).find((definition) => definition.source === "variants");
    const seenLabels = new Set(attributeValues.map((attribute) => normalizeLabel(attribute.label)));
    const seenValues = new Set(attributeValues.map((attribute) => normalizeLabel(attribute.value)));
    const addDynamicAttribute = (key, label, value, definition) => {
      const normalizedLabel = normalizeLabel(label);
      const normalizedValue = normalizeLabel(value);
      if (!definition?.is_highlight || !normalizedLabel || !normalizedValue ||
          unusableAttributeValue(value) || seenLabels.has(normalizedLabel) || seenValues.has(normalizedValue)) return;
      seenLabels.add(normalizedLabel);
      seenValues.add(normalizedValue);
      attributeValues.push({key, label, icon: definition.icon, value, filterKey: "",
        is_filterable: definition.is_filterable === true, is_highlight: true});
    };
    const warehouseVariants = variantsByProduct.get(Number(product.id)) || [];
    if (variantDefinition?.is_highlight) {
      const groupedAttributes = new Map();
      warehouseVariants.forEach((variant) => (Array.isArray(variant.attributes) ? variant.attributes : []).forEach((attribute) => {
        if (!groupedAttributes.has(attribute.key)) groupedAttributes.set(attribute.key, { label: attribute.label, values: new Set() });
        groupedAttributes.get(attribute.key).values.add(attribute.display || attribute.value);
      }));
      for (const [variantKey, attribute] of groupedAttributes)
        addDynamicAttribute(`inventory-${variantKey}`, attribute.label, [...attribute.values].join(" / "), variantDefinition);
    }
    if (technicalDefinition?.is_highlight) {
      for (const [label, value] of resolvedSpecs)
        addDynamicAttribute(`spec-${normalizeLabel(label).replace(/[^\p{L}\p{N}]+/gu, "-")}`, label, value, technicalDefinition);
    }
    return freeze({
      ...product, brand: brand.name, brandFa: brand.fa, brandLogo: brand.logo,
      brandCountryCode: brand.countryCode, type: category.fa, categorySlug: category.slug,
      categoryPath: [...resolvedCategory.path],
      colors, attributeValues, detail,
      searchableAttributes: [
        ...resolvedSpecs.flatMap(([label, value]) => [label, value]),
        ...(product.catalogFeatures || []).flatMap(feature => [feature.featureName, feature.valueName]),
        ...warehouseVariants.flatMap(variant => (Array.isArray(variant.attributes) ? variant.attributes : [])
          .flatMap(attribute => [attribute.label, attribute.display || attribute.value]).filter(Boolean))
      ],
      image: media.card,
      mainImage: media.main, thumbnailImage: media.thumbnail, images: media.images, videos: media.videos,
    });
  });
  const byId = new Map(products.map((product) => [String(product.id), product]));
  const searchText = product => [product.name, product.brand, product.type, product.englishName,
    ...(product.searchableAttributes || []), product._salesPlanListing?.name,
    product._salesPlanListing?.label, product._salesPlanListing?.code].filter(Boolean).join(" ");
  // Facet choices depend on the selected branch, independently of other filters.
  const categoryFacets = (selectedCategories = []) => {
    const selected = [...selectedCategories];
    const scoped = products.filter(product => !selected.length ||
      selected.some(category => categoryContains(category, product.categoryId)));
    const values = key => [...new Set(scoped.map(product => product[key]).filter(Boolean))];
    return {
      brand: values('brand'),
      color: [...new Set(scoped.flatMap(product => filterableProductColors(product).map(color => color.slug)))],
      type: categoryEntries.filter(category =>
        (!selected.length || selected.some(parent => categoryContains(parent, category.id))) &&
        scoped.some(product => categoryContains(category.id, product.categoryId)))
        .map(category => category.slug),
    };
  };
  const productUrl = (productOrId, options = {}) => {
    const product = byId.get(String(productOrId?.id ?? productOrId));
    if (!product) return "/search";
    const path = "/products/" + product.slug + "-" + product.id;
    const salesPlanId = String(options?.salesPlanId || "").trim();
    return salesPlanId && salesPlanId !== "regular"
      ? `${path}?salesPlanId=${encodeURIComponent(salesPlanId)}`
      : path;
  };
  window.HNCountries = freeze(data.countries);
  window.HNProductColors = freeze(colorDefinitions);
  window.HNProducts = freeze(products);
  window.HNProductUrl = productUrl;
  window.HNCatalog = Object.freeze({schemaVersion: data.schemaVersion, products: window.HNProducts,
    brands: freeze(data.brands), categories: freeze(data.categories), attributeDefinitions: freeze(attributeDefinitions),
    catalogFeatureOptions: freeze(data.catalogFeatureOptions || []), filterLayout: freeze(data.filterLayout || {}),
    specificationGroups: freeze(specificationGroups), specificationCategories: freeze(specificationCategories),
    specificationFeatures: freeze(specificationFeatures), collections: freeze(data.collections), homeCategoryTabs: freeze(data.homeCategoryTabs || []),
    find: (id) => byId.get(String(id)) || null, url: productUrl, searchText,
    categoryUrl, categoryUrlForLabels, categoryForSlug, categoryForLabel, categoryContains, categoryMatchesPath,
    categoryFacets, isFeatureFilterVisible, filterableProductColors});
})(window, document);
