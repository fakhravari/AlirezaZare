window.HNUI.ready(() => window.HNUI.mount("search", document.querySelector(".search-main"), () => {
  const products = window.HNProducts;
  const mediaCdnBaseUrl = document.querySelector('meta[name="media-cdn-base-url"]')?.content || "";
  const salesPlansData = (() => {
    try {
      return JSON.parse(document.querySelector("#storeSalesPlans")?.textContent || "{}");
    } catch {
      return {};
    }
  })();
  const activePlanListings = (() => {
    const plans = new Map((salesPlansData.plans || []).map((plan) => [plan.id, plan]));
    const now = Date.now();
    return (salesPlansData.offers || []).flatMap((offer) => {
      const product = products.find((item) => Number(item.id) === Number(offer.productId));
      const plan = plans.get(offer.salesPlanId);
      if (!product || !plan || plan.isDefault || plan.isEnabled === false || offer.isEnabled === false || Number(offer.stockQuantity) <= 0) return [];
      if ((plan.startsAtUtc && now < Date.parse(plan.startsAtUtc)) || (plan.endsAtUtc && now >= Date.parse(plan.endsAtUtc))) return [];
      const overrides = offer.specificationOverrides || {};
      const normalizeLabel = value => String(value || "").trim().toLocaleLowerCase("fa").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\u200c\u200f\s]+/g, " ");
      const overrideLabels = new Set(Object.keys(overrides).map(normalizeLabel));
      const offerFeatures = (product.catalogFeatures || []).filter(item => item.kind !== 2 || !overrideLabels.has(normalizeLabel(item.featureName)));
      for (const [label, value] of Object.entries(overrides)) {
        const option = (window.HNCatalog?.catalogFeatureOptions || []).find(item => item.kind === 2 && normalizeLabel(item.featureName) === normalizeLabel(label) && normalizeLabel(item.valueName) === normalizeLabel(value));
        if (option) offerFeatures.push(option);
      }
      return [{
        ...product,
        catalogFeatures: offerFeatures,
        _salesPlanListing: {
          id: plan.id,
          code: plan.code,
          name: plan.name,
          label: plan.label,
          startsAtUtc: plan.startsAtUtc,
          endsAtUtc: plan.endsAtUtc,
          priceAmount: Number(offer.priceAmount),
          discountPercent: Number(offer.discountPercent) || 0,
          stockQuantity: Number(offer.stockQuantity),
          maxPurchaseQuantity: Number(offer.maxPurchaseQuantity) || 99,
          specificationOverrides: overrides,
        },
      }];
    });
  })();
  const listings = [...products, ...activePlanListings];
  const activePlanNames = new Map(activePlanListings.map((item) => [item._salesPlanListing.id, item._salesPlanListing.name]));
  const salesPlanFilterNames = new Map([
    ["all", "همهٔ طرح‌ها"],
    ["regular", "فروش عادی"],
    ...activePlanNames,
  ]);
  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => [...document.querySelectorAll(selector)];
  const state = {
    brand: new Set(),
    type: new Set(),
    color: new Set(),
    salesPlan: new Set(),
    availability: "all",
    discountOnly: false,
    minPrice: 0,
    maxPrice: 60,
    query: "",
    sort: "recommended",
    visible: 15,
  };
  const featureFilters = new Map();
  for (const product of listings) for (const item of product.catalogFeatures || []) {
    if (item.kind !== 2) continue;
    const featureId = String(item.featureId), valueId = String(item.valueId);
    if (!/^\d+$/.test(featureId) || !/^\d+$/.test(valueId) || !item.featureName || !item.valueName) continue;
    if (!featureFilters.has(featureId)) featureFilters.set(featureId, { name: item.featureName, icon: /^bi-[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.featureIcon || "") ? item.featureIcon : "bi-sliders", columns: item.filterColumns, values: new Map(), selected: new Set() });
    featureFilters.get(featureId).values.set(valueId, item.valueName);
  }
  let searchRenderTimer = 0;
  const attributeDefinitions = window.HNCatalog?.attributeDefinitions || {};
  const filterFields = {
    brand: { fa: "برند", en: "Brand", slug: "brand", attributeId: "brand" },
    type: { fa: "گروه محصول", en: "Product group", slug: "product-group", attributeId: "category" },
    color: { fa: "رنگ", en: "Color", slug: "color", attributeId: "color" },
    salesPlan: { fa: "طرح فروش", en: "Sales plan", slug: "sales-plan" },
    price: { fa: "بازه قیمت", en: "Price range", slug: "price-range", attributeId: "price" },
  };
  const isFilterable = (key) => attributeDefinitions[filterFields[key]?.attributeId]?.is_filterable === true;
  const hasActiveFilters = () =>
    ["brand", "type", "color", "salesPlan"].some((key) => state[key].size) ||
    [...featureFilters.values()].some(feature => feature.selected.size) ||
    state.availability !== "all" ||
    state.discountOnly ||
    state.minPrice > 0 ||
    state.maxPrice < 60 ||
    Boolean(state.query);
  const brandPersianLabels = {
    Arva: "آروا",
    Benning: "بننینگ",
    Bosch: "بوش",
    DeWalt: "دیوالت",
    Fluke: "فلوک",
    GOOT: "گوت",
    Hakko: "هاکو",
    Knipex: "کنیپکس",
    Kyoritsu: "کیوریتسو",
    Makita: "ماکیتا",
    Mastech: "مستک",
    Philips: "فیلیپس",
    Quick: "کوئیک",
    Ronix: "رونیکس",
    Stanley: "استنلی",
    Tosan: "توسن",
    "UNI-T": "یونی‌تی",
    Victor: "ویکتور",
    Weller: "ولر",
    Wiha: "ویها",
    YIHUA: "ییهوا",
  };
  const brandSlug = (brand) =>
    brand
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  const brandDisplayName = (brand) => brandPersianLabels[brand] || brand;
  const filterValueMetadata = {
    type: {
      "ابزار دستی برق‌کاری": {
        en: "Electrician hand tools",
        slug: "electrician-hand-tools",
      },
      "ایستگاه هویه": { en: "Soldering station", slug: "soldering-station" },
      "پروژکتور کارگاهی": {
        en: "Workshop floodlight",
        slug: "workshop-floodlight",
      },
      "تستر مدار": { en: "Circuit tester", slug: "circuit-tester" },
      "تستر و فازمتر": { en: "Electrical tester", slug: "electrical-tester" },
      "تستر ولتاژ": { en: "Voltage tester", slug: "voltage-tester" },
      "چراغ بازرسی": { en: "Inspection light", slug: "inspection-light" },
      "چراغ کارگاهی": { en: "Workshop light", slug: "workshop-light" },
      "دریل چکشی": { en: "Hammer drill", slug: "hammer-drill" },
      "دریل و پیچ‌گوشتی": { en: "Drill driver", slug: "drill-driver" },
      "کلمپ‌متر": { en: "Clamp meter", slug: "clamp-meter" },
      فازمتر: { en: "Voltage detector", slug: "voltage-detector" },
      "مجموعه ابزار برق‌کاری": {
        en: "Electrician tool kit",
        slug: "electrician-tool-kit",
      },
      "مولتی‌متر دیجیتال": {
        en: "Digital multimeter",
        slug: "digital-multimeter",
      },
      "هویه قلمی": { en: "Soldering iron", slug: "soldering-iron" },
      "هیتر و هویه": {
        en: "Hot air rework station",
        slug: "hot-air-rework-station",
      },
    },
  };
  const filterValueMeta = (key, value) => {
    if (key === "salesPlan") return {fa: salesPlanFilterNames.get(value) || value, en: value, slug: value};
    if (key === "brand") return {fa: brandDisplayName(value), en: value, slug: brandSlug(value)};
    if (key === "color") return window.HNProductColors?.[value] || {fa: value, en: value, slug: value, hex: "#64748b"};
    if (key === "type") {
      const category = window.HNCatalog?.categoryForSlug?.(value) || window.HNCatalog?.categoryForLabel?.(value);
      if (category) return {fa: category.fa, en: category.en, slug: category.slug};
    }
    return {fa: value, ...(filterValueMetadata[key]?.[value] || {en: value, slug: `option-${value}`})};
  };
  const createFilterOptions = (key) =>
    Object.fromEntries(
      [...new Set(products.map((product) => product[key]))].map((label) => [
        filterValueMeta(key, label).slug,
        label,
      ]),
    );
  const createCategoryFilterOptions = () => Object.fromEntries(
    Object.entries(window.HNCatalog?.categories || {})
      .filter(([id, category]) => products.some((product) =>
        window.HNCatalog?.categoryContains?.(category.slug || id, product.categoryId)))
      .map(([id, category]) => [category.slug || id, category.slug || id]),
  );
  const createLegacyFilterOptions = (key) =>
    Object.fromEntries(
      [...new Set(products.map((product) => product[key]))].map(
        (label, index) => [`option${index + 1}`, label],
      ),
    );
  const filterOptions = Object.fromEntries(Object.entries({
    brand: createFilterOptions("brand"),
    type: createCategoryFilterOptions(),
    color: Object.fromEntries(
      [
        ...new Set(
          products.flatMap((product) =>
            (product.colors || []).map((color) => color.slug),
          ),
        ),
      ].map((slug) => [slug, slug]),
    ),
    salesPlan: Object.fromEntries(salesPlanFilterNames),
  }).filter(([key, options]) => key === "salesPlan" ? Object.keys(options).length > 0 : isFilterable(key)));
  const filterConfig = Object.fromEntries(
    Object.entries(filterOptions).map(([key, options]) => [
      key,
      key === "salesPlan" ? Object.keys(options) : Object.values(options),
    ]),
  );
  let restoringUrl = false;
  function syncUrl() {
    if (restoringUrl) return;
    const params = new URLSearchParams();
    for (const [id, feature] of featureFilters) for (const value of feature.selected) params.append(`feature-${id}`, value);
    Object.entries(filterOptions).forEach(([key, options]) => {
      if (key === "type") return;
      Object.entries(options).forEach(([id, label]) => {
        if (state[key].has(key === "salesPlan" ? id : label)) params.append(filterFields[key].slug, id);
      });
    });
    state.type.forEach((value) => {
      const category = window.HNCatalog?.categoryForSlug?.(value) || window.HNCatalog?.categoryForLabel?.(value);
      params.append(filterFields.type.slug, category?.slug || filterValueMeta("type", value).slug);
    });
    if (state.minPrice > 0) params.set("price-min", String(state.minPrice));
    if (state.minPrice > 0 || state.maxPrice < 60)
      params.set(filterFields.price.slug, String(state.maxPrice));
    if (state.availability === "in-stock") params.set("available", "1");
    if (state.availability === "out-of-stock") params.set("available", "0");
    if (state.discountOnly) params.set("discounted", "1");
    if (state.query) params.set("q", state.query);
    if (state.sort !== "recommended") params.set("sort", state.sort);
    const query = params.toString();
    history.replaceState(
      null,
      "",
      `${location.pathname}${query ? `?${query}` : ""}${location.hash}`,
    );
  }
  function applyUrlState() {
    restoringUrl = true;
    state.type.clear();
    const params = new URLSearchParams(location.search);
    for (const [id, feature] of featureFilters) {
      feature.selected.clear();
      for (const value of params.getAll(`feature-${id}`)) if (feature.values.has(value)) feature.selected.add(value);
    }
    Object.keys(filterConfig).forEach((key) => {
      if (key !== "type") state[key].clear();
      const values = [
        ...new Set([
          ...params.getAll(filterFields[key].slug),
          ...(filterFields[key].slug === key ? [] : params.getAll(key)),
        ]),
      ];
      (key === "salesPlan" ? values.slice(-1) : values).forEach((value) => {
        // Accept category slugs and legacy IDs, plus filter slugs, old options, and Persian labels.
        if (key === "type") {
          const legacyOption = /^option\d+$/.test(value)
            ? createLegacyFilterOptions(key)[value]
            : Object.entries(filterValueMetadata.type).find(([, metadata]) => metadata.slug === value)?.[0] || value;
          const productCategory = products.find((product) => product.type === legacyOption);
          const catalogCategory = window.HNCatalog?.categoryForSlug?.(value) ||
            window.HNCatalog?.categories?.[value] ||
            window.HNCatalog?.categoryForLabel?.(legacyOption) ||
            (productCategory && window.HNCatalog?.categoryForSlug?.(productCategory.categorySlug));
          if (catalogCategory) state.type.add(catalogCategory.slug || catalogCategory.id);
          return;
        }
        const legacyOption = /^option\d+$/.test(value)
          ? createLegacyFilterOptions(key)[value]
          : undefined;
        const slugValue = key === "salesPlan"
          ? (Object.hasOwn(filterOptions[key], value)
            ? value
            : Object.keys(filterOptions[key]).find((id) => filterOptions[key][id] === value))
          : Object.hasOwn(filterOptions[key], value)
            ? filterOptions[key][value]
            : legacyOption || value;
        if (key === "salesPlan" && (!slugValue || slugValue === "all")) return;
        const label =
          key === "brand"
            ? brandPersianLabels[slugValue]
              ? slugValue
              : Object.keys(brandPersianLabels).find(
                  (brand) => brandPersianLabels[brand] === value,
                ) || slugValue
            : slugValue;
        if (filterConfig[key].includes(label)) {
          if (key === "salesPlan") state[key].clear();
          state[key].add(label);
        }
      });
    });
    const price = Number(
      params.get(filterFields.price.slug) ?? params.get("maxPrice"),
    );
    state.maxPrice =
      Number.isFinite(price) && price >= 1 && price <= 60 ? price : 60;
    const minPrice = Number(params.get("price-min") ?? params.get("minPrice"));
    state.minPrice = Number.isFinite(minPrice) && minPrice >= 0 && minPrice < state.maxPrice
      ? minPrice
      : 0;
    const queryFromUrl = params.get("q")?.trim() || "";
    state.query = Array.from(queryFromUrl).length >= 3 ? queryFromUrl : "";
    const availability = (
      params.get("available") ?? params.get("onlyAvailable") ?? ""
    ).toLowerCase();
    state.availability = ["0", "false", "out-of-stock", "unavailable"].includes(
      availability,
    )
      ? "out-of-stock"
      : ["1", "true", "in-stock", "available"].includes(availability)
        ? "in-stock"
        : "all";
    state.discountOnly = ["1", "true", "yes"].includes(
      (params.get("discounted") ?? params.get("discount") ?? "").toLowerCase(),
    );
    state.sort = ["recommended", "newest", "low", "high"].includes(
      params.get("sort"),
    )
      ? params.get("sort")
      : "recommended";
    syncExclusiveFilterInputs();
    $$(".filter-option input[data-filter]").forEach((input) => {
      if (input.dataset.filter !== "salesPlan")
        input.checked = state[input.dataset.filter].has(input.value);
    });
    const openFilterSlugs = new Set();
    if (state.brand.size) openFilterSlugs.add("brand");
    if (state.type.size) openFilterSlugs.add("product-group");
    if (state.salesPlan.size) openFilterSlugs.add("sales-plan");
    for (const [id, feature] of featureFilters) if (feature.selected.size) openFilterSlugs.add(`feature-${id}`);
    if (state.availability !== "all") openFilterSlugs.add("availability");
    $$(".filter-group").forEach((group) => {
      const open = openFilterSlugs.has(group.dataset.filterSlug);
      group.classList.toggle("open", open);
      group.querySelector(":scope > button")?.setAttribute(
        "aria-expanded",
        String(open),
      );
    });
    if ($("#discountFilter")) $("#discountFilter").checked = state.discountOnly;
    if ($("#minPrice")) $("#minPrice").value = state.minPrice;
    if ($("#maxPrice")) $("#maxPrice").value = state.maxPrice;
    if ($("#productSearch")) $("#productSearch").value = state.query;
    const selectedSort = $(".sort-options input[value=\"" + state.sort + "\"]");
    if (selectedSort) selectedSort.checked = true;
    restoringUrl = false;
  }
  const fa = (n) => window.HNUI.formatNumber(n);
  const isProductAvailable = (product) => {
    const saleStock = window.HNProductCard.availableStock(product, { salesPlanId: product._salesPlanListing?.id });
    if (saleStock !== null) return saleStock >= 1;
    if (typeof product.inStock === "boolean") return product.inStock;
    const inventory =
      product.stockQuantity ??
      product.inventoryCount ??
      product.quantityInStock ??
      product.availableQuantity ??
      product.stock;
    const quantity = Number(inventory);
    return Number.isFinite(quantity) && quantity >= 0 ? quantity > 0 : true;
  };
  const isProductDiscounted = (product) => {
    const discount = window.HNProductCard.priceDetails(product, product._salesPlanListing || {}).discount;
    return discount > 0 && discount < 100;
  };
  const normalizeFilterSearch = window.HNUI.normalizeSearchText;
  const isPlanListingActive = (offer, now = Date.now()) => !offer ||
    ((!offer.startsAtUtc || now >= Date.parse(offer.startsAtUtc)) &&
      (!offer.endsAtUtc || now < Date.parse(offer.endsAtUtc)));
  function buildFilters() {
    for (const [key, slug] of [["brand", "brand"], ["category", "product-group"], ["color", "color"], ["availability", "availability"], ["sales-plan", "sales-plan"]]) {
      const columns = attributeDefinitions[key]?.filterColumns;
      const group = document.querySelector(`.filter-group[data-filter-slug="${slug}"]`);
      if (group && (columns === 1 || columns === 2)) group.dataset.filterColumns = String(columns);
    }
    Object.entries(filterConfig).forEach(([key, values]) => {
      const filterName = key === "brand" ? "برند" : "گروه محصول";
      const searchBox = ["brand", "type"].includes(key)
        ? `<label class="filter-search"><i class="bi bi-search" aria-hidden="true"></i><input type="search" data-filter-search="${key}" placeholder="جستجوی فارسی یا انگلیسی ${filterName}" aria-label="جستجوی فارسی یا انگلیسی در ${key === "brand" ? "برندها" : "گروه‌های محصول"}"></label>`
        : "";
      $(`#${key}Filters`).innerHTML =
        searchBox +
        values
          .map((value) =>
            (() => {
              const metadata = filterValueMeta(key, value);
              const colorOption =
                key === "color"
                  ? `<i class="filter-color-swatch" style="--filter-color: ${metadata.hex}" aria-hidden="true"></i>`
                  : "";
              const inputType = key === "salesPlan" ? "radio" : "checkbox";
              const inputName = key === "salesPlan" ? 'name="salesPlanFilter"' : "";
              return `<label class="filter-option${key === "color" ? " filter-color-option" : key === "salesPlan" ? " filter-sales-plan-option" : ""}"><input type="${inputType}" ${inputName} value="${value}" data-filter="${key}" data-value-fa="${metadata.fa}" data-value-en="${metadata.en}" data-value-slug="${metadata.slug}"><span class="filter-option-label">${colorOption}${key === "color" ? `<span class="filter-color-name" title="${metadata.fa} ${metadata.hex}">${metadata.fa}</span>` : metadata.fa}</span></label>`;
            })(),
          )
          .join("");
    });
    const priceGroup = document.querySelector('[data-filter-slug="price-range"]');
    if (!priceGroup) return;
    for (const [id, feature] of featureFilters) {
      const group = document.createElement("div"); group.className = "filter-group"; group.dataset.filterSlug = `feature-${id}`;
      if (feature.columns === 1 || feature.columns === 2) group.dataset.filterColumns = String(feature.columns);
      const button = document.createElement("button"); button.type = "button"; button.setAttribute("aria-expanded", "false");
      const title = document.createElement("span"); title.className = "filter-group-title";
      const featureIcon = document.createElement("i"); featureIcon.className = `bi ${feature.icon}`; featureIcon.setAttribute("aria-hidden", "true");
      const featureName = document.createElement("span"); featureName.textContent = feature.name; title.append(featureIcon, featureName);
      const arrow = document.createElement("span"); arrow.className = "filter-group-arrow"; arrow.setAttribute("aria-hidden", "true");
      const icon = document.createElement("i"); icon.className = "bi bi-chevron-down"; arrow.append(icon); button.append(title, arrow);
      const options = document.createElement("div"); options.className = "filter-options";
      for (const [valueId, label] of feature.values) {
        const wrapper = document.createElement("label"); wrapper.className = "filter-option";
        const input = document.createElement("input"); input.type = "checkbox"; input.value = valueId; input.dataset.catalogFeature = id;
        input.addEventListener("change", () => { input.checked ? feature.selected.add(valueId) : feature.selected.delete(valueId); render(true, true); });
        const name = document.createElement("span"); name.className = "filter-option-label"; name.textContent = label;
        wrapper.append(input, name); options.append(wrapper);
      }
      group.append(button, options); priceGroup.before(group); feature.element = group;
    }
  }
  function syncExclusiveFilterInputs() {
    $$('input[name="availability"]').forEach((input) => {
      input.checked = input.value === state.availability;
    });
    $$('#salesPlanFilters input[name="salesPlanFilter"]').forEach((input) => {
      input.checked = state.salesPlan.has(input.value) || (!state.salesPlan.size && input.value === "all");
    });
  }
  function syncCategoryFilters() {
    const facets = window.HNCatalog.categoryFacets(state.type);
    const scope = listings.filter(product => !state.type.size || [...state.type].some(type => window.HNCatalog.categoryContains(type, product.categoryId)));
    for (const [id, feature] of featureFilters) {
      const allowed = new Set(scope.flatMap(product => (product.catalogFeatures || []).filter(item => String(item.featureId) === id && window.HNCatalog.isFeatureFilterVisible(product.categoryId, id)).map(item => String(item.valueId))));
      for (const value of feature.selected) if (!allowed.has(value)) feature.selected.delete(value);
      if (!feature.element) continue;
      feature.element.hidden = !allowed.size;
      feature.element.style.display = allowed.size ? '' : 'none';
      feature.element.querySelectorAll("input[data-catalog-feature]").forEach(input => {
        input.disabled = !allowed.has(input.value); input.checked = feature.selected.has(input.value);
        input.closest(".filter-option").hidden = input.disabled;
        input.closest(".filter-option").style.display = input.disabled ? 'none' : '';
      });
    }
    for (const key of ['brand', 'type', 'color']) {
      const container = $(`#${key}Filters`);
      const allowed = new Set(facets[key]);
      if (key !== 'type') {
        for (const value of state[key]) if (!allowed.has(value)) state[key].delete(value);
      }
      const enabled = isFilterable(key);
      container.closest('.filter-group').hidden = !enabled || !allowed.size;
      container.closest('.filter-group').style.display = enabled && allowed.size ? '' : 'none';
      container.querySelectorAll('input[data-filter]').forEach(input => {
        const visible = allowed.has(input.value);
        input.closest('.filter-option').hidden = !visible;
        input.closest('.filter-option').style.display = visible ? '' : 'none';
        input.disabled = !visible;
        input.checked = state[key].has(input.value);
      });
    }
    const planGroup = $("#salesPlanFilters")?.closest(".filter-group");
    if (planGroup) {
      planGroup.hidden = false;
      planGroup.style.display = "";
      $("#salesPlanFilters").querySelectorAll('input[data-filter="salesPlan"]').forEach((input) => {
        input.checked = state.salesPlan.has(input.value) || (!state.salesPlan.size && input.value === "all");
      });
    }
  }
  function getFiltered() {
    const selectedTypes = [...state.type];
    let list = listings.filter(
      (p) =>
        (() => {
          const offer = p._salesPlanListing;
          const amount = (offer
            ? window.HNProductCard.currentPrice(p, {salesPlanId: offer.id, priceAmount: offer.priceAmount, discountPercent: offer.discountPercent})
            : window.HNProductCard.currentPrice(p));
          const price = amount == null ? null : amount / 1000000;
          const discounted = isProductDiscounted(p);
          const available = isProductAvailable(p);
          return isPlanListingActive(offer) &&
            (state.availability === "all" || (state.availability === "in-stock" ? available : !available)) &&
            (!state.discountOnly || discounted) && (price == null ? state.minPrice === 0 && state.maxPrice === 60 : price >= state.minPrice && (state.maxPrice === 60 || price <= state.maxPrice));
        })() &&
        (!state.brand.size || state.brand.has(p.brand)) &&
        (!selectedTypes.length || selectedTypes.some((type) =>
          window.HNCatalog?.categoryContains?.(type, p.categoryId))) &&
        (!state.color.size ||
          window.HNCatalog.filterableProductColors(p).some((color) => state.color.has(color.slug))) &&
        [...featureFilters.entries()].every(([id, feature]) => !feature.selected.size ||
          (p.catalogFeatures || []).some(item => String(item.featureId) === id && window.HNCatalog.isFeatureFilterVisible(p.categoryId, id) && feature.selected.has(String(item.valueId)))) &&
        (!state.query ||
          normalizeFilterSearch([window.HNCatalog.searchText(p), ...Object.entries(p._salesPlanListing?.specificationOverrides || {}).flat()].join(" "))
            .includes(normalizeFilterSearch(state.query))) &&
        (!state.salesPlan.size || state.salesPlan.has(p._salesPlanListing?.id || "regular")),
    );
    const listingPrice = (item) => window.HNProductCard.currentPrice(item, item._salesPlanListing || {});
    if (state.sort === "low" || state.sort === "high") list.sort((a, b) => {
      const first = listingPrice(a), second = listingPrice(b);
      if (first == null || second == null) return first == null ? (second == null ? 0 : 1) : -1;
      return state.sort === "low" ? first - second : second - first;
    });
    if (state.sort === "newest") list.sort((a, b) => a.newest - b.newest);
    return list;
  }
  const card = (product) => {
    const offer = product._salesPlanListing;
    return window.HNProductCard.render(product, {
      variant: "search",
      ...(offer ? {salesPlanId: offer.id, salesPlanCode: offer.code, salesPlanName: offer.name,
        salesPlanLabel: offer.label, priceAmount: offer.priceAmount,
        discountPercent: offer.discountPercent, stockQuantity: offer.stockQuantity,
        maxPurchaseQuantity: offer.maxPurchaseQuantity} : {}),
    });
  };
  function scrollToResultsStart() {
    const results = document.querySelector(".results-area");
    if (!results) return;
    const headerOffset = document.querySelector("#mainNav")?.offsetHeight || 0;
    const targetTop =
      window.scrollY + results.getBoundingClientRect().top - headerOffset - 16;
    if (window.scrollY <= targetTop + 24) return;
    window.scrollTo({
      top: Math.max(0, targetTop),
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  }
  function render(reset = false, returnToStart = false) {
    if (reset) state.visible = 15;
    syncCategoryFilters();
    const list = getFiltered();
    const shown = list.slice(0, state.visible);
    const finished = list.length > 0 && state.visible >= list.length;
    $("#productResults").innerHTML = shown.map(card).join("");
    const comparedProducts = new Set(
      window.HNUI?.storage.json("hn-compare", []).map(String) || [],
    );
    $("#productResults")
      .querySelectorAll(".compare-trigger[data-product-id]")
      .forEach((button) => {
        const active = comparedProducts.has(String(button.dataset.productId));
        button.classList.toggle("active", active);
        button.setAttribute("aria-pressed", String(active));
        button.setAttribute(
          "aria-label",
          active ? "حذف از مقایسه" : "افزودن به مقایسه",
        );
        button.title = active ? "حذف از مقایسه" : "افزودن به مقایسه";
      });
    window.HNUI?.enhance($("#productResults"));
    $("#resultCount").textContent = fa(list.length);
    $("#filterResultCount").textContent = fa(list.length);
    const heroResultCount = $("#heroResultCount");
    if (heroResultCount) heroResultCount.textContent = fa(list.length);
    $("#endResultCount").textContent = fa(list.length);
    $("#emptyResults").hidden = list.length > 0;
    $("#productResults").hidden = list.length === 0;
    $("#loadMoreState").classList.toggle("loading", false);
    $("#loadMoreSentinel").hidden = finished || list.length === 0;
    $("#resultsEnd").hidden = !finished;
    $("#clearFilters").hidden = !hasActiveFilters();
    renderChips();
    const breadcrumb = $("#searchBreadcrumb ol");
    if (breadcrumb) {
      const selectedTypes = [...state.type];
      const selectedPaths = selectedTypes.map((type) => {
        const category = window.HNCatalog?.categoryForSlug?.(type);
        return category?.path || products.find((product) => product.categorySlug === type)?.categoryPath || ["ابزار و تجهیزات", type];
      });
      const isSalesPlanListing = state.salesPlan.size > 0;
      const sharedPathLength = selectedPaths.length
        ? selectedPaths[0].findIndex((part, index) => selectedPaths.some((path) => path[index] !== part))
        : 1;
      const categoryPath = isSalesPlanListing
        ? ["فروشگاه"]
        : selectedTypes.length === 1
          ? selectedPaths[0]
          : selectedTypes.length > 1
            ? [...selectedPaths[0].slice(0, sharedPathLength < 0 ? selectedPaths[0].length : sharedPathLength), "گروه‌های منتخب"]
            : ["ابزار و تجهیزات"];
      breadcrumb.replaceChildren();
      const appendItem = (className) => {
        const item = document.createElement("li");
        if (className) item.className = className;
        breadcrumb.append(item);
        return item;
      };
      const home = appendItem();
      const homeLink = document.createElement("a");
      homeLink.href = "/";
      homeLink.setAttribute("aria-label", "خانه");
      homeLink.innerHTML = '<i class="bi bi-house-door" aria-hidden="true"></i><span>خانه</span>';
      home.append(homeLink);
      categoryPath.forEach((part, index) => {
        const item = appendItem();
        const separator = document.createElement("i");
        separator.className = "bi bi-chevron-left";
        separator.setAttribute("aria-hidden", "true");
        item.append(separator);
        if (part === "گروه‌های منتخب") {
          item.append(document.createTextNode(part));
          return;
        }
        const link = document.createElement("a");
        link.href = part === "فروشگاه"
          ? "/Search"
          : window.HNCatalog?.categoryUrl(categoryPath.slice(0, index + 1)) || `/Search?q=${encodeURIComponent(part)}`;
        link.textContent = part;
        item.append(link);
      });
      const current = appendItem("cart-breadcrumb-current");
      const currentSeparator = document.createElement("i");
      currentSeparator.className = "bi bi-chevron-left";
      currentSeparator.setAttribute("aria-hidden", "true");
      const currentLabel = document.createElement("span");
      currentLabel.setAttribute("aria-current", "page");
      currentLabel.textContent = isSalesPlanListing
        ? "جستجو و انتخاب"
        : selectedTypes.length
          ? "نتایج جستجو"
          : "جستجو و انتخاب ابزار";
      current.append(currentSeparator, currentLabel);
    }
    syncUrl();
    if (returnToStart) requestAnimationFrame(scrollToResultsStart);
  }
  function renderChips() {
    const chips = [];
    ["brand", "type", "color", "salesPlan"].forEach((key) =>
      state[key].forEach((value) =>
        chips.push(
          (() => {
            const metadata = filterValueMeta(key, value);
            const swatch =
              key === "color"
                ? `<i class="filter-color-swatch" style="--filter-color: ${metadata.hex}" aria-hidden="true"></i>`
                : "";
            const label =
              key === "brand" ? brandDisplayName(value) : ["color", "type", "salesPlan"].includes(key) ? metadata.fa : value;
            return `<button class="filter-chip${key === "color" ? " filter-chip-color" : ""}" data-key="${key}" data-value="${value}">${swatch}${label} ×</button>`;
          })(),
        ),
      ),
    );
    if (state.minPrice > 0 || state.maxPrice < 60)
      chips.push(
        `<button class="filter-chip" data-key="price">${fa(state.minPrice)} تا ${fa(state.maxPrice)} میلیون تومان ×</button>`,
      );
    if (state.availability !== "all")
      chips.push(
        `<button class="filter-chip" data-key="available">${state.availability === "in-stock" ? "کالاهای موجود" : "کالاهای ناموجود"} ×</button>`,
      );
    if (state.discountOnly)
      chips.push(
        '<button class="filter-chip" data-key="discounted">کالاهای تخفیف‌دار ×</button>',
      );
    $("#activeChips").innerHTML = chips.join("");
    for (const [id, feature] of featureFilters) for (const value of feature.selected) {
      const chip = document.createElement("button"); chip.className = "filter-chip"; chip.type = "button";
      chip.textContent = `${feature.name}: ${feature.values.get(value)} ×`;
      chip.addEventListener("click", () => { feature.selected.delete(value); render(true, true); });
      $("#activeChips").append(chip);
    }
    const count = $("#activeChips").children.length;
    $("#activeFilterCount").textContent = fa(count);
    $("#clearFilterCount").textContent = fa(count);
    $("#clearFilterCount").setAttribute("aria-label", `${fa(count)} فیلتر فعال`);
    $$(".filter-chip[data-key]").forEach(
      (chip) =>
        (chip.onclick = () => {
          if (chip.dataset.key === "price") {
            state.minPrice = 0;
            state.maxPrice = 60;
            $("#minPrice").value = 0;
            $("#maxPrice").value = 60;
          } else if (chip.dataset.key === "available") {
            state.availability = "all";
            syncExclusiveFilterInputs();
          } else if (chip.dataset.key === "discounted") {
            state.discountOnly = false;
            $("#discountFilter").checked = false;
          } else {
            state[chip.dataset.key].delete(chip.dataset.value);
            if (chip.dataset.key === "type") {
              $$("input[data-filter=\"type\"]").forEach((input) => {
                if (input.value === chip.dataset.value) input.checked = false;
              });
            } else {
              const box = document.querySelector(
                `input[data-filter="${chip.dataset.key}"][value="${chip.dataset.value}"]`,
              );
              if (box) box.checked = false;
              if (chip.dataset.key === "salesPlan") syncExclusiveFilterInputs();
            }
          }
          updatePrice();
          render(true, true);
        }),
    );
  }
  function clearAll() {
    window.clearTimeout(searchRenderTimer);
    ["brand", "type", "color", "salesPlan"].forEach((key) => state[key].clear());
    for (const feature of featureFilters.values()) feature.selected.clear();
    state.availability = "all";
    state.discountOnly = false;
    state.minPrice = 0;
    state.maxPrice = 60;
    state.query = "";
    $$(".filter-option input").forEach((input) => (input.checked = false));
    $$(".filter-group").forEach((group) => {
      group.classList.remove("open");
      group.querySelector(":scope > button")?.setAttribute("aria-expanded", "false");
    });
    syncExclusiveFilterInputs();
    $("#minPrice").value = 0;
    $("#maxPrice").value = 60;
    $("#productSearch").value = "";
    $$("[data-filter-search]").forEach((input) => {
      input.value = "";
      input
        .closest(".filter-options")
        .querySelectorAll(".filter-option")
        .forEach((option) => option.classList.remove("filter-option-hidden"));
    });
    updatePrice();
    render(true, true);
  }
  function updatePrice() {
    state.minPrice = Number($("#minPrice").value);
    state.maxPrice = Number($("#maxPrice").value);
    const range = $(".price-range");
    range.style.setProperty("--range-start", `${(state.minPrice / 60) * 100}%`);
    range.style.setProperty("--range-end", `${(state.maxPrice / 60) * 100}%`);
    $("#minPriceLabel").textContent = fa(state.minPrice);
    $("#maxPriceLabel").textContent = state.maxPrice === 60 ? `${fa(60)}+` : fa(state.maxPrice);
  }
  buildFilters();
  $$("[data-filter-search]").forEach((input) => {
    input.addEventListener("input", () => {
      const query = normalizeFilterSearch(input.value);
      input
        .closest(".filter-options")
        .querySelectorAll(".filter-option")
        .forEach((option) => {
          const optionInput = option.querySelector("input[data-filter]");
          const searchableText = normalizeFilterSearch(
            [
              option.textContent,
              optionInput?.dataset.valueFa,
              optionInput?.dataset.valueEn,
              optionInput?.dataset.valueSlug,
            ].join(" "),
          );
          option.classList.toggle(
            "filter-option-hidden",
            !searchableText.includes(query),
          );
        });
    });
  });
  $$(".filter-group>button").forEach(
    (button) =>
      (button.onclick = () => {
        const open = button.parentElement.classList.toggle("open");
        button.setAttribute("aria-expanded", String(open));
      }),
  );
  $$(".filter-option input[data-filter]").forEach(
    (input) =>
      (input.onchange = () => {
        const set = state[input.dataset.filter];
        const value = input.value;
        if (input.dataset.filter === "salesPlan") {
          set.clear();
          if (input.checked && value !== "all") set.add(value);
          syncExclusiveFilterInputs();
        } else {
          input.checked ? set.add(value) : set.delete(value);
        }
        render(true, true);
      }),
  );
  $$('input[name="availability"]').forEach((input) => input.addEventListener("change", () => {
    if (!input.checked) return;
    state.availability = input.value;
    render(true, true);
  }));
  $("#discountFilter")?.addEventListener("change", (event) => {
    state.discountOnly = event.target.checked;
    render(true, true);
  });
  $("#minPrice")?.addEventListener("input", () => {
    if (Number($("#minPrice").value) >= state.maxPrice)
      $("#minPrice").value = Math.max(0, state.maxPrice - 1);
    updatePrice();
    render(true);
  });
  $("#maxPrice")?.addEventListener("input", () => {
    if (Number($("#maxPrice").value) <= state.minPrice)
      $("#maxPrice").value = Math.min(60, state.minPrice + 1);
    updatePrice();
    render(true);
  });
  $("#minPrice")?.addEventListener("change", () => scrollToResultsStart());
  $("#maxPrice")?.addEventListener("change", () => scrollToResultsStart());
  $("#productSearch")?.addEventListener("input", (e) => {
    const query = e.target.value.trim();
    window.clearTimeout(searchRenderTimer);
    if (Array.from(query).length < 3) {
      if (state.query) {
        state.query = "";
        render(true);
      }
      return;
    }
    searchRenderTimer = window.setTimeout(() => {
      state.query = query;
      render(true);
    }, 250);
  });
  $(".sort-options")?.addEventListener("change", (e) => {
    if (!e.target.matches('input[name="productSort"]')) return;
    state.sort = e.target.value;
    render(true, true);
  });
  $("#clearFilters")?.addEventListener("click", clearAll);
  $("#emptyResults button")?.addEventListener("click", clearAll);
  function readCart() {
    return window.HNUI?.cart.read() || [];
  }
  function cartOptionsMarkup(item) {
    const escape = window.HNUI?.escapeHtml || ((value) => String(value || ""));
    const accessories = Array.isArray(item.options?.accessories)
      ? item.options.accessories
      : [];
    const inventoryVariant = item.options?.inventoryVariant;
    if (!accessories.length && !inventoryVariant) return "";
    const accessoryMarkup = accessories.length
      ? `<div class="cart-item-option-group"><small class="cart-item-option-label">متعلقات و خدمات</small><div class="cart-item-option-list cart-item-option-list--accessories">${accessories
          .map(
            (accessory) =>
              `<span class="cart-item-option-chip cart-item-option-chip--accessory"><i class="bi bi-plus-circle" aria-hidden="true"></i><strong>${escape(accessory.name)}</strong><small class="cart-item-option-status ${accessory.required ? "is-required" : "is-optional"}">${accessory.required ? "الزامی" : "اختیاری"}</small>${Number(accessory.price) > 0 ? `<small>+ ${fa(Number(accessory.price) * 1000000)} تومان</small>` : "<small>رایگان</small>"}</span>`,
          )
          .join("")}</div></div>`
      : "";
    const inventoryMarkup = inventoryVariant?.name
      ? `<div class="cart-item-option-group"><small class="cart-item-option-label">تنوع موجودی انبار</small><div class="cart-item-option-list"><span class="cart-item-option-chip"><strong>${escape(inventoryVariant.name)}</strong></span></div></div>`
      : "";
    return `<div class="cart-item-options" aria-label="تنوع انبار و متعلقات انتخاب‌شده">${inventoryMarkup}${accessoryMarkup}</div>`;
  }
  function updateCartCount() {
    const cart = readCart(),
      count = cart.reduce((sum, item) => sum + (Number(item.quantity) || 0), 0),
      total = cart.reduce(
        (sum, item) =>
          sum + (Number(item.price) || 0) * (Number(item.quantity) || 0),
        0,
      );
    const badge = $("#searchCartCount");
    if (badge) badge.textContent = fa(count);
    const summary = $("#searchCartSummary"),
      totalBox = $("#searchCartTotal"),
      items = $("#searchCartItems"),
      footer = $("#searchCartFooter");
    if (summary) summary.textContent = `${fa(count)} محصول`;
    if (totalBox) totalBox.textContent = `${fa(total)} تومان`;
    if (items)
      items.innerHTML = cart.length
        ? cart
            .map(
              (item) =>
                `<article class="search-cart-item"><img src="${window.HNUI.escapeHtml(item.image || `${mediaCdnBaseUrl}content/products/images/card/cordless-hammer-drill-hn-001-row-001-card-800.jpg`)}" alt=""><span><strong>${window.HNUI.escapeHtml(item.name || "محصول")}</strong>${cartOptionsMarkup(item)}<small>${fa(item.price)} تومان</small></span><b>${fa(item.quantity)} عدد</b></article>`,
            )
            .join("")
        : '<div class="search-cart-empty"><i class="bi bi-bag"></i><strong>سبد خرید شما خالی است</strong></div>';
    if (footer) footer.style.display = cart.length ? "block" : "none";
  }
  const panel = $("#filterPanel"),
    backdrop = $("#filterBackdrop"),
    filterToggle = $("#mobileFilterToggle");
  const closeFilters = () => {
    const wasOpen = panel.classList.contains("open");
    panel.classList.remove("open");
    backdrop.classList.remove("open");
    filterToggle.setAttribute("aria-expanded", "false");
    if (wasOpen) {
      HNUI.scrollLock.unlock(true);
      filterToggle.focus();
    }
  };
  filterToggle.onclick = () => {
    panel.classList.add("open");
    backdrop.classList.add("open");
    filterToggle.setAttribute("aria-expanded", "true");
    HNUI.scrollLock.lock();
    setTimeout(() => $("#closeFilters").focus(), 40);
  };
  $("#closeFilters").onclick = closeFilters;
  backdrop.onclick = closeFilters;
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeFilters();
    HNUI.dialog.trap(event, panel.classList.contains("open") ? panel : null);
  });
  applyUrlState();
  updatePrice();
  render();
  let planExpiryTimer = 0;
  const schedulePlanExpiryRefresh = () => {
    window.clearTimeout(planExpiryTimer);
    const expiries = activePlanListings
      .map((item) => Date.parse(item._salesPlanListing.endsAtUtc))
      .filter((end) => Number.isFinite(end) && end > Date.now());
    if (!expiries.length) return;
    const nextExpiry = Math.min(...expiries);
    // Browser timers cannot exceed a signed 32-bit delay (about 24.8 days).
    const delay = Math.min(2147483647, Math.max(0, nextExpiry - Date.now() + 25));
    planExpiryTimer = window.setTimeout(() => {
      if (Date.now() >= nextExpiry) render(true);
      schedulePlanExpiryRefresh();
    }, delay);
  };
  schedulePlanExpiryRefresh();
  updateCartCount();
  document.addEventListener("hn:cart-change", updateCartCount);
  window.addEventListener("popstate", () => {
    applyUrlState();
    updatePrice();
    render(true);
  });
  let loading = false;
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries[0].isIntersecting || loading) return;
      const list = getFiltered();
      if (state.visible >= list.length) return;
      loading = true;
      $("#loadMoreState").classList.add("loading");
      setTimeout(() => {
        state.visible += 6;
        loading = false;
        render();
      }, 450);
    },
    { rootMargin: "300px" },
  );
  observer.observe($("#loadMoreSentinel"));
}));
