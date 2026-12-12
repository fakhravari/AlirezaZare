(() => {
    "use strict";

    const ui = window.AdminUI;
    if (!ui) return;
    const requests = new WeakMap();
    const pageSize = 50;
    let activeBenefitProductId = 0;
    let activeBenefitProductName = "";
    let activeProductBenefits = [];
    let accessoryProductId = 0;
    let productAccessories = [];
    let accessoryRequest = 0;
    let productUnitConversionRowId = 0;
    let activeProductActionMenu = null;
    let catalogBrandOptionsPromise = null;

    function featurePathLabel(item) {
        const ids = item?.treePathIds || String(item?.id ?? "");
        const names = item?.treePathNames || item?.name || "";
        return ids && names ? `${ids} · ${names}` : names || ids;
    }

    function isColorFeatureName(name) {
        return name === "رنگ" || name?.startsWith("رنگ ") === true;
    }

    function appendFeatureValueSwatch(parent, value) {
        if (!/^#[0-9a-f]{6}$/i.test(value?.hexCode || "")) return;
        const swatch = document.createElement("span");
        swatch.className = "ms-2";
        swatch.setAttribute("aria-hidden", "true");
        swatch.style.cssText = "display:inline-block;width:.9rem;height:.9rem;border-radius:50%;border:1px solid #94a3b8;vertical-align:middle";
        swatch.style.backgroundColor = value.hexCode;
        parent.append(swatch);
    }

    function appendColorMetadataInput(form, name, placeholder, value, maxLength, pattern) {
        const column = document.createElement("div");
        column.className = "col-12 col-sm-6 col-xl-3";
        const input = document.createElement("input");
        input.type = "text";
        input.className = "form-control form-control-sm";
        input.name = name;
        input.placeholder = placeholder;
        input.setAttribute("aria-label", placeholder);
        input.maxLength = maxLength;
        input.required = true;
        input.value = value || "";
        if (pattern) input.pattern = pattern;
        column.append(input);
        form.append(column);
    }

    function createColorMetadataForm(featureId, value = null) {
        const form = document.createElement("form");
        form.className = "row g-2 align-items-center py-2";
        form.dataset.referenceColorValue = value ? "update" : "create";
        form.dataset.adminConfirm = value ? "تغییرات رنگ ذخیره شود؟" : "رنگ جدید ثبت شود؟";
        if (value) {
            form.dataset.referenceValueUpdate = String(value.id);
            form.dataset.referenceFeatureId = String(featureId);
        } else {
            form.dataset.referenceValueCreate = String(featureId);
        }
        appendColorMetadataInput(form, "name", "نام فارسی رنگ", value?.name, 300);
        appendColorMetadataInput(form, "nameEn", "نام انگلیسی", value?.nameEn, 300);
        appendColorMetadataInput(form, "valueKey", "کلید انگلیسی مانند sky-blue", value?.valueKey, 80,
            "[a-z0-9]+(-[a-z0-9]+)*");
        appendColorMetadataInput(form, "hexCode", "کد HEX مانند #2563EB", value?.hexCode, 7,
            "#[0-9a-fA-F]{6}");
        const buttonColumn = document.createElement("div");
        buttonColumn.className = "col-12 col-xl-3 d-grid";
        const button = document.createElement("button");
        button.className = "btn btn-sm btn-outline-primary";
        button.type = "submit";
        button.textContent = value ? "ذخیرهٔ رنگ" : "افزودن رنگ";
        buttonColumn.append(button);
        form.append(buttonColumn);
        return form;
    }

    function closeProductActionMenu(returnFocus = false) {
        if (!activeProductActionMenu) return;
        const { toggle, dropdown, menu } = activeProductActionMenu;
        menu.classList.remove("show");
        menu.style.removeProperty("position"); menu.style.removeProperty("inset"); menu.style.removeProperty("top");
        menu.style.removeProperty("left"); menu.style.removeProperty("right"); menu.style.removeProperty("z-index");
        menu.style.removeProperty("max-height"); menu.style.removeProperty("overflow-y");
        dropdown.append(menu);
        toggle.setAttribute("aria-expanded", "false");
        activeProductActionMenu = null;
        if (returnFocus && toggle.isConnected) toggle.focus();
    }

    function openProductActionMenu(toggle, dropdown, menu) {
        closeProductActionMenu();
        menu.classList.add("show");
        menu.style.position = "fixed";
        menu.style.inset = "auto";
        menu.style.top = "0"; menu.style.left = "0";
        menu.style.zIndex = "1080";
        menu.style.maxHeight = `${Math.max(80, window.innerHeight - 16)}px`;
        menu.style.overflowY = "auto";
        document.body.append(menu);

        const anchor = toggle.getBoundingClientRect();
        const size = menu.getBoundingClientRect();
        const below = window.innerHeight - anchor.bottom - 8;
        const above = anchor.top - 8;
        const openBelow = size.height <= below || below >= above;
        const top = openBelow ? Math.min(anchor.bottom, window.innerHeight - size.height - 8) : Math.max(8, anchor.top - size.height);
        const left = document.documentElement.dir === "rtl"
            ? Math.max(8, Math.min(anchor.right - size.width, window.innerWidth - size.width - 8))
            : Math.max(8, Math.min(anchor.left, window.innerWidth - size.width - 8));
        menu.style.top = `${top}px`; menu.style.left = `${left}px`;
        toggle.setAttribute("aria-expanded", "true");
        activeProductActionMenu = { toggle, dropdown, menu };
    }

    document.addEventListener("click", event => {
        if (activeProductActionMenu && !activeProductActionMenu.menu.contains(event.target)
            && event.target !== activeProductActionMenu.toggle && !activeProductActionMenu.toggle.contains(event.target)) closeProductActionMenu();
    });
    document.addEventListener("keydown", event => { if (event.key === "Escape" && activeProductActionMenu) closeProductActionMenu(true); });
    document.addEventListener("scroll", () => closeProductActionMenu(), true);
    window.addEventListener("resize", () => closeProductActionMenu());

    async function loadCatalogFeatureManager(page) {
        const host = page.querySelector("[data-catalog-feature-manager]");
        if (!host) return;
        const status = host.querySelector("[data-feature-manager-status]");
        status.textContent = "در حال دریافت مرجع ویژگی‌ها…";
        try {
            const [features, kinds] = await Promise.all([ui.getJson("/api/admin/store/catalog-features"), ui.getJson("/api/admin/store/catalog-features/kinds")]);
            const kindsHost = host.querySelector("[data-reference-feature-kinds]");
            if (kindsHost) {
                kindsHost.replaceChildren();
                for (const kind of kinds.filter(item => !host.dataset.selectedKind || String(item.id) === host.dataset.selectedKind)) {
                    const column = document.createElement("div"), section = document.createElement("section"), heading = document.createElement("h3"), actions = document.createElement("div"), button = document.createElement("button"), list = document.createElement("div");
                    column.className = "col-lg-12"; section.className = "border rounded p-3 h-100"; section.dataset.referenceFeatureKind = kind.id; heading.className = "h5"; heading.textContent = kind.name;
                    actions.className = "d-flex justify-content-end mb-2"; button.className = "btn btn-outline-primary"; button.type = "button"; button.dataset.referenceFeatureOpen = kind.id; button.textContent = "افزودن ویژگی"; actions.append(button);
                    list.className = "admin-permission-tree overflow-auto border rounded mb-3 p-2"; list.dataset.referenceFeatureList = kind.id; list.setAttribute("role", "tree"); list.setAttribute("aria-label", `درخت ${kind.name}`);
                    section.append(heading, actions, list); column.append(section); kindsHost.append(column);
                }
            }
            for (const { id: kind } of kinds) {
                const list = host.querySelector(`[data-reference-feature-list="${kind}"]`);
                if (!list) continue;
                list.replaceChildren();
                const rows = features.filter(feature => feature.kind === kind);
                if (!rows.length) { const empty = document.createElement("p"); empty.className = "text-muted small"; empty.textContent = "هنوز ویژگی‌ای تعریف نشده است."; list.append(empty); }
                const rootList = document.createElement("ul"); rootList.className = "admin-permission-list"; rootList.setAttribute("role", "group");
                if (rows.length) list.append(rootList);
                for (const feature of rows) {
                    const isColorFeature = isColorFeatureName(feature.name);
                    const node = document.createElement("li"); node.className = "admin-permission-node"; node.setAttribute("role", "treeitem");
                    const row = document.createElement("div"); row.className = "admin-permission-row";
                    const childList = document.createElement("ul"); childList.className = "admin-permission-list"; childList.setAttribute("role", "group"); childList.hidden = true;
                    const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "admin-permission-toggle";
                    toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", `بازکردن ${featurePathLabel(feature)}`);
                    toggle.append(Object.assign(document.createElement("span"), { className: "admin-permission-chevron", textContent: "›" }));
                    toggle.addEventListener("click", () => {
                        const expanded = toggle.getAttribute("aria-expanded") !== "true";
                        toggle.setAttribute("aria-expanded", String(expanded));
                        toggle.setAttribute("aria-label", `${expanded ? "بستن" : "بازکردن"} ${featurePathLabel(feature)}`);
                        node.setAttribute("aria-expanded", String(expanded)); childList.hidden = !expanded;
                    });
                    const title = document.createElement("strong"); title.className = "admin-permission-name"; title.textContent = featurePathLabel(feature);
                    const editIcon = document.createElement("button"); editIcon.type = "button"; editIcon.className = "btn btn-sm btn-outline-secondary text-nowrap";
                    editIcon.dataset.referenceEditIcon = String(feature.id); editIcon.dataset.iconClass = feature.iconClass || "bi-sliders"; editIcon.dataset.filterColumns = String(feature.filterColumns || 2); editIcon.dataset.featureKind = String(feature.kind); editIcon.textContent = feature.kind === 2 ? "تنظیم فیلتر" : "آیکن فیلتر";
                    const rename = document.createElement("button"); rename.type = "button"; rename.className = "btn btn-sm btn-outline-secondary";
                    rename.dataset.referenceRenameFeature = String(feature.id); rename.dataset.currentName = feature.name; rename.textContent = "ویرایش نام";
                    if (isColorFeature) { rename.disabled = true; rename.title = "نام ریشهٔ رنگ برای اتصال رنگ‌ها ثابت است."; }
                    const removeFeature = document.createElement("button"); removeFeature.type = "button"; removeFeature.className = "btn btn-sm btn-outline-danger";
                    removeFeature.dataset.referenceDeleteFeature = String(feature.id); removeFeature.dataset.adminConfirm = `ویژگی «${feature.name}» و مقدارهای استفاده‌نشدهٔ آن حذف شوند؟`;
                    removeFeature.textContent = "حذف"; removeFeature.disabled = !feature.canDelete;
                    removeFeature.title = feature.canDelete ? "حذف ویژگی استفاده‌نشده" : "این ویژگی به دسته، کالا یا تنوع کالا متصل است.";
                    row.append(toggle, title, editIcon, rename, removeFeature); node.append(row);
                    for (const value of feature.values || []) {
                        const valueNode = document.createElement("li"); valueNode.className = "admin-permission-node"; valueNode.setAttribute("role", "treeitem");
                        const valueRow = document.createElement("div"); valueRow.className = "admin-permission-row";
                        valueRow.append(Object.assign(document.createElement("span"), { className: "admin-permission-toggle-spacer" }));
                        const valueLabel = document.createElement("span"); valueLabel.className = `admin-permission-name${value.isActive ? "" : " text-muted"}`;
                        valueLabel.textContent = value.isActive ? featurePathLabel(value) : `${featurePathLabel(value)} (غیرفعال)`;
                        const removeValue = document.createElement("button"); removeValue.type = "button"; removeValue.className = "btn btn-sm btn-outline-danger text-nowrap";
                        removeValue.dataset.referenceDeleteValue = String(value.id); removeValue.dataset.referenceFeatureId = String(feature.id);
                        removeValue.dataset.adminConfirm = `مقدار «${value.name}» حذف شود؟`; removeValue.textContent = "حذف";
                        removeValue.disabled = !value.canDelete; removeValue.title = value.canDelete ? "حذف مقدار استفاده‌نشده" : "این مقدار به کالا یا تنوعی اختصاص داده شده است.";
                        if (isColorFeature) {
                            appendFeatureValueSwatch(valueRow, value);
                            valueRow.append(valueLabel, removeValue);
                            valueNode.append(valueRow);
                            if (value.isActive) valueNode.append(createColorMetadataForm(feature.id, value));
                            childList.append(valueNode);
                            continue;
                        }
                        const edit = document.createElement("button"); edit.type = "button"; edit.className = "btn btn-sm btn-outline-secondary text-nowrap";
                        edit.dataset.referenceRenameValue = String(value.id); edit.dataset.referenceFeatureId = String(feature.id);
                        edit.dataset.currentName = value.name; edit.textContent = "ویرایش مقدار"; edit.disabled = !value.isActive;
                        appendFeatureValueSwatch(valueRow, value);
                        valueRow.append(valueLabel, edit, removeValue); valueNode.append(valueRow); childList.append(valueNode);
                    }
                    if (!(feature.values || []).length) {
                        const emptyNode = document.createElement("li"); emptyNode.className = "admin-permission-node";
                        const emptyRow = document.createElement("div"); emptyRow.className = "admin-permission-row text-muted small";
                        emptyRow.append(Object.assign(document.createElement("span"), { className: "admin-permission-toggle-spacer" }));
                        emptyRow.append(document.createTextNode("مقداری ثبت نشده است.")); emptyNode.append(emptyRow); childList.append(emptyNode);
                    }
                    if (feature.isActive) {
                        const valueNode = document.createElement("li"); valueNode.className = "admin-permission-node";
                        if (isColorFeature) {
                            valueNode.append(createColorMetadataForm(feature.id));
                            childList.append(valueNode);
                        } else {
                        const form = document.createElement("form"); form.className = "admin-permission-row"; form.dataset.referenceValueCreate = String(feature.id); form.dataset.adminConfirm = "مقدار جدید ثبت شود؟";
                        form.append(Object.assign(document.createElement("span"), { className: "admin-permission-toggle-spacer" }));
                        const input = document.createElement("input"); input.className = "form-control form-control-sm"; input.name = "name"; input.maxLength = kind === 1 ? 100 : 300; input.placeholder = "مقدار جدید"; input.required = true;
                        const button = document.createElement("button"); button.className = "btn btn-sm btn-outline-primary text-nowrap"; button.type = "submit"; button.textContent = "افزودن مقدار";
                        form.append(input, button); valueNode.append(form); childList.append(valueNode);
                        }
                    }
                    node.append(childList); rootList.append(node);
                }
            }
            status.textContent = "مرجع ویژگی‌ها به‌روز است.";
        } catch (error) { status.textContent = error.message || "دریافت مرجع ویژگی‌ها ناموفق بود."; status.classList.add("text-danger"); }
    }

    async function loadCategoryFeatures(form, preserveSelection = false) {
        const host = form.querySelector("[data-category-features]");
        if (!host) return;
        const previous = preserveSelection ? new Set([...host.querySelectorAll("[data-feature-choice]:checked")].filter(input => !input.disabled || input.dataset.featureDirect === "true").map(input => input.value)) : null;
        const key = form.elements.key.value;
        const request = host.__featureRequest = (host.__featureRequest || 0) + 1;
        const message = host.querySelector("[data-feature-message]");
        const save = host.querySelector("[data-feature-save]");
        const filterSave = host.querySelector("[data-category-filter-save]");
        save.disabled = true;
        filterSave.disabled = true;
        message.textContent = "در حال دریافت ویژگی‌ها...";
        try {
            const [features, assigned, kinds] = await Promise.all([
                ui.getJson("/api/admin/store/catalog-features"),
                ui.getJson(`/api/admin/store/catalog-features/categories/${encodeURIComponent(key)}`),
                ui.getJson("/api/admin/store/catalog-features/kinds")
            ]);
            if (request !== host.__featureRequest || form.elements.key.value !== key) return;
            const direct = previous || new Set(assigned.direct.map(String));
            const inherited = new Set(assigned.inherited.map(String));
            const groups = host.querySelector("[data-feature-groups]");
            const select = host.querySelector("[data-feature-value-owner]");
            const kindSelect = host.querySelector("[data-feature-kind]"), selectedKind = kindSelect.value;
            kindSelect.replaceChildren(...kinds.map(kind => new Option(kind.name, kind.id))); if (selectedKind) kindSelect.value = selectedKind;
            groups.replaceChildren(); select.replaceChildren(new Option("انتخاب ویژگی", ""));
            for (const { id: kind, name: title } of kinds) {
                const section = document.createElement("section"); section.className = "border rounded p-2 mb-2";
                const heading = document.createElement("h4"); heading.className = "fs-6"; heading.textContent = title; section.append(heading);
                const rootList = document.createElement("ul"); rootList.className = "admin-permission-list"; rootList.setAttribute("role", "tree"); section.append(rootList);
                for (const feature of features.filter(item => item.kind === kind && item.isActive)) {
                    const id = String(feature.id);
                    const isColorFeature = isColorFeatureName(feature.name);
                    if (!isColorFeature) select.append(new Option(`${featurePathLabel(feature)} — ${title}`, id));
                    const node = document.createElement("li"); node.className = "admin-permission-node"; node.setAttribute("role", "treeitem");
                    const row = document.createElement("div"); row.className = "admin-permission-row";
                    const childList = document.createElement("ul"); childList.className = "admin-permission-list"; childList.setAttribute("role", "group"); childList.hidden = true;
                    const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "admin-permission-toggle";
                    toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", `بازکردن ${featurePathLabel(feature)}`);
                    toggle.append(Object.assign(document.createElement("span"), { className: "admin-permission-chevron", textContent: "›" }));
                    toggle.addEventListener("click", () => {
                        const expanded = toggle.getAttribute("aria-expanded") !== "true";
                        toggle.setAttribute("aria-expanded", String(expanded)); toggle.setAttribute("aria-label", `${expanded ? "بستن" : "بازکردن"} ${featurePathLabel(feature)}`);
                        node.setAttribute("aria-expanded", String(expanded)); childList.hidden = !expanded;
                    });
                    const input = document.createElement("input"); input.type = "checkbox"; input.className = "form-check-input ms-2";
                    input.dataset.featureChoice = ""; input.value = id; input.checked = direct.has(id) || inherited.has(id); input.disabled = inherited.has(id);
                    input.dataset.featureDirect = String(direct.has(id));
                    const name = document.createElement("label"); name.className = "admin-permission-choice"; name.htmlFor = `category-feature-${id}`; input.id = name.htmlFor;
                    const nameText = document.createElement("span"); nameText.className = "admin-permission-name"; nameText.textContent = featurePathLabel(feature) + (inherited.has(id) ? " (ارث‌برده از دستهٔ والد)" : ""); name.append(input, nameText);
                    const rename = document.createElement("button"); rename.type = "button"; rename.className = "btn btn-xs btn-outline-secondary me-2";
                    rename.dataset.featureRename = id; rename.dataset.featureCurrentName = feature.name; rename.textContent = "ویرایش نام";
                    if (isColorFeature) { rename.disabled = true; rename.title = "نام ریشهٔ رنگ برای اتصال رنگ‌ها ثابت است."; }
                    const activeValues = (feature.values || []).filter(value => value.isActive);
                    if (!activeValues.length) {
                        const emptyNode = document.createElement("li"); emptyNode.className = "admin-permission-node";
                        const emptyRow = document.createElement("div"); emptyRow.className = "admin-permission-row text-muted small";
                        emptyRow.append(Object.assign(document.createElement("span"), { className: "admin-permission-toggle-spacer" }));
                        emptyRow.append(document.createTextNode("هنوز مقداری ثبت نشده است.")); emptyNode.append(emptyRow); childList.append(emptyNode);
                    }
                    for (const value of activeValues) {
                        const valueNode = document.createElement("li"); valueNode.className = "admin-permission-node"; valueNode.setAttribute("role", "treeitem");
                        const valueRow = document.createElement("div"); valueRow.className = "admin-permission-row";
                        valueRow.append(Object.assign(document.createElement("span"), { className: "admin-permission-toggle-spacer" }));
                        const editValue = document.createElement("button"); editValue.type = "button"; editValue.className = "btn btn-xs btn-outline-secondary m-1";
                        editValue.dataset.featureRenameValue = String(value.id); editValue.dataset.featureOwner = id;
                        editValue.dataset.featureCurrentName = value.name; editValue.textContent = `ویرایش ${featurePathLabel(value)}`;
                        const valueName = document.createElement("span"); valueName.className = "admin-permission-name"; valueName.textContent = featurePathLabel(value);
                        if (isColorFeature) appendFeatureValueSwatch(valueRow, value);
                        valueRow.append(valueName, editValue); valueNode.append(valueRow); childList.append(valueNode);
                    }
                    row.append(toggle, name, rename); node.append(row, childList); rootList.append(node);
                }
                groups.append(section);
            }
            const filterHost = host.querySelector("[data-category-filter-settings]");
            const assignedIds = new Set([...assigned.direct, ...assigned.inherited].map(String));
            const directSettings = new Map((assigned.filterSettings || []).map(item => [String(item.featureId), item.isVisible]));
            const inheritedSettings = new Map((assigned.inheritedFilterSettings || []).map(item => [String(item.featureId), item.isVisible]));
            const displayFeatures = features.filter(feature => feature.kind === 2 && feature.isActive && assignedIds.has(String(feature.id)));
            filterHost.replaceChildren();
            for (const feature of displayFeatures) {
                const id = String(feature.id), inheritedVisible = inheritedSettings.get(id) ?? true;
                const row = document.createElement("div"); row.className = "row g-2 align-items-center mb-2";
                const name = document.createElement("label"); name.className = "col-sm-7"; name.htmlFor = `category-filter-${id}`; name.textContent = feature.name;
                const column = document.createElement("div"); column.className = "col-sm-5";
                const select = document.createElement("select"); select.className = "form-select form-select-sm"; select.id = name.htmlFor; select.dataset.categoryFilterFeature = id;
                select.add(new Option(`ارث‌بری (${inheritedVisible ? "نمایش" : "پنهان"})`, "inherit")); select.add(new Option("نمایش", "show")); select.add(new Option("پنهان", "hide"));
                select.value = directSettings.has(id) ? (directSettings.get(id) ? "show" : "hide") : "inherit";
                column.append(select); row.append(name, column); filterHost.append(row);
            }
            if (!displayFeatures.length) filterHost.textContent = "ابتدا ویژگی نمایشی را برای این دسته یا والد آن ذخیره کنید.";
            filterSave.disabled = !displayFeatures.length;
            message.textContent = ""; save.disabled = false;
        } catch (error) {
            if (request !== host.__featureRequest || form.elements.key.value !== key) return;
            host.querySelector("[data-feature-groups]").replaceChildren();
            host.querySelector("[data-category-filter-settings]").replaceChildren();
            message.textContent = error.message || "دریافت ویژگی‌ها ناموفق بود.";
        }
    }

    document.addEventListener("click", event => {
        const productButton = event.target.closest("[data-product-features]");
        if (productButton) {
            const page = productButton.closest('[data-admin-section="products"]');
            const product = page?.__adminRows?.[Number(productButton.dataset.productFeatures)];
            const form = document.querySelector("[data-product-features-form]");
            if (!product || !form) return;
            const id = String(product.id);
            form.elements.productId.value = id;
            form.querySelector("[data-product-features-name]").textContent = product.name;
            const status = form.querySelector("[data-product-features-status]");
            const choices = form.querySelector("[data-product-features-choices]");
            const save = form.querySelector('[type="submit"]');
            choices.replaceChildren(); save.disabled = true; status.textContent = "در حال دریافت ویژگی‌ها...";
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("product-features-modal")).show();
            void Promise.all([ui.getJson("/api/admin/store/catalog-features"), ui.getJson(`/api/admin/store/catalog-features/products/${encodeURIComponent(id)}`)])
                .then(([features, productData]) => {
                    if (form.elements.productId.value !== id) return;
                    const allowed = new Set(productData.featureIds.map(String));
                    const selected = new Set(productData.selections.map(item => `${item.featureId}:${item.valueId}`));
                    for (const feature of features.filter(item => item.kind === 2 && item.isActive && allowed.has(String(item.id)))) {
                        const tree = document.createElement("ul"); tree.className = "admin-permission-list";
                        const featureNode = document.createElement("li"); featureNode.className = "admin-permission-node";
                        const featureRow = document.createElement("div"); featureRow.className = "admin-permission-row";
                        const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "admin-permission-toggle";
                        const valueList = document.createElement("ul"); valueList.className = "admin-permission-list";
                        const groupLabel = document.createElement("label"); groupLabel.className = "admin-permission-choice";
                        const groupInput = document.createElement("input"); groupInput.type = "checkbox"; groupInput.className = "form-check-input ms-2";
                        const groupName = document.createElement("span"); groupName.className = "admin-permission-name"; groupName.textContent = featurePathLabel(feature);
                        groupLabel.append(groupInput, groupName);
                        for (const value of feature.values.filter(item => item.isActive)) {
                            const valueNode = document.createElement("li"); valueNode.className = "admin-permission-node";
                            const row = document.createElement("div"); row.className = "admin-permission-row";
                            row.append(Object.assign(document.createElement("span"), { className: "admin-permission-toggle-spacer" }));
                            const label = document.createElement("label"); label.className = "admin-permission-choice";
                            const input = document.createElement("input"); input.type = "checkbox"; input.className = "form-check-input ms-2";
                            input.dataset.productFeature = String(feature.id); input.value = String(value.id);
                            input.checked = selected.has(`${feature.id}:${value.id}`);
                            const valueName = document.createElement("span"); valueName.className = "admin-permission-name"; valueName.textContent = featurePathLabel(value);
                            label.append(input); appendFeatureValueSwatch(label, value); label.append(valueName);
                            row.append(label); valueNode.append(row); valueList.append(valueNode);
                        }
                        const inputs = [...valueList.querySelectorAll("[data-product-feature]")];
                        const updateGroup = () => {
                            const count = inputs.filter(input => input.checked).length;
                            groupInput.checked = inputs.length > 0 && count === inputs.length;
                            groupInput.indeterminate = count > 0 && count < inputs.length;
                        };
                        groupInput.disabled = inputs.length === 0;
                        groupInput.addEventListener("change", () => { inputs.forEach(input => { input.checked = groupInput.checked; }); updateGroup(); });
                        valueList.addEventListener("change", updateGroup); updateGroup();
                        const setExpanded = expanded => {
                            valueList.hidden = !expanded; toggle.setAttribute("aria-expanded", String(expanded));
                            toggle.setAttribute("aria-label", `${expanded ? "بستن" : "بازکردن"} ${featurePathLabel(feature)}`);
                        };
                        toggle.append(Object.assign(document.createElement("span"), { className: "admin-permission-chevron", textContent: "›" }));
                        toggle.addEventListener("click", () => setExpanded(valueList.hidden));
                        setExpanded(inputs.some(input => input.checked));
                        if (!inputs.length) {
                            const empty = document.createElement("li"); empty.className = "admin-permission-row text-muted small"; empty.textContent = "مقدار فعالی ثبت نشده است."; valueList.append(empty);
                        }
                        featureRow.append(toggle, groupLabel); featureNode.append(featureRow, valueList); tree.append(featureNode); choices.append(tree);
                    }
                    status.textContent = choices.children.length ? "" : "برای دستهٔ کالا ویژگی نمایشی تعریف نشده است.";
                    save.disabled = false;
                }).catch(error => { if (form.elements.productId.value === id) status.textContent = error.message || "دریافت ویژگی‌های کالا ناموفق بود."; });
            return;
        }
        const button = event.target.closest("[data-feature-create], [data-feature-value-create], [data-feature-save], [data-feature-rename], [data-feature-rename-value], [data-category-filter-save]");
        if (!button) return;
        const form = button.closest("[data-category-content-form]");
        const host = button.closest("[data-category-features]");
        if (!form || !host || button.disabled) return;
        const token = form.querySelector('[name="__RequestVerificationToken"]')?.value || "";
        let url = "/api/admin/store/catalog-features";
        let method = "POST";
        let body;
        if (button.hasAttribute("data-category-filter-save")) {
            url += `/categories/${encodeURIComponent(form.elements.key.value)}/filters`; method = "PUT";
            body = { settings: [...host.querySelectorAll("[data-category-filter-feature]")].filter(select => select.value !== "inherit").map(select => ({ featureId: Number(select.dataset.categoryFilterFeature), isVisible: select.value === "show" })) };
        } else if (button.hasAttribute("data-feature-rename") || button.hasAttribute("data-feature-rename-value")) {
            const name = window.prompt("نام جدید را وارد کنید:", button.dataset.featureCurrentName || "");
            if (name === null) return;
            body = { name: name.trim() };
            if (!body.name) { ui.notify("نام را وارد کنید.", "danger"); return; }
            const id = button.dataset.featureRename || button.dataset.featureOwner;
            url += `/${encodeURIComponent(id)}`;
            if (button.dataset.featureRenameValue) url += `/values/${encodeURIComponent(button.dataset.featureRenameValue)}`;
            method = "PUT";
        } else if (button.hasAttribute("data-feature-create")) {
            body = { name: host.querySelector("[data-feature-name]").value.trim(), kind: Number(host.querySelector("[data-feature-kind]").value) };
            if (!body.name) { ui.notify("نام ویژگی را وارد کنید.", "danger"); return; }
        } else if (button.hasAttribute("data-feature-value-create")) {
            const id = host.querySelector("[data-feature-value-owner]").value;
            body = { name: host.querySelector("[data-feature-value-name]").value.trim() };
            if (!id || !body.name) { ui.notify("ویژگی و نام مقدار را وارد کنید.", "danger"); return; }
            url += `/${encodeURIComponent(id)}/values`;
        } else {
            url += `/categories/${encodeURIComponent(form.elements.key.value)}`; method = "PUT";
            body = { featureIds: [...host.querySelectorAll("[data-feature-choice]:checked")].filter(input => !input.disabled || input.dataset.featureDirect === "true").map(input => Number(input.value)) };
        }
        button.disabled = true;
        void ui.getJson(url, { method, headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
            .then(async () => {
                if (button.hasAttribute("data-feature-create")) host.querySelector("[data-feature-name]").value = "";
                if (button.hasAttribute("data-feature-value-create")) host.querySelector("[data-feature-value-name]").value = "";
                ui.notify(button.hasAttribute("data-category-filter-save") ? "تنظیم نمایش فیلترها ذخیره شد." : "اطلاعات ویژگی ذخیره شد.", "success");
                await loadCategoryFeatures(form, !button.hasAttribute("data-feature-save"));
            }).catch(error => ui.notify(error.message || "ذخیرهٔ ویژگی ناموفق بود.", "danger"))
            .finally(() => { button.disabled = false; });
    });

    document.addEventListener("input", event => { if (event.target.matches("[data-category-editor] [name='key']")) event.target.setCustomValidity(""); });
    document.addEventListener("submit", event => {
        const form = event.target.closest("[data-product-features-form]");
        if (!form) return;
        event.preventDefault();
        const button = form.querySelector('[type="submit"]');
        if (button.disabled) return;
        const id = form.elements.productId.value;
        const selections = [...form.querySelectorAll("[data-product-feature]:checked")].map(input => ({ featureId: Number(input.dataset.productFeature), valueId: Number(input.value) }));
        const token = form.querySelector('[name="__RequestVerificationToken"]')?.value || "";
        button.disabled = true;
        void ui.getJson(`/api/admin/store/catalog-features/products/${encodeURIComponent(id)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify({ selections }) })
            .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("product-features-modal"))?.hide(); })
            .catch(error => ui.notify(error.message || "ذخیرهٔ ویژگی‌های کالا ناموفق بود.", "danger"))
            .finally(() => { button.disabled = false; });
    });

    function updateProductUnitConversionOptions(form) {
        const state = form.__productUnitConversionState;
        if (!state) return;
        const baseUnitId = form.elements.unitId.value;
        const selects = [...state.host.querySelectorAll("[data-unit-conversion-choice]")];
        for (const select of selects) {
            const otherSelections = new Set(selects.filter(other => other !== select).map(other => other.value).filter(Boolean));
            for (const option of select.options) {
                if (!option.value) continue;
                option.disabled = option.value === baseUnitId || otherSelections.has(option.value);
            }
        }
    }

    function appendProductUnitConversionRow(form, conversion = {}) {
        const state = form.__productUnitConversionState;
        if (!state) return;
        const id = ++productUnitConversionRowId;
        const row = document.createElement("div"); row.className = "row g-2 align-items-end"; row.dataset.unitConversionRow = "true";
        const unitField = document.createElement("div"); unitField.className = "col-md-5";
        const unitLabel = document.createElement("label"); unitLabel.className = "form-label"; unitLabel.htmlFor = `product-unit-conversion-${id}`; unitLabel.textContent = "واحد تبدیل";
        const select = document.createElement("select"); select.id = unitLabel.htmlFor; select.className = "form-select"; select.required = true; select.dataset.unitConversionChoice = "true";
        select.append(new Option("انتخاب واحد", ""));
        for (const unit of state.units) select.append(new Option(unit.name, String(unit.id)));
        select.value = conversion.unitId == null ? "" : String(conversion.unitId);
        unitField.append(unitLabel, select);

        const factorField = document.createElement("div"); factorField.className = "col-md-5";
        const factorLabel = document.createElement("label"); factorLabel.className = "form-label"; factorLabel.htmlFor = `product-unit-conversion-factor-${id}`; factorLabel.textContent = "ضریب نسبت به واحد پایه";
        const factor = document.createElement("input"); factor.id = factorLabel.htmlFor; factor.className = "form-control"; factor.type = "number";
        factor.name = "conversionFactor"; factor.min = "0.000000001"; factor.max = "999999999.999999999"; factor.step = "any"; factor.required = true;
        factor.value = conversion.conversionFactor == null ? "1" : String(conversion.conversionFactor);
        factorField.append(factorLabel, factor);

        const removeField = document.createElement("div"); removeField.className = "col-md-2 d-grid";
        const remove = document.createElement("button"); remove.type = "button"; remove.className = "btn btn-outline-danger"; remove.dataset.removeUnitConversion = "true";
        remove.textContent = "حذف"; remove.setAttribute("aria-label", "حذف واحد تبدیل از فرم کالا");
        removeField.append(remove);
        row.append(unitField, factorField, removeField); state.host.append(row);
        select.addEventListener("change", () => updateProductUnitConversionOptions(form));
        updateProductUnitConversionOptions(form);
    }

    function setProductUnitConversions(form, mode, units, conversions = [], baseUnitId = "", unavailableUnitIds = []) {
        const host = form.querySelector(`[data-product-${mode}-unit-conversions]`);
        if (!host) return;
        const unavailable = new Set(unavailableUnitIds.map(String));
        const eligibleUnits = units.filter(unit => !unavailable.has(String(unit.id)) || String(unit.id) === String(baseUnitId));
        const state = { host, units: eligibleUnits, originalBaseUnitId: String(baseUnitId || ""), originalConversions: conversions.map(item => ({ unitId: item.unitId ?? item.idUnit, conversionFactor: item.conversionFactor })) };
        form.__productUnitConversionState = state;
        host.replaceChildren();
        for (const conversion of state.originalConversions) appendProductUnitConversionRow(form, conversion);
        const baseSelect = form.elements.unitId;
        baseSelect.onchange = () => {
            const changed = mode === "edit" && baseSelect.value !== state.originalBaseUnitId;
            const warning = form.querySelector("[data-product-unit-reset-warning]");
            if (changed) {
                host.replaceChildren();
                if (warning) warning.hidden = false;
            } else if (mode === "edit" && warning) {
                warning.hidden = true;
                host.replaceChildren();
                for (const conversion of state.originalConversions) appendProductUnitConversionRow(form, conversion);
            }
            updateProductUnitConversionOptions(form);
        };
        const warning = form.querySelector("[data-product-unit-reset-warning]");
        if (warning) warning.hidden = true;
        updateProductUnitConversionOptions(form);
    }

    function readProductUnitConversions(form) {
        return [...form.querySelectorAll("[data-unit-conversion-row]")].map(row => ({
            unitId: Number(row.querySelector("[data-unit-conversion-choice]").value),
            conversionFactor: Number(row.querySelector('[name="conversionFactor"]').value)
        }));
    }

    function updateProductFinalPricePreview(form, savedFinalPrice) {
        const amountInput = form.elements.priceAmount;
        const discountInput = form.elements.discountPercent;
        const preview = form.elements.finalPricePreview;
        if (!amountInput || !discountInput || !preview) return;
        const label = form.querySelector("[data-product-final-price-label]");
        const check = form.querySelector("#product-edit-price-check");
        if (label) label.textContent = savedFinalPrice === undefined ? "مبلغ نهایی محاسبه‌شده (تومان)" : "آخرین مبلغ نهایی ثبت‌شده (تومان)";
        if (savedFinalPrice !== undefined && check) check.hidden = true;
        const amount = ui.priceValue(amountInput);
        const discountPercent = Number(discountInput.value);
        if (!Number.isSafeInteger(amount) || amount < 0 || !discountInput.value.trim() || !Number.isFinite(discountPercent)
            || discountPercent < 0 || discountPercent >= 100 || !discountInput.validity.valid) {
            preview.value = "";
            return;
        }
        const discountBasisPoints = Math.round(discountPercent * 100);
        const discountedAmount = BigInt(amount) * BigInt(10000 - discountBasisPoints);
        let finalAmount = discountedAmount / 10000n;
        if ((discountedAmount % 10000n) * 2n >= 10000n) finalAmount++;
        if (savedFinalPrice !== undefined && check) {
            const saved = Number(savedFinalPrice);
            const validSaved = savedFinalPrice !== null && savedFinalPrice !== "" && Number.isSafeInteger(saved) && saved >= 0;
            const matches = validSaved && BigInt(saved) === finalAmount;
            check.hidden = false;
            check.className = `admin-modal-field-wide mb-0 ${matches ? "text-success" : "text-danger"}`;
            check.textContent = matches ? "مبلغ ثبت‌شده با قیمت و تخفیف مطابقت دارد." : `مبلغ ثبت‌شده با محاسبه مطابقت ندارد؛ مبلغ محاسبه‌شده ${ui.formatNumber(finalAmount)} تومان است.`;
            preview.value = validSaved ? ui.formatNumber(saved) : "";
            return;
        }
        preview.value = ui.formatNumber(finalAmount);
    }

    document.addEventListener("input", event => {
        const form = event.target.closest("[data-product-create-form], [data-product-editor]");
        if (form && (event.target.name === "priceAmount" || event.target.name === "discountPercent")) updateProductFinalPricePreview(form);
    });

    async function loadProductAccessories() {
        const manager = document.querySelector("[data-product-accessories-manager]");
        if (!manager || !accessoryProductId) return;
        const productId = accessoryProductId, serial = ++accessoryRequest;
        const rows = manager.querySelector("[data-product-accessories-rows]");
        const status = manager.querySelector("[data-product-accessories-status]");
        rows.replaceChildren(); status.textContent = "در حال دریافت متعلقات…";
        try {
            const items = await ui.getJson(`/api/admin/store/catalog/products/manage/${productId}/accessories`);
            if (serial !== accessoryRequest || productId !== accessoryProductId) return;
            productAccessories = items;
            for (const [index, item] of items.entries()) {
                const row = document.createElement("article"); row.className = "admin-accessory-item";
                const content = document.createElement("div"); content.className = "admin-accessory-item-content";
                const name = document.createElement("strong"); name.className = "admin-accessory-item-name"; name.textContent = item.name;
                const details = document.createElement("div"); details.className = "admin-accessory-item-details";
                const badge = (label, className) => { const span = document.createElement("span"); span.className = `admin-accessory-badge ${className}`; span.textContent = label; return span; };
                details.append(badge(`${ui.formatNumber(item.priceAmount)} تومان`, "is-price"), badge(item.isRequired ? "اجباری" : "اختیاری", item.isRequired ? "is-required" : "is-optional"), badge(item.isActive ? "فعال" : "غیرفعال", item.isActive ? "is-active" : "is-inactive"));
                if (item.displayDiscountPercent != null) details.append(badge(`تخفیف نمایشی ${ui.formatNumber(item.displayDiscountPercent)}٪`, "is-discount"));
                content.append(name, details);
                const edit = document.createElement("button"); edit.type = "button"; edit.className = "btn btn-sm btn-default admin-accessory-edit";
                edit.dataset.productAccessoryEdit = String(index); edit.textContent = "ویرایش"; edit.setAttribute("aria-label", `ویرایش ${item.name}`);
                row.append(content, edit); rows.append(row);
            }
            status.textContent = items.length ? `${ui.formatNumber(items.length)} متعلقه` : "برای این کالا متعلقه‌ای ثبت نشده است.";
        } catch (error) { if (serial === accessoryRequest) status.textContent = error.message || "دریافت متعلقات ناموفق بود."; }
    }

    function editProductAccessory(item) {
        const form = document.querySelector("[data-product-accessory-form]"); if (!form) return;
        form.reset(); form.elements.id.value = item?.id || "";
        form.elements.name.value = item?.name || ""; form.elements.description.value = item?.description || "";
        ui.setPriceValue(form.elements.priceAmount, item?.priceAmount ?? ""); form.elements.displayDiscountPercent.value = item?.displayDiscountPercent ?? ""; form.elements.sortOrder.value = item?.sortOrder ?? 0;
        form.elements.isRequired.checked = item?.isRequired || false;
        form.elements.isActive.checked = item?.isActive ?? true;
        form.querySelector("[data-product-accessory-form-title]").textContent = item ? "ویرایش متعلقه" : "افزودن متعلقه";
    }

    document.addEventListener("submit", event => {
        const form = event.target.closest("[data-product-accessory-form]"); if (!form) return;
        event.preventDefault();
        if (!form.reportValidity() || !accessoryProductId || form.dataset.saving === "true") return;
        const priceAmount = ui.priceValue(form.elements.priceAmount), sortOrder = Number(form.elements.sortOrder.value);
        if (!Number.isSafeInteger(priceAmount) || priceAmount < 0 || !Number.isInteger(sortOrder) || sortOrder < 0 || sortOrder > 2147483647) { ui.notify("قیمت یا ترتیب معتبر نیست.", "danger"); return; }
        const productId = accessoryProductId, id = form.elements.id.value, save = form.querySelector('[type="submit"]');
        const displayDiscountPercent = form.elements.displayDiscountPercent.value === "" ? null : Number(form.elements.displayDiscountPercent.value);
        const body = { name: form.elements.name.value.trim(), description: form.elements.description.value.trim(), priceAmount, displayDiscountPercent, sortOrder, isRequired: form.elements.isRequired.checked, isActive: form.elements.isActive.checked };
        const token = form.querySelector('[name="__RequestVerificationToken"]').value;
        form.dataset.saving = "true"; save.disabled = true;
        void ui.getJson(`/api/admin/store/catalog/products/manage/${productId}/accessories${id ? `/${encodeURIComponent(id)}` : ""}`, { method: id ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
            .then(result => { ui.notify(result.message, "success"); if (productId === accessoryProductId) { editProductAccessory(); void loadProductAccessories(); } })
            .catch(error => ui.notify(error.message || "ذخیرهٔ متعلقه ناموفق بود.", "danger"))
            .finally(() => { form.dataset.saving = "false"; save.disabled = false; });
    });

    function beginRequest(page) {
        requests.get(page)?.abort();
        const controller = new AbortController();
        requests.set(page, controller);
        page.setAttribute("aria-busy", "true");
        return controller;
    }

    function finishRequest(page, controller) {
        if (requests.get(page) === controller) {
            requests.delete(page);
            page.removeAttribute("aria-busy");
        }
    }

    function status(page, message, isError = false) {
        const target = page.querySelector("[data-admin-status]");
        if (!target) return;
        target.textContent = message;
        target.classList.toggle("text-danger", isError); target.classList.toggle("text-muted", !isError); target.classList.add("small");
        target.classList.toggle("d-none", !message);
    }

    function updateCount(page, total, visible, exact = true) {
        const count = page.querySelector("[data-admin-count]");
        if (count) count.textContent = exact
            ? `نمایش ${ui.formatNumber(visible)} از ${ui.formatNumber(total)} مورد`
            : `${ui.formatNumber(visible)} ردیف در این صفحه`;
    }

    function updatePagination(page, current, hasNext, totalPages, onPage) {
        const container = page.querySelector("[data-admin-pagination]");
        if (!container) return;
        const pages = Math.max(current, Number(totalPages) || 0, hasNext ? current + 1 : 1);
        ui.renderNumberedPagination(container, current, pages, onPage, "صفحه‌بندی فهرست");
        page.dataset.adminPageNumber = String(current);
    }

    async function loadProductBenefits() {
        const manager = document.querySelector("[data-product-benefits-manager]");
        const rows = manager?.querySelector("[data-product-benefits-rows]");
        const status = manager?.querySelector("[data-product-benefits-status]");
        if (!manager || !rows || !status || activeBenefitProductId < 1) return;
        status.textContent = "در حال دریافت مزیت‌ها…";
        rows.replaceChildren();
        try {
            activeProductBenefits = await ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(activeBenefitProductId)}/benefits`);
            for (const [index, item] of activeProductBenefits.entries()) {
                const row = document.createElement("div");
                row.className = "list-group-item d-flex flex-wrap justify-content-between align-items-center gap-3";
                const copy = document.createElement("div");
                copy.className = "flex-grow-1";
                const title = document.createElement("strong");
                title.textContent = item.title;
                const detail = document.createElement("p");
                detail.className = "small text-muted mb-1";
                detail.textContent = item.detail || "بدون توضیح";
                const meta = document.createElement("span");
                meta.className = "small text-muted";
                meta.textContent = `${item.icon || "بدون آیکن"} · ترتیب ${ui.formatNumber(item.sortOrder)} · ${item.isActive ? "فعال" : "غیرفعال"}`;
                copy.append(title, detail, meta);
                const actions = document.createElement("div");
                actions.className = "d-flex gap-1";
                const edit = document.createElement("button");
                edit.type = "button"; edit.className = "btn btn-xs btn-default"; edit.dataset.productBenefitEdit = String(index);
                setIconAction(edit, "ویرایش مزیت", "fa-pen-to-square");
                const toggle = document.createElement("button");
                toggle.type = "button"; toggle.className = "btn btn-xs btn-default"; toggle.dataset.productBenefitToggle = String(index);
                toggle.dataset.adminConfirm = `مزیت «${item.title}» ${item.isActive ? "غیرفعال" : "فعال"} شود؟`;
                setIconAction(toggle, item.isActive ? "غیرفعال‌کردن مزیت" : "فعال‌کردن مزیت", item.isActive ? "fa-eye-slash" : "fa-eye");
                const remove = document.createElement("button");
                remove.type = "button"; remove.className = "btn btn-xs btn-danger"; remove.dataset.productBenefitDelete = String(index);
                remove.dataset.adminConfirm = `مزیت «${item.title}» حذف شود؟`;
                setIconAction(remove, "حذف مزیت", "fa-trash");
                actions.append(edit, toggle, remove);
                row.append(copy, actions);
                rows.append(row);
            }
            status.textContent = activeProductBenefits.length ? `${ui.formatNumber(activeProductBenefits.length)} مزیت ثبت شده است.` : "برای این کالا مزیتی ثبت نشده است.";
        } catch (error) {
            status.textContent = error.message || "دریافت مزیت‌های کالا ناموفق بود.";
        }
    }

    let productFileRequest = 0;
    async function loadProductFiles(productId) {
        const form = document.querySelector("[data-product-file-form]");
        const list = form?.querySelector("[data-product-file-list]");
        const status = form?.querySelector("[data-product-file-status]");
        if (!form || !list || !status || !productId) return;
        const serial = ++productFileRequest;
        list.replaceChildren();
        status.textContent = "در حال خواندن فایل‌های ثبت‌شده…";
        try {
            const product = await ui.getJson(`/api/admin/store/catalog/products/${encodeURIComponent(productId)}/details`);
            if (serial !== productFileRequest || form.elements.productId.value !== String(productId)) return;
            const videos = product.media?.videoList ? JSON.parse(product.media.videoList) : [];
            if (!Array.isArray(videos)) throw new Error("فهرست ویدئوهای کالا معتبر نیست.");
            const files = [
                ...(product.documents || []).map(item => ({ title: item.title || "فایل PDF", path: item.path, type: "PDF" })),
                ...videos.filter(path => typeof path === "string").map(path => ({ title: path.split("/").pop() || "ویدئو", path, type: "MP4" }))
            ];
            const cdnBase = document.querySelector('meta[name="media-cdn-base-url"]')?.content || "";
            for (const file of files) {
                const card = document.createElement("article");
                card.className = "admin-product-image-card";
                const type = document.createElement("span");
                type.className = "badge text-bg-primary justify-self-start";
                type.textContent = file.type;
                const title = document.createElement("strong");
                title.className = "text-break";
                title.textContent = file.title;
                card.append(type, title);
                if (file.path) {
                    const raw = file.path.trim();
                    const relative = raw.replace(/^[~/]+/, "");
                    const url = /^content\//i.test(relative) && cdnBase ? `${cdnBase.replace(/\/$/, "")}/${relative}` : raw;
                    if (/^https?:\/\//i.test(url)) {
                        const link = document.createElement("a");
                        link.className = "btn btn-default btn-sm";
                        link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
                        link.textContent = "مشاهده فایل";
                        card.append(link);
                    }
                }
                list.append(card);
            }
            status.textContent = files.length ? `${ui.formatNumber(files.length)} فایل ثبت شده است.` : "هنوز فایلی برای این کالا ثبت نشده است.";
        } catch (error) {
            if (serial === productFileRequest && form.elements.productId.value === String(productId)) status.textContent = error.message || "دریافت فایل‌های ثبت‌شده ناموفق بود.";
        }
    }

    async function loadProductImages(productId) {
        const form = document.querySelector("[data-product-image-form]");
        const gallery = form?.querySelector("[data-product-image-gallery]");
        const status = form?.querySelector("[data-product-image-status]");
        if (!form || !gallery || !status || !productId) return;

        gallery.replaceChildren();
        status.textContent = "در حال خواندن تصاویر ثبت‌شده…";
        try {
            const result = await ui.getJson(`/api/admin/store/product-images/${encodeURIComponent(productId)}`);
            const images = result.images || [];
            let savingOrder = false;
            let draggedCard = null;
            const renumber = () => [...gallery.children].forEach((card, index) => {
                card.querySelector("[data-image-order-label]").textContent = `ترتیب: ${ui.formatNumber(index + 1)}`;
                card.querySelector("[data-image-move=previous]").disabled = index === 0 || savingOrder;
                card.querySelector("[data-image-move=next]").disabled = index === gallery.children.length - 1 || savingOrder;
                card.draggable = !savingOrder;
            });
            const saveOrder = async () => {
                savingOrder = true; renumber();
                status.textContent = "در حال ذخیرهٔ ترتیب تصاویر…";
                try {
                    const token = form.querySelector('[name="__RequestVerificationToken"]')?.value || "";
                    await ui.getJson(`/api/admin/store/product-images/${encodeURIComponent(productId)}/order`, {
                        method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token },
                        body: JSON.stringify({ ids: [...gallery.children].map(card => Number(card.dataset.imageId)) })
                    });
                    status.textContent = "ترتیب تصاویر ذخیره شد.";
                } catch (error) {
                    ui.notify(error.message || "ذخیرهٔ ترتیب تصاویر ناموفق بود.", "danger");
                    await loadProductImages(productId);
                } finally { savingOrder = false; renumber(); }
            };
            for (const image of images) {
                const card = document.createElement("article");
                card.className = "admin-product-image-card";
                card.dataset.imageId = image.id;
                card.draggable = true;
                card.addEventListener("dragstart", event => { draggedCard = card; event.dataTransfer.effectAllowed = "move"; });
                card.addEventListener("dragend", () => { draggedCard = null; });
                card.addEventListener("dragover", event => { if (draggedCard && draggedCard !== card && !savingOrder) event.preventDefault(); });
                card.addEventListener("drop", event => {
                    event.preventDefault();
                    if (!draggedCard || draggedCard === card || savingOrder) return;
                    const cards = [...gallery.children];
                    gallery.insertBefore(draggedCard, cards.indexOf(draggedCard) < cards.indexOf(card) ? card.nextSibling : card);
                    draggedCard = null; void saveOrder();
                });
                const preview = document.createElement("img");
                preview.src = image.thumbnailUrl || image.url || "";
                preview.alt = `تصویر کالا${image.isDefault ? "، پیش‌فرض" : ""}`;
                preview.loading = "lazy";
                preview.addEventListener("error", () => preview.remove(), { once: true });

                const heading = document.createElement("div");
                heading.className = "d-flex align-items-center justify-content-between gap-2";
                const orderLabel = document.createElement("strong");
                orderLabel.className = "small";
                orderLabel.dataset.imageOrderLabel = "";
                heading.append(orderLabel);
                if (image.isDefault) {
                    const badge = document.createElement("span");
                    badge.className = "badge text-bg-primary flex-shrink-0";
                    badge.textContent = "پیش‌فرض";
                    heading.append(badge);
                }

                const actions = document.createElement("div");
                actions.className = "d-flex flex-wrap gap-2";
                for (const [direction, label] of [["previous", "انتقال به قبل"], ["next", "انتقال به بعد"]]) {
                    const move = document.createElement("button");
                    move.type = "button"; move.className = "btn btn-default btn-sm";
                    move.dataset.imageMove = direction; move.textContent = label;
                    move.addEventListener("click", () => {
                        if (savingOrder) return;
                        const sibling = direction === "previous" ? card.previousElementSibling : card.nextElementSibling;
                        if (!sibling) return;
                        gallery.insertBefore(card, direction === "previous" ? sibling : sibling.nextSibling);
                        void saveOrder();
                    });
                    actions.append(move);
                }
                if (!image.isDefault) {
                    const makeDefault = document.createElement("button");
                    makeDefault.type = "button";
                    makeDefault.className = "btn btn-default btn-sm";
                    makeDefault.dataset.productImageDefault = image.path;
                    makeDefault.dataset.adminConfirm = "این تصویر به عنوان پیش‌فرض کالا انتخاب شود؟";
                    makeDefault.textContent = "انتخاب به‌عنوان پیش‌فرض";
                    actions.append(makeDefault);
                }
                const remove = document.createElement("button");
                remove.type = "button";
                remove.className = "btn btn-danger btn-sm";
                remove.dataset.productImageDelete = image.path;
                remove.dataset.adminConfirm = "این تصویر از گالری کالا حذف شود؟";
                remove.textContent = "حذف تصویر";
                remove.disabled = image.isDefault;
                if (image.isDefault) remove.title = "برای حذف، ابتدا تصویر دیگری را پیش‌فرض کنید.";
                actions.append(remove);
                card.append(preview, heading, actions);
                gallery.append(card);
            }
            renumber();
            status.textContent = images.length
                ? `${ui.formatNumber(images.length)} تصویر ثبت شده است. ترتیب را با کشیدن یا دکمه‌های جابه‌جایی تغییر دهید.`
                : "هنوز تصویری برای این کالا ثبت نشده است.";
        } catch (error) {
            status.textContent = error.message || "دریافت تصاویر ثبت‌شده ناموفق بود.";
        }
    }

    function showProductBenefitEditor(item = null) {
        const manager = document.querySelector("[data-product-benefits-manager]");
        const list = manager?.querySelector("[data-product-benefits-list-view]");
        const form = manager?.querySelector("[data-product-benefit-editor]");
        if (!manager || !list || !form) return;
        form.reset();
        form.elements.id.value = item?.id || "";
        form.elements.title.value = item?.title || "";
        form.elements.detail.value = item?.detail || "";
        form.elements.icon.value = item?.icon || "";
        form.elements.sortOrder.value = item?.sortOrder ?? activeProductBenefits.length;
        form.elements.isActive.checked = item?.isActive ?? true;
        form.querySelector("[data-product-benefit-editor-title]").textContent = item ? "ویرایش مزیت" : "افزودن مزیت";
        form.dataset.adminConfirm = item ? "تغییرات مزیت کالا ذخیره شود؟" : "مزیت جدید کالا ثبت شود؟";
        list.classList.add("d-none");
        form.classList.remove("d-none");
    }

    function setIconAction(button, label, icon) {
        button.title = label;
        button.setAttribute("aria-label", label);
        ui.withIcon(button, icon);
        button.querySelector("i")?.classList.remove("me-1");
        const accessibleLabel = document.createElement("span");
        accessibleLabel.className = "visually-hidden";
        accessibleLabel.textContent = label;
        button.append(accessibleLabel);
    }

    function renderRows(page, rows, columns) {
        const body = page.querySelector("[data-admin-results]");
        const empty = page.querySelector("[data-admin-empty]");
        if (!body) return;
        closeProductActionMenu();
        ui.destroyDataTable(page.querySelector("[data-admin-datatable]"));
        page.__adminRows = rows;
        body.replaceChildren();
        rows.forEach((item, index) => {
            const row = document.createElement("tr");
            if (page.dataset.adminSection === "products" || ["orders", "stock", "customers"].includes(page.dataset.adminPage)) {
                const rowNumber = document.createElement("td");
                rowNumber.textContent = ui.formatNumber((Number(page.dataset.adminPageNumber || "1") - 1) * pageSize + index + 1);
                row.append(rowNumber);
            }
            for (const [columnIndex, value] of columns(item).entries()) {
                const cell = document.createElement("td");
                if (page.dataset.adminPage === "stock" && [3, 4, 8].includes(columnIndex)) cell.classList.add("text-center");
                if (page.dataset.adminSection === "brands" && [4, 5, 6].includes(columnIndex)) cell.classList.add("text-center");
                if (page.dataset.adminSection === "payment-institutions" && columnIndex === 2 && item.logoUrl) {
                    const image = document.createElement("img"); image.className = "admin-brand-logo"; image.src = item.logoUrl; image.alt = ""; image.width = 44; image.height = 44; image.loading = "lazy"; image.addEventListener("error", () => image.remove(), { once: true }); cell.append(image);
                } else if (page.dataset.adminSection === "brands" && columnIndex === 1) {
                    const brand = document.createElement("span");
                    brand.className = "admin-brand-name-with-logo";
                    if (item.logoUrl) {
                        const image = document.createElement("img");
                        image.className = "admin-brand-logo";
                        image.src = item.logoUrl;
                        image.alt = "";
                        image.loading = "lazy";
                        image.addEventListener("error", () => image.remove(), { once: true });
                        brand.append(image);
                    } else {
                        const placeholder = document.createElement("span");
                        placeholder.className = "admin-brand-logo-placeholder";
                        placeholder.setAttribute("aria-hidden", "true");
                        placeholder.innerHTML = '<i class="fa fa-image"></i>';
                        brand.append(placeholder);
                    }
                    const name = document.createElement("span");
                    name.textContent = value == null || value === "" ? "—" : String(value);
                    brand.append(name);
                    cell.append(brand);
                } else if (page.dataset.adminSection === "brands" && [5, 6].includes(columnIndex)) {
                    const wrapper = document.createElement("div");
                    wrapper.className = "form-check form-switch mb-0 admin-brand-status-switch";
                    const toggle = document.createElement("input");
                    toggle.type = "checkbox";
                    toggle.className = "form-check-input";
                    toggle.role = "switch";
                    const field = columnIndex === 5 ? "isActive" : "showInStore";
                    toggle.checked = Boolean(item[field]);
                    toggle.disabled = page.dataset.canUploadImage !== "true";
                    toggle.dataset.brandToggle = String(index);
                    toggle.dataset.brandToggleField = field;
                    toggle.setAttribute("aria-label", `${columnIndex === 5 ? "فعال برای ثبت کالا" : "نمایش در فروشگاه"}: ${item.name}`);
                    wrapper.append(toggle);
                    cell.append(wrapper);
                } else if (page.dataset.adminSection === "products" && columnIndex === 1) {
                    cell.textContent = value == null || value === "" ? "—" : String(value);
                    cell.title = value == null ? "" : String(value);
                } else {
                    cell.textContent = value == null || value === "" ? "—" : String(value);
                }
                row.append(cell);
            }
            if (page.dataset.adminPage === "stock") { body.append(row); return; }
            const actions = document.createElement("td");
            actions.className = "admin-row-actions";
            const productDetails = page.dataset.adminSection === "products";
            let productMenu = null;
            if (productDetails) {
                const dropdown = document.createElement("div"); dropdown.className = "dropdown";
                const toggle = document.createElement("button");
                toggle.type = "button"; toggle.className = "btn btn-xs btn-default dropdown-toggle";
                toggle.setAttribute("aria-haspopup", "menu"); toggle.setAttribute("aria-expanded", "false");
                toggle.setAttribute("aria-label", "سایر عملیات"); toggle.title = "سایر عملیات";
                toggle.innerHTML = '<i class="fa fa-ellipsis-vertical" aria-hidden="true"></i><span>سایر عملیات</span>';
                productMenu = document.createElement("div"); productMenu.className = "dropdown-menu dropdown-menu-end admin-product-actions-menu";
                productMenu.setAttribute("role", "menu");
                productMenu.id = `product-actions-${item.id}`; toggle.setAttribute("aria-controls", productMenu.id);
                toggle.addEventListener("click", event => {
                    event.stopPropagation();
                    if (activeProductActionMenu?.toggle === toggle) closeProductActionMenu();
                    else openProductActionMenu(toggle, dropdown, productMenu);
                });
                productMenu.addEventListener("click", event => {
                    if (event.target.closest(".dropdown-item")) queueMicrotask(() => closeProductActionMenu());
                });
                dropdown.append(toggle, productMenu); actions.append(dropdown);
            }
            const showProductMenuLabel = button => {
                button.setAttribute("role", "menuitem");
                const label = button.querySelector(".visually-hidden");
                if (label) label.classList.remove("visually-hidden");
                button.classList.add("d-flex", "align-items-center", "gap-2");
            };
            const addProductMenuDivider = () => {
                const divider = document.createElement("hr"); divider.className = "dropdown-divider";
                productMenu.append(divider);
            };
            if (page.dataset.adminSection !== "payment-institutions") {
                const details = document.createElement(productDetails ? "a" : "button");
                if (productDetails) {
                    details.href = `/Store/Catalog/ProductDetails/${encodeURIComponent(item.id)}`;
                    details.target = "_blank";
                    details.rel = "noopener noreferrer";
                } else {
                    details.type = "button";
                    details.dataset.adminRecord = String(index);
                }
                details.className = "btn btn-xs btn-default";
                details.innerHTML = '<i class="fa fa-eye" aria-hidden="true"></i><span class="visually-hidden">نمایش جزئیات</span>';
                details.setAttribute("aria-label", "نمایش جزئیات رکورد");
                if (productDetails) { details.className = "dropdown-item d-flex align-items-center gap-2"; showProductMenuLabel(details); productMenu.append(details); }
                else actions.append(details);
            }
            if (page.dataset.adminPage === "product-drafts") {
                const publish = document.createElement("button");
                publish.type = "button"; publish.className = "btn btn-xs btn-primary";
                publish.dataset.productPublish = String(index); publish.dataset.adminConfirm = `کالای ${item.name} منتشر شود؟`; setIconAction(publish, "انتشار کالا", "fa-paper-plane");
                publish.disabled = !item.hasImage; actions.append(publish);
            }
            if (page.dataset.adminPage === "customers") {
                const edit = document.createElement("button");
                edit.type = "button"; edit.className = "btn btn-xs btn-default ms-1";
                edit.dataset.customerEdit = String(index); edit.textContent = "ویرایش";
                actions.append(edit);
                const remove = document.createElement("button");
                remove.type = "button"; remove.className = "btn btn-xs btn-danger ms-1";
                remove.dataset.customerDelete = String(index); remove.dataset.adminConfirm = `پروفایل ${item.email} حذف شود؟`; remove.textContent = "حذف";
                actions.append(remove);
            }
            if (page.dataset.adminPage === "orders") {
                if (item.status === "pending-payment") {
                    const button = document.createElement("button");
                    button.type = "button"; button.className = "btn btn-xs btn-primary ms-1";
                    button.dataset.manualPayment = String(index); button.textContent = "تأیید پرداخت"; actions.append(button);
                }
                if (item.status === "payment-confirmed") {
                    const button = document.createElement("button");
                    button.type = "button"; button.className = "btn btn-xs btn-danger ms-1";
                    button.dataset.rejectPayment = String(index); button.dataset.adminConfirm = `پرداخت سفارش ${item.orderNumber} رد و اطلاعات پیگیری و زمان واریز آن پاک شود؟ سفارش به انتظار پرداخت برمی‌گردد.`; button.textContent = "رد پرداخت"; actions.append(button);
                }
                if (["warehouse-confirmed", "in-transit", "shipped-to-post", "delivered"].includes(item.status)) {
                }
                const next = item.status === "warehouse-confirmed" ? [["in-transit", "ثبت ارسال"], ["shipped-to-post", "تحویل به پست"]]
                    : ["in-transit", "shipped-to-post"].includes(item.status) ? [["delivered", "ثبت تحویل"]] : [];
                for (const [value, label] of next) {
                    const button = document.createElement("button");
                    button.type = "button"; button.className = "btn btn-xs btn-default ms-1";
                    button.dataset.orderStatus = value; button.dataset.adminConfirm = `وضعیت سفارش ${item.orderNumber} ثبت شود؟`; button.dataset.orderIndex = String(index); button.textContent = label;
                    actions.append(button);
                }
            }
            if (page.dataset.adminSection === "categories" && page.dataset.canEditCategory === "true") {
                const edit = document.createElement("button");
                edit.type = "button"; edit.className = "btn btn-xs btn-default ms-1";
                edit.dataset.categoryContent = String(index); edit.textContent = "محتوای دسته";
                actions.append(edit);
            }
            if (page.dataset.adminSection === "categories" && page.dataset.canUploadImage === "true") {
                const edit = document.createElement("button"); edit.type = "button"; edit.className = "btn btn-xs btn-default ms-1";
                edit.dataset.categoryEdit = String(index); edit.textContent = "ویرایش دسته"; actions.append(edit);
            }
            if (page.dataset.adminSection === "products" && page.dataset.canUploadImage === "true") {
                const edit = document.createElement("button");
                edit.type = "button"; edit.className = "dropdown-item";
                edit.dataset.productEdit = String(index); setIconAction(edit, "ویرایش کالا", "fa-pen-to-square");
                showProductMenuLabel(edit);
                productMenu.append(edit);
                addProductMenuDivider();
                const features = document.createElement("button");
                features.type = "button"; features.className = "dropdown-item";
                features.dataset.productFeatures = String(index); setIconAction(features, "ویژگی‌های نمایشی کالا", "fa-list-check");
                showProductMenuLabel(features);
                productMenu.append(features);
                const benefits = document.createElement("button");
                benefits.type = "button"; benefits.className = "dropdown-item";
                benefits.dataset.productBenefits = String(index); setIconAction(benefits, "مدیریت مزیت‌های کالا", "fa-gift");
                showProductMenuLabel(benefits);
                productMenu.append(benefits);
                const accessories = document.createElement("button");
                accessories.type = "button"; accessories.className = "dropdown-item";
                accessories.dataset.productAccessories = String(index); setIconAction(accessories, "مدیریت متعلقات کالا", "fa-puzzle-piece");
                showProductMenuLabel(accessories);
                productMenu.append(accessories);
                addProductMenuDivider();
                const unpublish = document.createElement("button");
                unpublish.type = "button"; unpublish.className = "dropdown-item";
                unpublish.dataset.productUnpublish = String(index); unpublish.dataset.adminConfirm = `کالای ${item.name} از انتشار خارج شود؟`; setIconAction(unpublish, "خروج از انتشار", "fa-eye-slash");
                showProductMenuLabel(unpublish);
                productMenu.append(unpublish);
                addProductMenuDivider();
                const upload = document.createElement("button");
                upload.type = "button"; upload.className = "dropdown-item";
                upload.dataset.productImage = String(index); setIconAction(upload, "مدیریت تصویر محصول", "fa-image");
                showProductMenuLabel(upload);
                productMenu.append(upload);
                const file = document.createElement("button");
                file.type = "button"; file.className = "dropdown-item";
                file.dataset.productFile = String(index); setIconAction(file, "مدیریت فایل‌های محصول", "fa-paperclip");
                showProductMenuLabel(file);
                productMenu.append(file);
            }
            if (page.dataset.adminSection === "brands" && page.dataset.canUploadImage === "true") {
                const edit = document.createElement("button");
                edit.type = "button"; edit.className = "btn btn-xs btn-default ms-1";
                edit.dataset.brandEdit = String(index); edit.textContent = "ویرایش برند";
                actions.append(edit);
            }
            if (page.dataset.adminSection === "payment-institutions" && page.dataset.canUploadImage === "true") {
                const edit = document.createElement("button"); edit.type = "button"; edit.className = "btn btn-xs btn-default ms-1"; edit.dataset.paymentInstitutionEdit = String(index); edit.textContent = "ویرایش"; actions.append(edit);
            }
            if (page.dataset.adminSection === "attributes" && page.dataset.canUploadImage === "true") {
                const edit = document.createElement("button");
                edit.type = "button"; edit.className = "btn btn-xs btn-default ms-1";
                edit.dataset.attributeEdit = String(index); edit.textContent = "ویرایش ویژگی";
                actions.append(edit);
            }
            if (["categories", "attributes"].includes(page.dataset.adminSection) && page.dataset.canUploadImage === "true") {
                const statusButton = document.createElement("button");
                statusButton.type = "button"; statusButton.className = "btn btn-xs btn-default ms-1";
                statusButton.dataset.catalogStatus = String(index); statusButton.dataset.adminConfirm = item.isActive ? `«${item.name || item.label}» از کاتالوگ خارج شود؟` : `«${item.name || item.label}» در کاتالوگ فعال شود؟`;
                statusButton.textContent = item.isActive ? "خروج از انتشار" : "انتشار";
                actions.append(statusButton);
            }
            row.prepend(actions);
            body.append(row);
        });
        empty?.classList.toggle("d-none", rows.length > 0);
        ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
    }

    function queryValue(form, name) {
        const value = new FormData(form).get(name);
        return typeof value === "string" ? value.trim() : value;
    }

    async function loadSliders(root) {
        const status = root.querySelector("[data-media-library-status]");
        try {
            const slides = await ui.getJson("/api/admin/store/media/sliders");
            const mobile = root.querySelector('[data-slider-items="mobile"]'), desktop = root.querySelector('[data-slider-items="desktop"]');
            mobile.replaceChildren(); desktop.replaceChildren();
            const makeRow = (slide, device) => {
                const row = document.createElement("tr");
                const imageCell = document.createElement("td"), image = document.createElement("img"); image.width = 120; image.height = 60; image.style.objectFit = "contain"; image.src = slide.imageUrl || ""; image.alt = slide.title || "پیش‌نمایش بنر"; image.loading = "lazy"; imageCell.append(image);
                const title = document.createElement("td"); title.textContent = slide.title || "—";
                const url = document.createElement("td"); url.dir = "ltr"; url.textContent = slide.url || "—";
                const state = document.createElement("td"), toggle = document.createElement("button"); toggle.type = "button"; toggle.className = `btn btn-sm ${slide.isActive ? "btn-success" : "btn-default"}`; toggle.dataset.sliderStatus = String(slide.id); toggle.dataset.adminConfirm = `بنر «${slide.title}» ${slide.isActive ? "غیرفعال" : "فعال"} شود؟`; toggle.textContent = slide.isActive ? "فعال" : "غیرفعال"; state.append(toggle);
                const actions = document.createElement("td"), edit = document.createElement("button"); edit.type = "button"; edit.className = "btn btn-default btn-sm"; edit.dataset.sliderEdit = String(slide.id); edit.dataset.sliderDevice = device; edit.textContent = "ویرایش";
                actions.append(edit); row.append(actions, imageCell, title, url, state); return row;
            };
            for (const slide of slides) {
                if (slide.showOnMobile) mobile.append(makeRow(slide, "mobile"));
                if (slide.showOnDesktop) desktop.append(makeRow(slide, "desktop"));
            }
            for (const key of ["mobile", "desktop"]) {
                const count = root.querySelector(`[data-slider-items="${key}"]`).querySelectorAll("tr").length;
                const countLabel = root.querySelector(`[data-slider-count="${key}"]`); countLabel.textContent = `${ui.formatNumber(count)} بنر`;
                root.querySelector(`[data-slider-empty="${key}"]`).hidden = count > 0;
                ui.refreshDataTable(root.querySelector(`[data-slider-table="${key}"]`));
            }
            status.textContent = `${ui.formatNumber(slides.length)} بنر، شامل فعال و غیرفعال`;
        } catch (error) { status.textContent = error.message || "دریافت اسلایدها ناموفق بود."; }
    }

    function openSliderEditor(root, device, slide = null) {
        const form = document.querySelector("[data-slider-form]");
        form.reset(); form.elements.id.value = slide?.id || ""; form.elements.device.value = device;
        form.elements.title.value = slide?.title || ""; form.elements.url.value = slide?.url || "";
        form.elements.showOnMobile.value = String(slide?.showOnMobile ?? device === "mobile");
        form.elements.showOnDesktop.value = String(slide?.showOnDesktop ?? device === "desktop");
        form.elements.isActive.value = String(slide?.isActive ?? true);
        form.querySelector("[data-slider-active]").checked = slide?.isActive ?? true;
        form.querySelector("[data-slider-active-field]").hidden = !slide;
        form.querySelector("[data-slider-file-field]").hidden = Boolean(slide);
        form.elements.file.required = !slide;
        form.querySelector("#slider-editor-title").textContent = slide ? "ویرایش بنر" : `ثبت بنر ${device === "mobile" ? "موبایل" : "دسکتاپ"}`;
        form.querySelector("[data-media-upload-result]").textContent = "";
        bootstrap.Modal.getOrCreateInstance(document.getElementById("slider-editor-modal")).show();
    }

    document.addEventListener("click", async event => {
        const add = event.target.closest("[data-slider-add]");
        if (add) { openSliderEditor(add.closest("[data-media-library]"), add.dataset.sliderAdd); return; }
        const edit = event.target.closest("[data-slider-edit]");
        const active = event.target.closest("[data-slider-status]");
        if (active) {
            const root = active.closest("[data-media-library]");
            try {
                const slides = await ui.getJson("/api/admin/store/media/sliders"), slide = slides.find(item => String(item.id) === active.dataset.sliderStatus);
                if (!slide) throw new Error("بنر پیدا نشد.");
                const body = new FormData(root.querySelector("[data-media-library-token]"));
                body.set("title", slide.title); body.set("url", slide.url); body.set("showOnMobile", String(slide.showOnMobile));
                body.set("showOnDesktop", String(slide.showOnDesktop)); body.set("isActive", String(!slide.isActive));
                await ui.getJson(`/api/admin/store/media/sliders/${encodeURIComponent(slide.id)}`, { method: "POST", body });
                await loadSliders(root);
            } catch (error) { ui.notify(error.message || "تغییر وضعیت ناموفق بود.", "danger"); await loadSliders(root); }
            return;
        }
        if (!edit) return;
        try {
            const slides = await ui.getJson("/api/admin/store/media/sliders");
            const slide = slides.find(item => String(item.id) === edit.dataset.sliderEdit);
            if (slide) openSliderEditor(edit.closest("[data-media-library]"), edit.dataset.sliderDevice, slide);
        } catch (error) { ui.notify(error.message || "دریافت اطلاعات بنر ناموفق بود.", "danger"); }
    });

    document.addEventListener("submit", async event => {
        const form = event.target.closest("[data-slider-form]");
        if (!form) return;
        event.preventDefault();
        if (!form.reportValidity() || form.dataset.saving === "true") return;
        const root = document.querySelector('[data-media-library-kind="slider"]'), token = root.querySelector('[data-media-library-token] [name="__RequestVerificationToken"]').value;
        const save = form.querySelector('[type="submit"]'), result = form.querySelector("[data-media-upload-result]"), id = form.elements.id.value;
        const device = form.elements.device.value;
        if (!id) {
            form.elements.showOnMobile.value = String(device === "mobile");
            form.elements.showOnDesktop.value = String(device === "desktop");
        }
        form.elements.isActive.value = String(form.querySelector("[data-slider-active]").checked);
        const body = new FormData(form); body.set("__RequestVerificationToken", token);
        save.disabled = true; form.dataset.saving = "true"; result.textContent = "در حال ذخیره…";
        try {
            const endpoint = id ? `/api/admin/store/media/sliders/${encodeURIComponent(id)}` : "/api/admin/store/media";
            const response = await ui.getJson(endpoint, { method: "POST", body });
            ui.notify(response.message || "بنر ذخیره شد.", "success");
            bootstrap.Modal.getInstance(document.getElementById("slider-editor-modal"))?.hide();
            await loadSliders(root);
        } catch (error) { result.textContent = error.message || "ذخیرهٔ بنر ناموفق بود."; ui.notify(result.textContent, "danger"); }
        finally { form.dataset.saving = "false"; save.disabled = false; }
    });

    document.addEventListener("submit", async event => {
        const form = event.target.closest("[data-slider-edit]");
        if (!form) return;
        event.preventDefault();
        const body = new FormData(form);
        body.set("showOnMobile", form.elements.showOnMobile.checked ? "true" : "false");
        body.set("showOnDesktop", form.elements.showOnDesktop.checked ? "true" : "false");
        body.set("__RequestVerificationToken", form.closest("[data-media-library]").querySelector('[data-media-library-token] [name="__RequestVerificationToken"]').value);
        const save = form.querySelector('[type="submit"]'); save.disabled = true;
        try { const result = await ui.getJson('/api/admin/store/media/sliders/' + encodeURIComponent(form.dataset.sliderEdit), { method: "POST", body }); ui.notify(result.message, "success"); await loadSliders(form.closest("[data-media-library]")); }
        catch (error) { ui.notify(error.message || "ذخیره اسلاید ناموفق بود.", "danger"); }
        finally { save.disabled = false; }
    });
    document.addEventListener("click", async event => {
        const button = event.target.closest("[data-slider-delete]");
        if (!button) return;
        const form = button.closest("[data-slider-edit]"), root = form.closest("[data-media-library]");
        const body = new FormData(root.querySelector("[data-media-library-token]"));
        try { const result = await ui.getJson('/api/admin/store/media/sliders/' + encodeURIComponent(form.dataset.sliderEdit) + '/delete', { method: "POST", body }); ui.notify(result.message, "success"); await loadSliders(root); }
        catch (error) { ui.notify(error.message || "حذف اسلاید ناموفق بود.", "danger"); }
    });

    async function loadMediaLibrary(root) {
        if (root.dataset.mediaLibraryKind === "slider") return loadSliders(root);
        const statusNode = root.querySelector("[data-media-library-status]");
        const container = root.querySelector("[data-media-library-items]");
        if (!container) return;
        if (root.dataset.loading === "true") { root.dataset.reload = "true"; return; }
        root.dataset.loading = "true";
        if (statusNode) statusNode.textContent = "در حال دریافت رسانه‌های موجود…";
        try {
            const allItems = await ui.getJson("/api/admin/store/media/library");
            const kindFilter = root.dataset.mediaLibraryKind;
            const items = kindFilter ? allItems.filter(item => item.kind === kindFilter) : allItems;
            container.replaceChildren();
            const labels = { slider: "اسلایدر", testimonial: "دیدگاه", trust: "اعتماد", identity: "هویت فروشگاه", payment: "پرداخت" };
            for (const item of items) {
                const card = document.createElement("article"); card.className = "admin-media-card";
                const label = labels[item.kind] || item.kind;
                const preview = document.createElement("img"); preview.className = "admin-media-preview"; preview.src = item.thumbnailUrl || item.url || ""; preview.alt = `پیش‌نمایش ${label}`; preview.loading = "lazy";
                if (item.kind === "identity" && item.url) preview.src = `${item.url}${item.url.includes("?") ? "&" : "?"}v=${encodeURIComponent(item.modifiedUtc)}`;
                const details = document.createElement("div"); details.className = "admin-media-details";
                const title = document.createElement("strong"); title.textContent = label;
                const path = document.createElement("code"); path.dir = "ltr"; path.className = "admin-media-path"; path.textContent = item.path;
                const meta = document.createElement("small"); meta.className = "text-muted"; meta.textContent = `${ui.formatNumber(Math.ceil(item.sizeBytes / 1024))} کیلوبایت · ${ui.formatDateTime(item.modifiedUtc)}`;
                details.append(title, path, meta);
                const actions = document.createElement("div"); actions.className = "admin-media-actions";
                const copy = document.createElement("button"); copy.type = "button"; copy.className = "btn btn-default btn-sm"; copy.dataset.mediaCopy = item.url || ""; copy.textContent = "کپی نشانی";
                const remove = document.createElement("button"); remove.type = "button"; remove.className = "btn btn-danger btn-sm"; remove.dataset.mediaDelete = item.path; remove.dataset.adminConfirm = "این رسانه و تصویر کوچک آن برای همیشه حذف شوند؟"; remove.dataset.mediaKind = item.kind; remove.textContent = "حذف"; remove.disabled = !item.canDelete;
                if (!item.canDelete) remove.title = "این فایل با بارگذاری پنل ساخته نشده و حذف آن از اینجا مجاز نیست.";
                if (item.kind === "identity") {
                    const edit = document.createElement("button"); edit.type = "button"; edit.className = "btn btn-primary btn-sm"; edit.textContent = "ویرایش";
                    const file = document.createElement("input"); file.type = "file"; file.hidden = true; file.accept = item.path.toLowerCase().endsWith(".svg") ? ".svg,image/svg+xml" : "image/jpeg,image/png,image/webp";
                    edit.addEventListener("click", () => file.click());
                    file.addEventListener("change", async () => {
                        if (!file.files.length) return;
                        const body = new FormData(root.querySelector("[data-media-library-token]")); body.set("path", item.path); body.set("file", file.files[0]); edit.disabled = true;
                        try { const result = await ui.getJson("/api/admin/store/media/identity/replace", { method: "POST", body }); ui.notify(result.message, "success"); await loadMediaLibrary(root); }
                        catch (error) { ui.notify(error.message || "ویرایش تصویر ناموفق بود.", "danger"); }
                        finally { edit.disabled = false; file.value = ""; }
                    });
                    actions.append(edit, file);
                } else actions.append(copy, remove);
                card.append(preview, details, actions); container.append(card);
            }
            if (statusNode) statusNode.textContent = items.length ? `${ui.formatNumber(items.length)} رسانهٔ عمومی` : "رسانه‌ای در این پوشه‌ها ثبت نشده است.";
        } catch (error) {
            if (statusNode) statusNode.textContent = error.message || "دریافت کتابخانهٔ رسانه ناموفق بود.";
        } finally {
            root.dataset.loading = "false";
            if (root.dataset.reload === "true") { delete root.dataset.reload; void loadMediaLibrary(root); }
        }
    }

    document.addEventListener("click", async event => {
        const refresh = event.target.closest("[data-media-library-refresh]");
        if (refresh) { const root = refresh.closest("[data-media-library]"); if (root) void loadMediaLibrary(root); return; }
        const copy = event.target.closest("[data-media-copy]");
        if (copy) {
            if (!copy.dataset.mediaCopy) return;
            try { await navigator.clipboard.writeText(copy.dataset.mediaCopy); copy.textContent = "کپی شد"; }
            catch { ui.notify("کپی نشانی در این مرورگر در دسترس نیست.", "danger"); }
            return;
        }
        const remove = event.target.closest("[data-media-delete]");
        if (remove) {

            const root = remove.closest("[data-media-library]"), form = root?.querySelector("[data-media-library-token]");
            if (!root || !form) return;
            const body = new FormData(form); body.set("kind", remove.dataset.mediaKind); body.set("path", remove.dataset.mediaDelete);
            remove.disabled = true;
            try { const result = await ui.getJson("/api/admin/store/media/delete", { method: "POST", body }); ui.notify(result.message, "success"); await loadMediaLibrary(root); }
            catch (error) { ui.notify(error.message || "حذف رسانه ناموفق بود.", "danger"); remove.disabled = false; }
        }
    });

    async function loadAllCategories(signal) {
        const items = [];
        const size = pageSize;
        let currentPage = 1;
        let total = 0;
        do {
            const url = new URL("/api/admin/store/catalog/categories", window.location.origin);
            url.searchParams.set("page", String(currentPage));
            url.searchParams.set("pageSize", String(size));
            const result = await ui.getJson(url, { signal });
            const pageItems = result.items || [];
            if (pageItems.length === 0) break;
            items.push(...pageItems);
            total = result.total ?? items.length;
            if (result.hasNext === false) break;
            currentPage++;
        } while (items.length < total);
        return items;
    }

    function renderCategoryTree(page, allRows, search = "") {
        const tree = page.querySelector("[data-admin-results]");
        const empty = page.querySelector("[data-admin-empty]");
        if (!tree) return;
        const byId = new Map(allRows.map(item => [String(item.id), item]));
        const categoryPath = item => {
            if (item.treePathNames) return item.treePathNames;
            const names = [], seen = new Set();
            let current = item;
            while (current && !seen.has(String(current.id))) {
                seen.add(String(current.id)); names.unshift(current.name);
                current = current.parentId == null ? null : byId.get(String(current.parentId));
            }
            return names.join(" / ");
        };
        const normalizedSearch = ui.normalizeSearchText(search);
        const matches = new Set(allRows.filter(item => !normalizedSearch ||
            [item.id, item.name, item.englishName, item.slug].some(value => ui.normalizeSearchText(value).includes(normalizedSearch)))
            .map(item => String(item.id)));
        const included = new Set(matches);
        if (normalizedSearch) {
            for (const id of matches) {
                let parentId = byId.get(id)?.parentId;
                const visited = new Set([id]);
                while (parentId && byId.has(String(parentId)) && !visited.has(String(parentId))) {
                    const parent = String(parentId);
                    included.add(parent); visited.add(parent);
                    parentId = byId.get(parent).parentId;
                }
            }
        }
        const childrenByParent = new Map();
        for (const item of allRows) {
            const id = String(item.id);
            if (!included.has(id)) continue;
            const parent = included.has(String(item.parentId)) ? String(item.parentId) : "";
            if (!childrenByParent.has(parent)) childrenByParent.set(parent, []);
            childrenByParent.get(parent).push(item);
        }
        page.__adminCategoryExpanded ||= new Set();
        if (normalizedSearch && normalizedSearch !== page.__adminCategorySearch) {
            for (const id of matches) {
                let parentId = byId.get(id)?.parentId;
                const visited = new Set([id]);
                while (parentId && byId.has(String(parentId)) && !visited.has(String(parentId))) {
                    const parent = String(parentId);
                    page.__adminCategoryExpanded.add(parent); visited.add(parent);
                    parentId = byId.get(parent).parentId;
                }
            }
        }
        page.__adminCategorySearch = normalizedSearch;
        page.__adminRows = [];
        tree.replaceChildren();
        const visited = new Set();
        const createList = () => {
            const list = document.createElement("ul");
            list.className = "admin-permission-list";
            list.setAttribute("role", "group");
            return list;
        };
        const appendNode = (item, list) => {
            const id = String(item.id);
            if (visited.has(id)) return;
            visited.add(id);
            const index = page.__adminRows.push(item) - 1;
            const node = document.createElement("li");
            node.className = "admin-permission-node";
            node.setAttribute("role", "treeitem");
            const row = document.createElement("div");
            row.className = "admin-permission-row admin-category-node-row";
            const children = (childrenByParent.get(id) || []).filter(child => !visited.has(String(child.id)));
            const childList = children.length ? createList() : null;
            if (childList) {
                const toggle = document.createElement("button");
                toggle.type = "button"; toggle.className = "admin-permission-toggle";
                const updateToggle = () => {
                    const open = page.__adminCategoryExpanded.has(id);
                    toggle.setAttribute("aria-expanded", String(open));
                    toggle.setAttribute("aria-label", `${open ? "بستن" : "بازکردن"} زیرشاخه‌های ${item.name}`);
                    node.setAttribute("aria-expanded", String(open));
                    childList.hidden = !open;
                };
                const chevron = document.createElement("span"); chevron.className = "admin-permission-chevron"; chevron.textContent = "›"; toggle.append(chevron);
                toggle.addEventListener("click", () => {
                    if (page.__adminCategoryExpanded.has(id)) page.__adminCategoryExpanded.delete(id);
                    else page.__adminCategoryExpanded.add(id);
                    updateToggle();
                });
                updateToggle(); row.append(toggle);
            } else {
                const spacer = document.createElement("span"); spacer.className = "admin-permission-toggle-spacer"; row.append(spacer);
            }
            const info = document.createElement("div"); info.className = "admin-category-node-info";
            const name = document.createElement("strong"); name.className = "admin-permission-name"; name.textContent = item.name || "—";
            name.classList.toggle("text-danger", item.isActive === false);
            info.append(name); row.append(info);
            const actions = document.createElement("div"); actions.className = "admin-row-actions admin-category-node-actions";
            const details = document.createElement("button"); details.type = "button"; details.className = "btn btn-xs btn-default";
            details.dataset.adminRecord = String(index); details.setAttribute("aria-label", `نمایش جزئیات ${item.name}`);
            details.innerHTML = '<i class="fa fa-eye" aria-hidden="true"></i><span class="visually-hidden">نمایش جزئیات</span>'; actions.append(details);
            if (page.dataset.canEditCategory === "true") {
                const content = document.createElement("button"); content.type = "button"; content.className = "btn btn-xs btn-default ms-1";
                content.dataset.categoryContent = String(index); content.textContent = "محتوای دسته"; ui.withIcon(content, "fa-file-lines"); actions.append(content);
            }
            if (page.dataset.canUploadImage === "true") {
                const edit = document.createElement("button"); edit.type = "button"; edit.className = "btn btn-xs btn-default ms-1";
                edit.dataset.categoryEdit = String(index); setIconAction(edit, "ویرایش دسته", "fa-pen-to-square"); actions.append(edit);
                const statusButton = document.createElement("button"); statusButton.type = "button"; statusButton.className = "btn btn-xs btn-default ms-1";
                statusButton.dataset.catalogStatus = String(index); statusButton.dataset.adminConfirm = `دستهٔ «${item.name}» ${item.isActive ? "از انتشار خارج" : "منتشر"} شود؟`;
                setIconAction(statusButton, item.isActive ? "خروج از انتشار" : "انتشار", item.isActive ? "fa-eye-slash" : "fa-paper-plane"); actions.append(statusButton);
            }
            row.append(actions); node.append(row);
            if (childList) { children.forEach(child => appendNode(child, childList)); if (childList.children.length) node.append(childList); }
            list.append(node);
        };
        const root = createList();
        (childrenByParent.get("") || []).forEach(item => appendNode(item, root));
        for (const item of allRows) if (included.has(String(item.id)) && !visited.has(String(item.id))) appendNode(item, root);
        tree.append(root);
        empty?.classList.toggle("d-none", included.size > 0);
        const pagination = page.querySelector("[data-admin-pagination]");
        if (pagination) pagination.hidden = true;
        const count = page.querySelector("[data-admin-count]");
        if (count) count.textContent = `${ui.formatNumber(included.size)} از ${ui.formatNumber(allRows.length)} دسته`;
    }

    function attributeGroup(item) {
        const source = String(item.sourceKey || "");
        if (["brand", "category", "country", "code"].includes(source)) return "identity";
        if (source === "color") return "product";
        if (source.startsWith("spec:") || source === "specs") return "technical";
        if (source === "variants") return "variants";
        if (["price", "stockQuantity", "discountPercent"].includes(source)) return "commerce";
        return "other";
    }

    function renderAttributeTree(page, rows) {
        const body = page.querySelector("[data-admin-results]");
        const empty = page.querySelector("[data-admin-empty]");
        if (!body) return;

        ui.destroyDataTable(page.querySelector("[data-admin-datatable]"));
        page.__adminRows = rows;
        if (!page.__adminAttributeExpanded) {
            page.__adminAttributeExpanded = new Set(["identity", "product", "technical", "variants", "commerce", "other"]);
        }
        const groups = [
            { key: "identity", label: "شناسه و اطلاعات پایه" },
            { key: "product", label: "ویژگی‌های کالا" },
            { key: "technical", label: "مشخصات فنی" },
            { key: "variants", label: "تنوع و گزینه‌ها" },
            { key: "commerce", label: "قیمت و وضعیت خرید" },
            { key: "other", label: "سایر ویژگی‌ها" }
        ].map(group => ({ ...group, items: rows.filter(item => attributeGroup(item) === group.key) }))
            .filter(group => group.items.length > 0);

        body.replaceChildren();
        for (const group of groups) {
            const expanded = page.__adminAttributeExpanded.has(group.key);
            const groupRow = document.createElement("tr");
            groupRow.className = "admin-category-row admin-attribute-group-row";
            groupRow.setAttribute("aria-level", "1");
            groupRow.setAttribute("aria-expanded", String(expanded));
            const groupCell = document.createElement("td");
            groupCell.colSpan = 9;
            const toggle = document.createElement("button");
            toggle.type = "button";
            toggle.className = "admin-category-toggle admin-attribute-group-toggle";
            toggle.dataset.attributeTreeToggle = group.key;
            toggle.setAttribute("aria-expanded", String(expanded));
            toggle.setAttribute("aria-label", `${expanded ? "بستن" : "بازکردن"} گروه ${group.label}`);
            toggle.append(Object.assign(document.createElement("span"), {
                className: `admin-category-chevron${expanded ? " is-expanded" : ""}`,
                textContent: "›"
            }));
            toggle.append(Object.assign(document.createElement("span"), { textContent: group.label }));
            toggle.append(Object.assign(document.createElement("span"), {
                className: "badge bg-secondary-subtle text-secondary-emphasis",
                textContent: ui.formatNumber(group.items.length)
            }));
            groupCell.append(toggle);
            groupRow.append(groupCell);
            body.append(groupRow);

            if (!expanded) continue;
            for (const item of group.items) {
                const index = rows.indexOf(item);
                const row = document.createElement("tr");
                row.className = "admin-category-row admin-attribute-row";
                row.setAttribute("aria-level", "2");
                const values = [
                    item.key,
                    item.label,
                    `${group.label} / ${item.label}`,
                    item.sourceKey,
                    item.filterKey,
                    item.isFilterable ? "بله" : "خیر",
                    item.isHighlight ? "بله" : "خیر",
                    item.isActive ? "منتشر" : "پیش‌نویس"
                ];
                values.forEach((value, valueIndex) => {
                    const cell = document.createElement("td");
                    if (valueIndex === 1) {
                        const label = document.createElement("div");
                        label.className = "admin-category-tree-label admin-attribute-tree-label";
                        label.style.paddingInlineStart = "1.35rem";
                        label.append(Object.assign(document.createElement("span"), { className: "admin-category-toggle-spacer" }));
                        label.append(Object.assign(document.createElement("span"), {
                            className: "admin-category-name",
                            textContent: value == null || value === "" ? "—" : String(value)
                        }));
                        cell.append(label);
                    } else {
                        cell.textContent = value == null || value === "" ? "—" : String(value);
                    }
                    row.append(cell);
                });

                const actions = document.createElement("td");
                actions.className = "admin-row-actions";
                const details = document.createElement("button");
                details.type = "button";
                details.className = "btn btn-xs btn-default";
                details.dataset.adminRecord = String(index);
                setIconAction(details, "نمایش جزئیات ویژگی", "fa-eye");
                actions.append(details);
                if (page.dataset.canUploadImage === "true") {
                    const edit = document.createElement("button");
                    edit.type = "button";
                    edit.className = "btn btn-xs btn-default ms-1";
                    edit.dataset.attributeEdit = String(index);
                    setIconAction(edit, "ویرایش ویژگی", "fa-pen-to-square");
                    actions.append(edit);

                    const status = document.createElement("button");
                    status.type = "button";
                    status.className = "btn btn-xs btn-default ms-1";
                    status.dataset.catalogStatus = String(index);
                    status.dataset.adminConfirm = `ویژگی «${item.label}» ${item.isActive ? "از انتشار خارج" : "منتشر"} شود؟`;
                    setIconAction(status, item.isActive ? "خروج از انتشار" : "انتشار", item.isActive ? "fa-eye-slash" : "fa-paper-plane");
                    actions.append(status);
                }
                row.prepend(actions);
                body.append(row);
            }
        }

        empty?.classList.toggle("d-none", rows.length > 0);
        ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
    }

    async function loadCatalog(page, pageNumber = 1, announce = false) {
        const form = page.querySelector("[data-admin-filter]");
        const api = new URL(page.dataset.adminApi, window.location.origin);
        api.searchParams.set("page", String(pageNumber));
        api.searchParams.set("pageSize", String(page.dataset.adminSection === "attributes" ? 200 : page.dataset.adminSection === "brands" ? 100 : pageSize));
        const query = queryValue(form, "q");
        if (query) api.searchParams.set("q", query);
        const brandKey = queryValue(form, "brandKey");
        if (page.dataset.adminSection === "products" && brandKey) api.searchParams.set("brandKey", brandKey);
        const controller = beginRequest(page);
        status(page, "در حال خواندن داده از دیتابیس…");
        try {
            if (page.dataset.adminSection === "categories") {
                const allRows = await loadAllCategories(controller.signal);
                if (!page.isConnected || requests.get(page) !== controller) return;
                page.__adminCategoryData = allRows;
                renderCategoryTree(page, allRows, query);
                page.dataset.adminPageNumber = "1";
                status(page, "درخت دسته‌ها از دیتابیس دریافت شد.");
                if (announce) ui.notify("فهرست به‌روز شد.", "success");
                return;
            }
            const section = page.dataset.adminSection;
            let result = await ui.getJson(api, { signal: controller.signal });
            if (!page.isConnected || requests.get(page) !== controller) return;
            const rows = [...(result.items || [])];
            if (section === "products") page.dataset.adminPageNumber = String(result.page ?? pageNumber);
            if (section === "brands") {
                while (result.hasNext) {
                    api.searchParams.set("page", String(Number(result.page || pageNumber) + 1));
                    result = await ui.getJson(api, { signal: controller.signal });
                    if (!page.isConnected || requests.get(page) !== controller) return;
                    rows.push(...(result.items || []));
                }
                page.dataset.adminPageNumber = "1";
            }
            const columns = item => section === "products"
                ? [item.code, item.name, item.brandName, item.categoryName]
                : section === "categories"
                    ? [item.id, item.name, item.englishName, item.parentId, item.slug, item.isActive ? "منتشر" : "پیش‌نویس"]
                    : section === "brands"
                        ? [item.id, item.name, item.englishName, item.countryCode, item.sortOrder, item.isActive ? "فعال" : "غیرفعال", item.showInStore ? "نمایش داده شود" : "مخفی"]
                        : section === "payment-institutions"
                            ? [item.nameFa, item.code, item.logoUrl ? "ثبت شده" : "—", item.logoPath, item.isActive ? "فعال" : "غیرفعال"]
                        : [item.key, item.label || item.name, item.sourceKey || item.source, item.filterKey, item.isFilterable ? "بله" : "خیر", item.isHighlight ? "بله" : "خیر", item.isActive ? "منتشر" : "پیش‌نویس"];
            if (section === "attributes") renderAttributeTree(page, rows);
            else renderRows(page, rows, columns);
            updateCount(page, result.total ?? 0, rows.length);
            if (section !== "brands") {
                const current = result.page ?? pageNumber;
                updatePagination(page, current, current * (result.pageSize ?? pageSize) < (result.total ?? 0), Math.ceil((result.total ?? 0) / (result.pageSize ?? pageSize)), target => loadCatalog(page, target));
            }
            status(page, "داده‌ها از دیتابیس دریافت شد.");
            if (announce) ui.notify("فهرست به‌روز شد.", "success");
        } catch (error) {
            if (error.name === "AbortError") return;
            if (!page.isConnected || requests.get(page) !== controller) return;
            if (page.dataset.adminSection === "categories") renderCategoryTree(page, [], query);
            else if (page.dataset.adminSection === "attributes") renderAttributeTree(page, []);
            else renderRows(page, [], () => []);
            status(page, error.message || "دریافت داده ناموفق بود.", true);
            ui.notify(error.message || "دریافت داده ناموفق بود.", "danger");
        } finally { finishRequest(page, controller); }
    }

    function refreshBrandList() {
        const page = document.querySelector('[data-admin-page="catalog"][data-admin-section="brands"]');
        if (page) return loadCatalog(page, 1);
    }

    async function loadCatalogBrandOptions() {
        const selects = [...document.querySelectorAll("[data-catalog-brand-filter]")];
        if (!selects.length) return;
        if (!catalogBrandOptionsPromise) catalogBrandOptionsPromise = ui.getJson("/api/admin/store/catalog/brands/product-options").catch(error => { catalogBrandOptionsPromise = null; throw error; });
        try {
            const brands = await catalogBrandOptionsPromise;
            for (const select of selects) {
                const selected = select.value;
                select.replaceChildren(new Option("همهٔ برندها", ""));
                for (const brand of brands) select.add(new Option(brand.name || brand.id, brand.id));
                select.value = selected;
            }
        } catch (error) {
            ui.notify(error.message || "دریافت فهرست برندها ناموفق بود.", "danger");
        }
    }

    async function loadProductDrafts(page, pageNumber = Number(page.dataset.adminPageNumber || "1"), announce = false) {
        const controller = beginRequest(page);
        try {
            const api = new URL("/api/admin/store/catalog/products/drafts", window.location.origin);
            api.searchParams.set("page", String(pageNumber));
            api.searchParams.set("pageSize", String(pageSize));
            const query = queryValue(page.querySelector("[data-admin-filter]"), "q");
            if (query) api.searchParams.set("q", query);
            const brandKey = queryValue(page.querySelector("[data-admin-filter]"), "brandKey");
            if (brandKey) api.searchParams.set("brandKey", brandKey);
            const result = await ui.getJson(api, { signal: controller.signal });
            if (!page.isConnected || requests.get(page) !== controller) return;
            const rows = result.items || [];
            page.dataset.adminPageNumber = String(result.page ?? pageNumber);
            renderRows(page, rows, item => [item.code, item.name, item.brandName, item.categoryName, ui.formatNumber(item.priceAmount), item.hasImage ? "ثبت شده" : "ثبت نشده"]);
            updateCount(page, result.total ?? 0, rows.length);
            const current = result.page ?? pageNumber;
            updatePagination(page, current, current * (result.pageSize ?? pageSize) < (result.total ?? 0), Math.ceil((result.total ?? 0) / (result.pageSize ?? pageSize)), target => loadProductDrafts(page, target));
            status(page, rows.length ? "پیش‌نویس‌ها از دیتابیس دریافت شدند." : "پیش‌نویسی با این فیلتر پیدا نشد.");
            if (announce) ui.notify("فهرست پیش‌نویس‌ها به‌روز شد.", "success");
        } catch (error) {
            if (error.name !== "AbortError" && page.isConnected && requests.get(page) === controller) status(page, error.message || "دریافت پیش‌نویس‌ها ناموفق بود.", true);
        } finally { finishRequest(page, controller); }
    }

    function refreshProductDrafts(pageNumber = 1) {
        const page = document.querySelector('[data-admin-page="product-drafts"]');
        if (page) void loadProductDrafts(page, pageNumber);
    }

    async function loadPlans(signal) {
        const data = await ui.getJson("/api/admin/warehouse/stock/plans", { signal });
        return Array.isArray(data) ? data : [];
    }

    async function loadWarehouses(page, announce = false) {
        const form = page.querySelector("[data-admin-filter]");
        const controller = beginRequest(page);
        status(page, "در حال دریافت فهرست انبارها…");
        try {
            const result = await ui.getJson(page.dataset.adminApi, { signal: controller.signal });
            if (!page.isConnected || requests.get(page) !== controller) return;
            const all = Array.isArray(result) ? result : [];
            const query = ui.normalizeSearchText(queryValue(form, "q"));
            const rows = query ? all.filter(item => [item.code, item.name, item.companyName].some(value => ui.normalizeSearchText(value).includes(query))) : all;
            const warehouseSelect = page.querySelector("[data-admin-warehouse-options]");
            if (warehouseSelect) {
                const selected = warehouseSelect.value;
                const options = [new Option("همهٔ انبارها", "")];
                all.forEach(item => options.push(new Option(`${item.companyName} / ${item.name}`, String(item.id))));
                warehouseSelect.replaceChildren(...options);
                if (all.some(item => String(item.id) === selected)) warehouseSelect.value = selected;
            }
            renderRows(page, rows, item => [`${item.companyName} / ${item.name}`, item.isSalesWarehouse ? "بله" : "خیر", item.isActive ? "فعال" : "غیرفعال"]);
            updateCount(page, all.length, rows.length);
            status(page, "فهرست انبارها از دیتابیس دریافت شد.");
            if (announce) ui.notify("فهرست انبارها به‌روز شد.", "success");
        } catch (error) {
            if (error.name === "AbortError") return;
            if (!page.isConnected || requests.get(page) !== controller) return;
            renderRows(page, [], () => []);
            status(page, error.message || "دریافت انبارها ناموفق بود.", true);
            ui.notify(error.message || "دریافت انبارها ناموفق بود.", "danger");
        } finally { finishRequest(page, controller); }
    }

    async function loadStock(page, pageNumber = Number(page.dataset.adminPageNumber || "1"), announce = false) {
        const form = page.querySelector("[data-admin-filter]");
        const api = new URL(page.dataset.adminApi, window.location.origin);
        api.searchParams.set("page", "1");
        api.searchParams.set("pageSize", "100");
        for (const key of ["warehouseId", "salesPlanKey", "lowStockOnly"]) {
            const value = queryValue(form, key);
            if (value) api.searchParams.set(key, String(value));
        }
        for (const productId of new FormData(form).getAll("productId")) if (productId) api.searchParams.append("productId", String(productId));
        const controller = beginRequest(page);
        status(page, "در حال خواندن موجودی از دیتابیس…");
        try {
            const tasks = [ui.getJson(api, { signal: controller.signal })];
            const warehouseSelect = page.querySelector("[data-admin-warehouse-options]");
            const planSelect = page.querySelector("[data-admin-plan-options]");
            if (warehouseSelect && !warehouseSelect.dataset.loaded) tasks.push(ui.getJson(page.dataset.adminWarehousesApi, { signal: controller.signal }));
            else tasks.push(Promise.resolve(null));
            if (planSelect && !planSelect.dataset.loaded) tasks.push(loadPlans(controller.signal));
            else tasks.push(Promise.resolve(null));
            const [result, warehouses, plans] = await Promise.all(tasks);
            if (!page.isConnected || requests.get(page) !== controller) return;
            let reloadDefaults = false;
            if (warehouseSelect && warehouses) {
                const selected = warehouseSelect.value;
                const options = [new Option("همهٔ انبارها", "")];
                const salesWarehouse = warehouses.find(item => item.isSalesWarehouse && item.isActive);
                (warehouses || []).forEach(item => options.push(new Option(`${item.companyName} / ${item.name}`, String(item.id), item.id === salesWarehouse?.id)));
                warehouseSelect.replaceChildren(...options);
                warehouseSelect.value = selected || (salesWarehouse ? String(salesWarehouse.id) : "");
                warehouseSelect.dataset.loaded = "true";
                if (!selected && warehouseSelect.value) reloadDefaults = true;
            }
            if (planSelect && plans) {
                const selected = planSelect.value;
                const options = [new Option("همهٔ طرح‌ها", "")];
                plans.forEach(plan => { const option = new Option(plan.name, plan.id, plan.isRegular); option.dataset.isRegular = String(plan.isRegular); options.push(option); });
                planSelect.replaceChildren(...options);
                if (plans.some(plan => String(plan.id) === selected)) planSelect.value = selected;
                else planSelect.value = plans.find(plan => plan.isRegular)?.id || "";
                planSelect.dataset.loaded = "true";
                if (!selected && planSelect.value) reloadDefaults = true;
            }
            if (reloadDefaults) { page.dataset.adminPageNumber = "1"; return loadStock(page, 1, announce); }
            const rows = Array.isArray(result?.items) ? [...result.items] : [];
            let currentResult = result, currentPage = 1;
            while (currentResult?.hasNext) {
                api.searchParams.set("page", String(++currentPage));
                currentResult = await ui.getJson(api, { signal: controller.signal });
                if (!page.isConnected || requests.get(page) !== controller) return;
                if (!Array.isArray(currentResult?.items) || !currentResult.items.length) throw new Error("دریافت کامل موجودی ناموفق بود.");
                rows.push(...currentResult.items);
            }
            page.dataset.adminPageNumber = "1";
            renderRows(page, rows, item => [
                `${item.companyName} / ${item.warehouseName}`, item.storeProductKey,
                item.variantName ? `${item.productName} ـ ${item.variantName}` : item.productName,
                item.salesPlanName, item.unitName, ui.formatNumber(item.quantity), ui.formatNumber(item.minimumQuantity), ui.formatNumber(item.maxPurchaseQuantity),
                item.isLowStock ? "کمتر از حداقل" : "مناسب"
            ]);
            updateCount(page, rows.length, rows.length);
            status(page, "موجودی از دیتابیس دریافت شد.");
            if (announce) ui.notify("موجودی به‌روز شد.", "success");
        } catch (error) {
            if (error.name === "AbortError") return;
            if (!page.isConnected || requests.get(page) !== controller) return;
            renderRows(page, [], () => []);
            status(page, error.message || "دریافت موجودی ناموفق بود.", true);
            ui.notify(error.message || "دریافت موجودی ناموفق بود.", "danger");
        } finally { finishRequest(page, controller); }
    }

    async function loadOrders(page, pageNumber = 1, announce = false) {
        const api = new URL(page.dataset.adminApi, window.location.origin);
        api.searchParams.set("page", String(pageNumber));
        api.searchParams.set("pageSize", String(pageSize));
        const filter = page.querySelector("[data-admin-filter]");
        const query = queryValue(filter, "q");
        if (query) api.searchParams.set("q", query);
        for (const name of ["status", "from", "to"]) {
            const value = queryValue(filter, name);
            if (value) api.searchParams.set(name, value);
        }
        const controller = beginRequest(page);
        status(page, "در حال خواندن سفارش‌ها…");
        try {
            const [result, statuses] = await Promise.all([
                ui.getJson(api, { signal: controller.signal }),
                ui.getJson(`${page.dataset.adminApi}/statuses`, { signal: controller.signal })
            ]);
            if (!page.isConnected || requests.get(page) !== controller) return;
            const rows = result.items || [];            page.dataset.adminPageNumber = String(result.page ?? pageNumber);
            const statusFilter = filter?.elements.namedItem("status");
            if (statusFilter) {
                const selected = statusFilter.value;
                statusFilter.replaceChildren(new Option("همهٔ وضعیت‌ها", ""), ...statuses.map(item => new Option(item.nameFa, item.code, item.code === "payment-confirmed")));
                statusFilter.value = selected;
            }

            renderRows(page, rows, item => [item.orderNumber, `${item.customerName || "—"} / ${ui.formatNumber(item.customerId)}`, item.statusName || item.status,
                item.bankName || "—", ui.formatNumber(item.itemCount), ui.formatNumber(item.totalAmount),
                ui.formatDateTime(item.createdAtUtc), item.paidAtUtc ? ui.formatDateTime(item.paidAtUtc) : "—"]);
            updateCount(page, 0, rows.length, false);
            updatePagination(page, result.page, result.hasNext, Math.ceil((result.total ?? 0) / (result.pageSize ?? pageSize)), target => loadOrders(page, target));
            status(page, "سفارش‌ها از دیتابیس دریافت شدند.");
            if (announce) ui.notify("فهرست سفارش‌ها به‌روز شد.", "success");
        } catch (error) {
            if (error.name === "AbortError" || !page.isConnected || requests.get(page) !== controller) return;
            renderRows(page, [], () => []);
            status(page, error.message || "دریافت سفارش‌ها ناموفق بود.", true);
            ui.notify(error.message || "دریافت سفارش‌ها ناموفق بود.", "danger");
        } finally { finishRequest(page, controller); }
    }

    async function loadCustomers(page, pageNumber = 1, announce = false) {
        const api = new URL(page.dataset.adminApi, window.location.origin);
        api.searchParams.set("page", String(pageNumber));
        api.searchParams.set("pageSize", String(pageSize));
        const query = queryValue(page.querySelector("[data-admin-filter]"), "q");
        if (query) api.searchParams.set("q", query);
        const controller = beginRequest(page);
        status(page, "در حال دریافت مشتریان…");
        try {
            const result = await ui.getJson(api, { signal: controller.signal });
            if (!page.isConnected || requests.get(page) !== controller) return;
            const rows = result.items || [];
            page.dataset.adminPageNumber = String(result.page ?? pageNumber);
            renderRows(page, rows, item => [`${item.firstName} ${item.lastName}`.trim(), item.email, item.password?.startsWith("AQAAAA") ? "رمز هش‌شده" : item.password, item.phone, ui.formatNumber(item.orderCount)]);
            updateCount(page, 0, rows.length, false);
            updatePagination(page, result.page, result.hasNext, Math.ceil((result.total ?? 0) / (result.pageSize ?? pageSize)), target => loadCustomers(page, target));
            status(page, "مشتریان از دیتابیس دریافت شدند.");
            if (announce) ui.notify("فهرست مشتریان به‌روز شد.", "success");
        } catch (error) {
            if (error.name === "AbortError" || !page.isConnected || requests.get(page) !== controller) return;
            renderRows(page, [], () => []);
            status(page, error.message || "دریافت مشتریان ناموفق بود.", true);
        } finally { finishRequest(page, controller); }
    }

    async function loadFaq(page) {
        const controller = beginRequest(page);
        status(page, "در حال دریافت پرسش‌ها…");
        try {
            const rows = await ui.getJson(page.dataset.adminApi, { signal: controller.signal });
            if (!page.isConnected || requests.get(page) !== controller) return;
            page.__faqRows = rows;
            const body = page.querySelector("[data-faq-rows]"); ui.destroyDataTable(page.querySelector("[data-admin-datatable]")); body.replaceChildren();
            rows.forEach((item, index) => {
                const row = document.createElement("tr");
                for (const value of [item.question, ui.formatNumber(item.sortOrder), item.isPublished ? "منتشرشده" : "منتشرنشده"]) {
                    const cell = document.createElement("td"); cell.textContent = value; row.append(cell);
                }
                const cell = document.createElement("td"), edit = document.createElement("button"), remove = document.createElement("button");
                edit.type = "button"; edit.className = "btn btn-sm btn-default me-1"; edit.dataset.faqEdit = String(index); edit.textContent = "ویرایش";
                remove.type = "button"; remove.className = "btn btn-sm btn-danger"; remove.dataset.faqDelete = String(index); remove.dataset.adminConfirm = "این پرسش متداول حذف شود؟"; remove.textContent = "حذف";
                ui.withIcon(edit, "fa-pen-to-square"); ui.withIcon(remove, "fa-trash-can");
                cell.append(edit, remove); row.prepend(cell); body.append(row);
            });
            ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
            status(page, rows.length ? "" : "پرسشی ثبت نشده است.");
        } catch (error) {
            if (error.name !== "AbortError" && page.isConnected && requests.get(page) === controller) status(page, error.message || "دریافت پرسش‌ها ناموفق بود.", true);
        } finally { finishRequest(page, controller); }
    }

    const magazineReferenceKinds = Object.freeze({ categories: ["category", "دسته‌ها", "categories"], branches: ["branch", "شاخه‌ها", "branches"], topics: ["topic", "موضوع‌ها", "topics"], areas: ["area", "حوزه‌ها", "areas"] });
    function renderMagazineReferences(page) {
        const kind = page.__magReferenceKind || "categories", [apiKind, label, key] = magazineReferenceKinds[kind], rows = page.querySelector("[data-mag-reference-rows]");
        const table = rows.closest("table"); ui.destroyDataTable?.(table);
        rows.replaceChildren();
        for (const value of page.__magReferences?.[key] || []) {
            const row = document.createElement("tr"), text = document.createElement("td"), actions = document.createElement("td"), remove = document.createElement("button");
            text.textContent = value; remove.type = "button"; remove.className = "btn btn-sm btn-danger"; remove.dataset.magReferenceDelete = value; remove.dataset.magReferenceDeleteKind = kind; remove.textContent = "حذف"; ui.withIcon(remove, "fa-trash-can"); actions.append(remove); row.append(actions, text); rows.append(row);
        }
        ui.refreshDataTable?.(table);
        page.querySelector("[data-mag-reference-form] label").textContent = `مقدار تازه برای ${label}`;
        const articleSelect = page.querySelector("[name=articleId]"), selectedArticleId = articleSelect.value;
        articleSelect.replaceChildren(new Option("انتخاب مقاله", ""), ...(page.__magArticles || []).map(article => new Option(`${article.title} · ${article.articleKey}`, article.id)));
        if ([...articleSelect.options].some(option => option.value === selectedArticleId)) articleSelect.value = selectedArticleId;
        page.querySelector("[data-mag-reference-submit]").disabled = !(page.__magArticles || []).length;
        for (const button of page.querySelectorAll("[data-mag-reference-kind]")) { const active = button.dataset.magReferenceKind === kind; button.classList.toggle("btn-primary", active); button.classList.toggle("btn-default", !active); button.setAttribute("aria-pressed", String(active)); }
        const fields = { category: "categories", branch: "branches", topic: "topics", area: "areas" };
        for (const [field, referenceKey] of Object.entries(fields)) {
            const select = document.querySelector(`[data-mag-editor] [name="${field}"]`), current = select.value;
            select.replaceChildren(new Option("انتخاب کنید", ""), ...(page.__magReferences?.[referenceKey] || []).map(value => new Option(value, value)));
            if ([...select.options].some(option => option.value === current)) select.value = current;
        }
    }
    async function loadMagazine() {
        const page = document.querySelector("[data-magazine-admin]"); if (!page) return;
        const statusNode = page.querySelector("[data-mag-status]"), body = page.querySelector("[data-mag-rows]");
        try {
            page.__magReferences = await ui.getJson(`${page.dataset.api}/references`);
            const rows = await ui.getJson(page.dataset.api); page.__magArticles = rows; renderMagazineReferences(page); ui.destroyDataTable(body.closest("table")); body.replaceChildren();
            rows.forEach(item => {
                const tr = document.createElement("tr");
                for (const text of [item.title, item.articleKey, ui.formatNumber(item.count), item.isPublished ? "منتشرشده" : "پیش‌نویس"]) { const td = document.createElement("td"); td.textContent = text; tr.append(td); }
                const td = document.createElement("td");
                for (const [label, action, icon] of [["ویرایش", "edit", "fa-pen-to-square"], ["تصویر", "image", "fa-image"], ["حذف", "delete", "fa-trash-can"]]) { const button = document.createElement("button"); button.type = "button"; button.className = `btn btn-sm ${action === "delete" ? "btn-danger" : "btn-default"} me-1`; button.dataset.magAction = action; if (action === "delete") button.dataset.adminConfirm = "مقاله حذف شود؟"; button.dataset.id = item.id; button.dataset.articleKey = item.articleKey; button.dataset.articleTitle = item.title; button.textContent = label; ui.withIcon(button, icon); td.append(button); }
                tr.prepend(td); body.append(tr);
            });
            ui.refreshDataTable(body.closest("table"));
            statusNode.textContent = rows.length ? "" : "مقاله‌ای ثبت نشده است.";
        } catch (error) { statusNode.textContent = error.message || "دریافت مقاله‌ها ناموفق بود."; }
    }
    const servicePageLabels = Object.freeze({
        about: "دربارهٔ ما", contact: "تماس با ما", shipping: "راهنمای ارسال", warranty: "گارانتی",
        tracking: "پیگیری سفارش", terms: "قوانین و مقررات", returns: "شرایط بازگشت کالا",
        privacy: "حریم خصوصی", faq: "پرسش‌های متداول"
    });
    function setServiceTableHead(root, labels) {
        const head = root.querySelector("[data-admin-datatable] thead tr");
        head.replaceChildren(...labels.map(label => { const th = document.createElement("th"); th.scope = "col"; th.textContent = label; return th; }));
    }
    function renderServicePageRows(root, selectedKey = "") {
        const table = root.querySelector("[data-admin-datatable]"), body = root.querySelector("[data-service-page-rows]"), statusNode = root.querySelector("[data-service-page-status]"), create = root.querySelector("[data-service-section-create]");
        const pages = root.__servicePageRows || [];
        ui.destroyDataTable(table); body.replaceChildren();
        create.disabled = !selectedKey || !root.__servicePageDetail;
        if (!selectedKey) {
            setServiceTableHead(root, ["عملیات", "خدمت", "عنوان صفحه", "نشانی", "ردیف‌های محتوا", "وضعیت"]);
            for (const item of pages) {
                const row = document.createElement("tr");
                for (const value of [servicePageLabels[item.pageKey] || item.pageKey, item.title, item.routePath, ui.formatNumber(item.sectionCount), item.published ? "منتشرشده" : "پیش‌نویس"]) { const cell = document.createElement("td"); cell.textContent = value; row.append(cell); }
                const actionCell = document.createElement("td"), edit = document.createElement("button");
                edit.type = "button"; edit.className = "btn btn-sm btn-default"; edit.dataset.servicePageEdit = item.pageKey; edit.textContent = "ویرایش صفحه"; ui.withIcon(edit, "fa-pen-to-square"); actionCell.append(edit); row.prepend(actionCell); body.append(row);
            }
            statusNode.textContent = `${ui.formatNumber(pages.length)} خدمت در فهرست است.`;
        } else {
            setServiceTableHead(root, ["عملیات", "خدمت", "عنوان صفحه", "ردیف", "محتوای بخش", "وضعیت صفحه"]);
            const item = pages.find(page => page.pageKey === selectedKey), detail = root.__servicePageDetail;
            (detail?.sections || []).forEach((section, index) => {
                const row = document.createElement("tr");
                for (const value of [servicePageLabels[selectedKey] || selectedKey, item?.title || detail.title, ui.formatNumber(index + 1)]) { const cell = document.createElement("td"); cell.textContent = value; row.append(cell); }
                const content = document.createElement("td"), heading = document.createElement("strong"), preview = document.createElement("div"); heading.textContent = section.heading || "(بدون عنوان)"; preview.className = "small text-muted text-truncate"; preview.textContent = (section.body || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(); content.append(heading, preview); row.append(content);
                const published = document.createElement("td"); published.textContent = detail.isPublished ? "منتشرشده" : "پیش‌نویس"; row.append(published);
                const actionCell = document.createElement("td"), actions = document.createElement("div"), edit = document.createElement("button"), remove = document.createElement("button"), up = document.createElement("button"), down = document.createElement("button"); actions.className = "d-flex flex-wrap gap-1";
                edit.type = "button"; edit.className = "btn btn-sm btn-default"; edit.dataset.serviceSectionEdit = section.sectionKey; edit.dataset.servicePageKey = selectedKey; edit.textContent = "ویرایش"; ui.withIcon(edit, "fa-pen-to-square");
                remove.type = "button"; remove.className = "btn btn-sm btn-danger"; remove.dataset.serviceSectionDelete = section.sectionKey; remove.dataset.servicePageKey = selectedKey; remove.dataset.adminConfirm = `ردیف «${section.heading || "بدون عنوان"}» حذف شود؟`;
                remove.textContent = "حذف"; ui.withIcon(remove, "fa-trash-can");
                if ((detail.sections || []).length <= 1) { remove.disabled = true; remove.title = "هر صفحه باید دست‌کم یک ردیف محتوا داشته باشد."; remove.removeAttribute("data-admin-confirm"); }
                up.type = down.type = "button"; up.className = down.className = "btn btn-sm btn-default"; up.dataset.serviceSectionReorder = "up"; down.dataset.serviceSectionReorder = "down"; up.dataset.servicePageKey = down.dataset.servicePageKey = selectedKey; up.dataset.serviceSectionKey = down.dataset.serviceSectionKey = section.sectionKey;
                up.disabled = index === 0; down.disabled = index === detail.sections.length - 1; up.title = "انتقال به بالا"; down.title = "انتقال به پایین"; up.setAttribute("aria-label", "انتقال ردیف به بالا"); down.setAttribute("aria-label", "انتقال ردیف به پایین"); ui.withIcon(up, "fa-arrow-up"); ui.withIcon(down, "fa-arrow-down");
                actions.append(edit, remove, up, down); actionCell.append(actions); row.prepend(actionCell); body.append(row);
            });
            statusNode.textContent = `${servicePageLabels[selectedKey] || selectedKey} · ${ui.formatNumber((detail?.sections || []).length)} ردیف محتوا`;
        }
        ui.refreshDataTable(table);
    }
    function renderNewServiceSectionRow(root) {
        const body = root.querySelector("[data-service-page-rows]");
        body.querySelector("[data-service-new-section]")?.remove();
        const row = document.createElement("tr"); row.dataset.serviceNewSection = "";
        const service = document.createElement("td"); service.textContent = servicePageLabels[root.__servicePageSelectedKey] || root.__servicePageSelectedKey;
        const pageTitle = document.createElement("td"); pageTitle.textContent = root.__servicePageDetail?.title || "";
        const number = document.createElement("td"); number.textContent = ui.formatNumber((root.__servicePageDetail?.sections || []).length + 1);
        const headingCell = document.createElement("td"), fields = document.createElement("div"), heading = document.createElement("input"), bodyInput = document.createElement("textarea"); fields.className = "d-grid gap-2"; heading.className = "form-control"; heading.maxLength = 300; heading.required = true; heading.placeholder = "عنوان بخش"; heading.setAttribute("aria-label", "عنوان بخش"); heading.dataset.serviceNewHeading = ""; bodyInput.className = "form-control"; bodyInput.maxLength = 20000; bodyInput.rows = 4; bodyInput.required = true; bodyInput.placeholder = "متن بخش"; bodyInput.setAttribute("aria-label", "متن بخش"); bodyInput.dataset.serviceNewBody = ""; fields.append(heading, bodyInput); headingCell.append(fields);
        const statusCell = document.createElement("td"); statusCell.textContent = "پس از ذخیره منتشر می‌شود";
        const actions = document.createElement("td"), save = document.createElement("button"), cancel = document.createElement("button");
        save.type = "button"; save.className = "btn btn-sm btn-primary me-1"; save.dataset.serviceSectionSave = ""; save.textContent = "ذخیره";
        cancel.type = "button"; cancel.className = "btn btn-sm btn-default"; cancel.dataset.serviceSectionCancel = ""; cancel.textContent = "انصراف";
        actions.append(save, cancel); row.append(actions, service, pageTitle, number, headingCell, statusCell); body.append(row); heading.focus();
    }
    async function loadServicePages(selectedKey = "") {
        const root = document.querySelector("[data-service-pages]"); if (!root) return;
        const filter = root.querySelector("[data-service-page-filter]"), statusNode = root.querySelector("[data-service-page-status]");
        statusNode.textContent = "در حال دریافت صفحه‌ها…";
        try {
            const rows = await ui.getJson(root.dataset.api);
            root.__servicePageRows = rows;
            filter.replaceChildren(new Option("همهٔ خدمت‌ها", ""), ...rows.map(item => new Option(`${servicePageLabels[item.pageKey] || item.pageKey} (${ui.formatNumber(item.sectionCount)} ردیف)`, item.pageKey)));
            filter.value = rows.some(item => item.pageKey === selectedKey) ? selectedKey : "";
            root.__servicePageSelectedKey = filter.value;
            root.__servicePageDetail = null;
            if (filter.value) {
                statusNode.textContent = "در حال دریافت ردیف‌های محتوا…";
                root.__servicePageDetail = await ui.getJson(`${root.dataset.api}/${encodeURIComponent(filter.value)}`);
            }
            renderServicePageRows(root, filter.value);
        } catch (error) {
            root.__servicePageRows = [];
            renderServicePageRows(root);
            statusNode.textContent = error.message || "دریافت صفحه‌های خدماتی ناموفق بود.";
        }
    }
    function renumberEditorSections(container, selector, actionsSelector) {
        const cards = [...container.querySelectorAll(selector)];
        cards.forEach((card, index) => {
            const title = card.querySelector("legend"); if (title) title.textContent = `بخش ${index + 1}`;
            const actions = card.querySelector(actionsSelector); actions?.setAttribute("aria-label", `عملیات بخش ${index + 1}`);
            const moveButtons = [...(actions?.querySelectorAll("button") || [])];
            for (const button of moveButtons) {
                const direction = button.dataset.serviceSectionMove || button.dataset.magSectionMove;
                if (direction === "up") button.disabled = index === 0;
                if (direction === "down") button.disabled = index === cards.length - 1;
            }
        });
    }
    function renderServiceSections(container, sections) {
        container.replaceChildren();
        sections.forEach((section, index) => {
            const card = document.createElement("fieldset"); card.className = "admin-content-section-card p-3 mb-3"; card.dataset.serviceSection = "";
            const legend = document.createElement("legend"); legend.className = "float-none w-auto mb-3 fs-6 fw-semibold"; legend.textContent = `بخش ${index + 1}`;
            const key = document.createElement("input"); key.type = "hidden"; key.value = section.sectionKey || `section-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`; key.dataset.sectionKey = "";
            const headingId = `service-section-heading-${index + 1}`;
            const bodyId = `service-section-body-${index + 1}`;
            const titleLabel = document.createElement("label"); titleLabel.className = "form-label mb-1"; titleLabel.htmlFor = headingId; titleLabel.textContent = "عنوان بخش";
            const heading = document.createElement("input"); heading.id = headingId; heading.className = "form-control mb-3"; heading.maxLength = 300; heading.value = section.heading || ""; heading.dataset.sectionHeading = ""; heading.required = true;
            const bodyLabel = document.createElement("label"); bodyLabel.className = "form-label mb-1"; bodyLabel.htmlFor = bodyId; bodyLabel.textContent = "متن بخش";
            const body = document.createElement("textarea"); body.id = bodyId; body.className = "form-control mb-3"; body.rows = 5; body.maxLength = 20000; body.value = section.body || ""; body.dataset.sectionBody = ""; body.dataset.richEditor = ""; body.required = true;
            card.append(legend, key, titleLabel, heading, bodyLabel, body); container.append(card);
        });
        renumberEditorSections(container, "[data-service-section]", "[data-section-actions]");
    }
    function renderMagazineSections(container, sections) {
        container.replaceChildren();
        sections.forEach((section, index) => {
            const card = document.createElement("fieldset"); card.className = "admin-content-section-card p-3 mb-3"; card.dataset.magSection = "";
            const legend = document.createElement("legend"); legend.className = "float-none w-auto mb-3 fs-6 fw-semibold"; legend.textContent = `بخش ${index + 1}`;
            const headingId = `mag-section-heading-${index + 1}`, bodyId = `mag-section-body-${index + 1}`;
            const headingLabel = document.createElement("label"); headingLabel.className = "form-label mb-1"; headingLabel.htmlFor = headingId; headingLabel.textContent = "عنوان بخش";
            const heading = document.createElement("input"); heading.id = headingId; heading.className = "form-control mb-3"; heading.maxLength = 300; heading.value = section.heading || ""; heading.required = true; heading.dataset.magSectionHeading = "";
            const bodyLabel = document.createElement("label"); bodyLabel.className = "form-label mb-1"; bodyLabel.htmlFor = bodyId; bodyLabel.textContent = "متن بخش";
            const body = document.createElement("textarea"); body.id = bodyId; body.className = "form-control mb-3"; body.rows = 5; body.value = section.body || ""; body.required = true; body.dataset.magSectionBody = ""; body.dataset.richEditor = "";
            const actions = document.createElement("div"); actions.className = "d-flex flex-wrap gap-2 border-top pt-3 admin-content-section-card__actions";
            const up = document.createElement("button"); up.type = "button"; up.className = "btn btn-default btn-sm"; up.dataset.magSectionMove = "up"; up.textContent = "بالا";
            const down = document.createElement("button"); down.type = "button"; down.className = "btn btn-default btn-sm"; down.dataset.magSectionMove = "down"; down.textContent = "پایین";
            const remove = document.createElement("button"); remove.type = "button"; remove.className = "btn btn-danger btn-sm"; remove.dataset.magSectionRemove = ""; remove.textContent = "حذف بخش";
            actions.append(up, down, remove); card.append(legend, headingLabel, heading, bodyLabel, body, actions); container.append(card);
        });
        renumberEditorSections(container, "[data-mag-section]", ".admin-content-section-card__actions");
    }
    document.addEventListener("click", event => {
        const manageAccessories = event.target.closest("[data-product-accessories]");
        if (manageAccessories) {
            const page = manageAccessories.closest('[data-admin-section="products"]');
            const product = page?.__adminRows?.[Number(manageAccessories.dataset.productAccessories)];
            const manager = document.querySelector("[data-product-accessories-manager]");
            if (!product || !manager || manageAccessories.disabled) return;
            accessoryProductId = Number(product.id); productAccessories = [];
            manager.querySelector("[data-product-accessories-name]").textContent = `${product.name} · ${product.code || ""}`;
            editProductAccessory(); window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("product-accessories-modal")).show();
            void loadProductAccessories(); return;
        }
        const editAccessory = event.target.closest("[data-product-accessory-edit]");
        if (editAccessory) { const item = productAccessories[Number(editAccessory.dataset.productAccessoryEdit)]; if (item) editProductAccessory(item); return; }
        if (event.target.closest("[data-product-accessory-reset]")) { editProductAccessory(); return; }
        const productSectionButton = event.target.closest("[data-product-section-switch]");
        if (productSectionButton) {
            const selectedSection = productSectionButton.dataset.productSectionSwitch;
            document.querySelectorAll("[data-product-section-switch]").forEach(button => {
                const selected = button.dataset.productSectionSwitch === selectedSection;
                button.classList.toggle("active", selected);
                button.setAttribute("aria-pressed", String(selected));
            });
            document.querySelectorAll("[data-product-section]").forEach(section => {
                section.hidden = section.dataset.productSection !== selectedSection;
            });
            const table = document.querySelector(`#${selectedSection === "drafts" ? "product-drafts-section" : "published-products-section"} [data-admin-datatable]`);
            if (table) { ui.refreshDataTable(table); ui.getDataTable?.(table)?.columns?.adjust?.(); }
            return;
        }
        const magazineAdd = event.target.closest("[data-mag-section-add]");
        if (magazineAdd) {
            const form = magazineAdd.closest("[data-mag-editor]"), container = form.querySelector("[data-mag-sections]"), sections = [...container.querySelectorAll("[data-mag-section]")].map(row => ({ heading: row.querySelector("[data-mag-section-heading]").value, body: window.AdminRichEditor?.getValue(row.querySelector("[data-mag-section-body]")) ?? row.querySelector("[data-mag-section-body]").value }));
            sections.push({ heading: "", body: "" }); renderMagazineSections(container, sections); container.lastElementChild?.querySelector("[data-mag-section-heading]")?.focus(); return;
        }
        const magazineRemove = event.target.closest("[data-mag-section-remove]");
        if (magazineRemove) { const container = magazineRemove.closest("[data-mag-sections]"); magazineRemove.closest("[data-mag-section]")?.remove(); renumberEditorSections(container, "[data-mag-section]", ".admin-content-section-card__actions"); return; }
        const magazineMove = event.target.closest("[data-mag-section-move]");
        if (magazineMove) {
            const card = magazineMove.closest("[data-mag-section]"), parent = card.parentElement;
            if (magazineMove.dataset.magSectionMove === "up" && card.previousElementSibling) parent.insertBefore(card, card.previousElementSibling);
            if (magazineMove.dataset.magSectionMove === "down" && card.nextElementSibling) parent.insertBefore(card.nextElementSibling, card);
            renumberEditorSections(parent, "[data-mag-section]", ".admin-content-section-card__actions");
            return;
        }
    });
    document.addEventListener("change", async event => {
        const filter = event.target.closest("[data-service-page-filter]"); if (!filter) return;
        const root = filter.closest("[data-service-pages]");
        root.__servicePageSelectedKey = filter.value; root.__servicePageDetail = null;
        renderServicePageRows(root);
        if (filter.value) {
            const key = filter.value, statusNode = root.querySelector("[data-service-page-status]"); statusNode.textContent = "در حال دریافت ردیف‌های محتوا…";
            try { root.__servicePageDetail = await ui.getJson(`${root.dataset.api}/${encodeURIComponent(key)}`); if (filter.value === key) renderServicePageRows(root, key); }
            catch (error) { statusNode.textContent = error.message || "دریافت ردیف‌های محتوا ناموفق بود."; }
        }
    });
    document.addEventListener("submit", event => {
        const form = event.target.closest("[data-service-page-editor]"); if (!form) return;
        event.preventDefault(); const root = document.querySelector("[data-service-pages]"), button = form.querySelector('[type="submit"]');
        const pageKey = form.elements.pageKey.value;
        const current = form.__servicePageDetail;
        if (!root || !current || form.dataset.servicePageContextKey !== pageKey) { ui.notify("اطلاعات صفحه تازه‌سازی نشده است؛ صفحه را دوباره باز کنید.", "danger"); return; }
        let sections = [...(current.sections || [])];
        if (form.dataset.servicePageEditMode === "section") {
            const row = form.querySelector("[data-service-section]"), sectionKey = form.dataset.serviceEditSectionKey;
            if (!row || !sectionKey) { ui.notify("ردیف انتخاب‌شده برای ویرایش پیدا نشد.", "danger"); return; }
            const edited = { sectionKey, heading: row.querySelector("[data-section-heading]").value.trim(), body: (window.AdminRichEditor?.getValue(row.querySelector("[data-section-body]")) ?? row.querySelector("[data-section-body]").value).trim() };
            sections = sections.map(section => section.sectionKey === sectionKey ? { ...section, ...edited } : section);
        } else {
            sections = [...form.querySelectorAll("[data-service-section]")].map(row => {
                const sectionKey = row.querySelector("[data-section-key]").value, section = sections.find(item => item.sectionKey === sectionKey);
                return { ...section, sectionKey, heading: row.querySelector("[data-section-heading]").value.trim(), body: (window.AdminRichEditor?.getValue(row.querySelector("[data-section-body]")) ?? row.querySelector("[data-section-body]").value).trim() };
            });
        }
        const body = { title: form.elements.title.value, description: form.elements.description.value, isPublished: form.elements.isPublished.checked, sections };
        const token = form.querySelector('[name="__RequestVerificationToken"]')?.value || ""; button.disabled = true;
        void ui.getJson(`${root.dataset.api}/${encodeURIComponent(pageKey)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
            .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("service-page-editor-modal"))?.hide(); return loadServicePages(root.querySelector("[data-service-page-filter]").value); })
            .catch(error => ui.notify(error.message || "ذخیرهٔ صفحه ناموفق بود.", "danger")).finally(() => { button.disabled = false; });
    });
    document.addEventListener("click", async event => {
        const button = event.target.closest("[data-service-section-create], [data-service-section-save], [data-service-section-cancel], [data-service-section-delete], [data-service-section-reorder], [data-service-section-edit], [data-service-page-edit], [data-mag-create], [data-mag-action]"); if (!button) return;
        if (button.hasAttribute("data-service-section-create")) {
            const root = button.closest("[data-service-pages]"); if (!root?.__servicePageSelectedKey || !root.__servicePageDetail) return;
            if (root.querySelector("[data-service-new-section]")) { root.querySelector("[data-service-new-heading]")?.focus(); return; }
            ui.destroyDataTable(root.querySelector("[data-admin-datatable]")); renderNewServiceSectionRow(root); ui.refreshDataTable(root.querySelector("[data-admin-datatable]")); return;
        }
        if (button.hasAttribute("data-service-section-cancel")) {
            const root = button.closest("[data-service-pages]"); root?.querySelector("[data-service-new-section]")?.remove(); if (root) ui.refreshDataTable(root.querySelector("[data-admin-datatable]")); return;
        }
        if (button.hasAttribute("data-service-section-save")) {
            const root = button.closest("[data-service-pages]"), row = button.closest("[data-service-new-section]"), page = root?.__servicePageDetail, key = root?.__servicePageSelectedKey;
            const heading = row?.querySelector("[data-service-new-heading]")?.value.trim() || "", bodyText = row?.querySelector("[data-service-new-body]")?.value.trim() || "";
            if (!root || !page || !key || !heading || !bodyText) { ui.notify("عنوان و متن ردیف محتوا را وارد کنید.", "danger"); return; }
            if ((page.sections || []).length >= 50) { ui.notify("هر صفحه حداکثر ۵۰ ردیف محتوا می‌تواند داشته باشد.", "danger"); return; }
            const form = document.querySelector("[data-service-page-editor]"), token = form?.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const sections = [...(page.sections || []), { sectionKey: `section-${Date.now().toString(36)}`, heading, body: bodyText, isPublished: true }];
            button.disabled = true;
            try {
                const result = await ui.getJson(`${root.dataset.api}/${encodeURIComponent(key)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify({ title: page.title, description: page.description || "", isPublished: page.isPublished, sections }) });
                ui.notify(result.message || "ردیف محتوا ذخیره شد.", "success"); await loadServicePages(key);
            } catch (error) { ui.notify(error.message || "ذخیرهٔ ردیف محتوا ناموفق بود.", "danger"); button.disabled = false; }
            return;
        }
        if (button.hasAttribute("data-service-section-delete")) {
            const root = button.closest("[data-service-pages]"), key = button.dataset.servicePageKey, page = root?.__servicePageDetail;
            if (!root || !page || !key || button.disabled) return;
            const sections = (page.sections || []).filter(section => section.sectionKey !== button.dataset.serviceSectionDelete);
            if (sections.length === (page.sections || []).length) return;
            if (!sections.length) { ui.notify("هر صفحه باید دست‌کم یک ردیف محتوا داشته باشد.", "danger"); return; }
            const form = document.querySelector("[data-service-page-editor]"), token = form?.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            button.disabled = true;
            try {
                const result = await ui.getJson(`${root.dataset.api}/${encodeURIComponent(key)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify({ title: page.title, description: page.description || "", isPublished: page.isPublished, sections }) });
                ui.notify(result.message || "ردیف محتوا حذف شد.", "success"); await loadServicePages(key);
            } catch (error) { ui.notify(error.message || "حذف ردیف محتوا ناموفق بود.", "danger"); button.disabled = false; }
            return;
        }
        if (button.hasAttribute("data-service-section-reorder")) {
            const root = button.closest("[data-service-pages]"), key = button.dataset.servicePageKey, page = root?.__servicePageDetail;
            if (!root || !page || !key || button.disabled) return;
            const sections = [...(page.sections || [])], from = sections.findIndex(section => section.sectionKey === button.dataset.serviceSectionKey);
            const to = from + (button.dataset.serviceSectionReorder === "up" ? -1 : 1);
            if (from < 0 || to < 0 || to >= sections.length) return;
            [sections[from], sections[to]] = [sections[to], sections[from]];
            button.disabled = true;
            const form = document.querySelector("[data-service-page-editor]"), token = form?.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            try {
                const result = await ui.getJson(`${root.dataset.api}/${encodeURIComponent(key)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify({ title: page.title, description: page.description || "", isPublished: page.isPublished, sections }) });
                ui.notify(result.message || "ترتیب ردیف‌ها ذخیره شد.", "success"); await loadServicePages(key);
            } catch (error) { ui.notify(error.message || "تغییر ترتیب ناموفق بود.", "danger"); button.disabled = false; }
            return;
        }
        if (button.hasAttribute("data-service-page-edit") || button.hasAttribute("data-service-section-edit")) {
            const root = document.querySelector("[data-service-pages]"), form = document.querySelector("[data-service-page-editor]"), key = button.dataset.servicePageEdit || button.dataset.servicePageKey, sectionKey = button.dataset.serviceSectionEdit;
            if (!root || !form || button.disabled) return;
            button.disabled = true;
            try {
                const page = await ui.getJson(`${root.dataset.api}/${encodeURIComponent(key)}`);
                const sections = sectionKey ? (page.sections || []).filter(section => section.sectionKey === sectionKey) : (page.sections || []);
                if (sectionKey && !sections.length) { ui.notify("ردیف انتخاب‌شده برای ویرایش پیدا نشد.", "danger"); return; }
                form.reset(); form.elements.pageKey.value = key; form.elements.title.value = page.title;
                form.elements.description.value = page.description || ""; form.elements.isPublished.checked = page.isPublished;
                form.__servicePageDetail = page; form.dataset.servicePageContextKey = key; form.dataset.servicePageEditMode = sectionKey ? "section" : "page"; form.dataset.serviceEditSectionKey = sectionKey || "";
                renderServiceSections(form.querySelector("[data-service-sections]"), sections);
                const modal = document.getElementById("service-page-editor-modal");
                modal.querySelector("[data-service-page-editor-title]").textContent = `ویرایش ${servicePageLabels[key] || "صفحهٔ خدماتی"}`;
                modal.querySelector("[data-service-page-editor-hint]").textContent = `${root.__servicePageRows.find(item => item.pageKey === key)?.routePath || ""} · ${ui.formatNumber((page.sections || []).length)} بخش`;
                window.bootstrap?.Modal?.getOrCreateInstance(modal).show();
            } catch (error) { ui.notify(error.message || "دریافت متن صفحه ناموفق بود.", "danger"); }
            finally { button.disabled = false; }
            return;
        }
        const form = document.querySelector("[data-mag-editor]");
        if (button.dataset.magAction === "image") {
            const mediaForm = document.querySelector("[data-article-image-form]");
            if (!mediaForm) return;
            mediaForm.reset(); mediaForm.elements.articleKey.value = button.dataset.articleKey || "";
            mediaForm.querySelector("[data-article-image-name]").textContent = button.dataset.articleTitle || "";
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("article-image-modal")).show();
            return;
        }
        if (button.hasAttribute("data-mag-create")) { form.reset(); form.elements.id.value = ""; for (const name of ["lead", "conclusion"]) window.AdminRichEditor?.setValue(form.elements[name], ""); renderMagazineSections(form.querySelector("[data-mag-sections]"), []); window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("mag-editor-modal")).show(); return; }
        if (button.dataset.magAction === "delete") {

            const token = document.querySelector("[data-mag-editor] [name=__RequestVerificationToken]")?.value || "";
            try { const result = await ui.getJson(`/api/admin/store/magazine/${button.dataset.id}`, { method: "DELETE", headers: { RequestVerificationToken: token } }); ui.notify(result.message, "success"); await loadMagazine(); }
            catch (error) { ui.notify(error.message || "حذف مقاله ناموفق بود.", "danger"); } return;
        }
        try {
            const item = await ui.getJson(`/api/admin/store/magazine/${button.dataset.id}`); form.reset(); form.elements.id.value = button.dataset.id;
            for (const name of ["articleKey","title","category","summary","author","kicker","branch","topic","area","heroImagePath","contentImagePath","readTimeMinutes","readTimeText"]) form.elements[name].value = item[name] || "";
            for (const name of ["lead", "conclusion"]) window.AdminRichEditor?.setValue(form.elements[name], item[name] || "");
            renderMagazineSections(form.querySelector("[data-mag-sections]"), item.sections || []); form.elements.isPublished.checked = item.isPublished;
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("mag-editor-modal")).show();
        } catch (error) { ui.notify(error.message || "دریافت مقاله ناموفق بود.", "danger"); }
    });
    document.addEventListener("submit", event => {
        const referenceForm = event.target.closest("[data-mag-reference-form]");
        if (referenceForm) {
            event.preventDefault(); const page = referenceForm.closest("[data-magazine-admin]"), kind = page.__magReferenceKind || "categories", [apiKind] = magazineReferenceKinds[kind], token = referenceForm.querySelector('[name="__RequestVerificationToken"]')?.value || "", value = referenceForm.elements.value.value.trim(), articleId = Number(referenceForm.elements.articleId.value);
            if (!value || !articleId) return;
            void ui.getJson(`${page.dataset.api}/references/${apiKind}`, { method: "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify({ value, articleId }) })
                .then(result => { ui.notify(result.message, "success"); referenceForm.reset(); return loadMagazine(); })
                .catch(error => ui.notify(error.message || "ثبت مقدار مرجع ناموفق بود.", "danger"));
            return;
        }
        const form = event.target.closest("[data-mag-editor]"); if (!form) return;
        event.preventDefault(); const button = form.querySelector('[type="submit"]'); if (button.disabled) return;
        const sectionRows = [...form.querySelectorAll("[data-mag-section]")];
        const sections = sectionRows.map(row => ({ heading: row.querySelector("[data-mag-section-heading]").value.trim(), body: (window.AdminRichEditor?.getValue(row.querySelector("[data-mag-section-body]")) ?? row.querySelector("[data-mag-section-body]").value).trim() }));
        if (sections.some(section => !section.heading || !section.body)) { ui.notify("عنوان و متن همهٔ بخش‌های مقاله را تکمیل کنید.", "danger"); return; }
        const body = {}; for (const name of ["articleKey","title","category","summary","author","kicker","branch","topic","area","heroImagePath","contentImagePath","readTimeText"]) body[name] = form.elements[name].value;
        for (const name of ["lead", "conclusion"]) body[name] = window.AdminRichEditor?.getValue(form.elements[name]) ?? form.elements[name].value;
        body.readTimeMinutes = form.elements.readTimeMinutes.value ? Number(form.elements.readTimeMinutes.value) : null; body.isPublished = form.elements.isPublished.checked; body.sections = sections;
        button.disabled = true; const id = form.elements.id.value, token = form.querySelector('[name="__RequestVerificationToken"]')?.value || "";
        void ui.getJson(`/api/admin/store/magazine${id ? `/${id}` : ""}`, { method: id ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
            .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("mag-editor-modal"))?.hide(); return loadMagazine(); })
            .catch(error => ui.notify(error.message || "ذخیره مقاله ناموفق بود.", "danger")).finally(() => { button.disabled = false; });
    });
    document.addEventListener("click", async event => {
        const tab = event.target.closest("[data-mag-reference-kind]");
        if (tab) { const page = tab.closest("[data-magazine-admin]"); page.__magReferenceKind = tab.dataset.magReferenceKind; renderMagazineReferences(page); return; }
        const remove = event.target.closest("[data-mag-reference-delete]");
        if (!remove) return;
        const page = remove.closest("[data-magazine-admin]"), [apiKind] = magazineReferenceKinds[remove.dataset.magReferenceDeleteKind], token = document.querySelector("[data-mag-editor] [name=__RequestVerificationToken]")?.value || "";
        if (!await ui.confirm("این مقدار از مرجع حذف شود؟")) return;
        remove.disabled = true;
        try { const result = await ui.getJson(`${page.dataset.api}/references/${apiKind}/${encodeURIComponent(remove.dataset.magReferenceDelete)}`, { method: "DELETE", headers: { RequestVerificationToken: token } }); ui.notify(result.message, "success"); await loadMagazine(); }
        catch (error) { ui.notify(error.message || "حذف مقدار مرجع ناموفق بود.", "danger"); remove.disabled = false; }
    });

    function refresh(page, announce = true) {
        if (page.dataset.adminPage === "catalog") return loadCatalog(page, Number(page.dataset.adminPageNumber || "1"), announce);
        if (page.dataset.adminPage === "warehouses") return loadWarehouses(page, announce);
        if (page.dataset.adminPage === "stock") return loadStock(page, Number(page.dataset.adminPageNumber || "1"), announce);
        if (page.dataset.adminPage === "customers") return loadCustomers(page, Number(page.dataset.adminPageNumber || "1"), announce);
        if (page.dataset.adminPage === "orders") return loadOrders(page, Number(page.dataset.adminPageNumber || "1"), announce);
    }

    async function loadProductDetails(page) {
        const status = page.querySelector("[data-product-details-status]");
        const body = page.querySelector("[data-product-details-record]");
        try {
            const product = await ui.getJson(`/api/admin/store/catalog/products/${encodeURIComponent(page.dataset.productId)}/details`);
            if (!page.isConnected) return;
            const parseJson = value => {
                if (!value || typeof value !== "string") return value || null;
                try { return JSON.parse(value); } catch { return value; }
            };
            const variants = (product.variants || []).map(variant => ({ ...variant, attributes: variant.attributes || [] }));
            const media = product.media ? { ...product.media, imageList: parseJson(product.media.imageList), videoList: parseJson(product.media.videoList) } : null;
            const record = { ...product, variants, media };
            for (const key of ["accessories", "unitHistory", "attributeDefinitions", "salesOffers", "currentPlanPrices", "priceHistory"])
                if (record[key] == null) delete record[key];
            ui.renderRecord(body, record, {
                layout: "product", accordion: true,
                groups: [
                    { title: "مشخصات کالا", keys: ["name", "englishName", "code", "productKey", "brandName", "categoryName", "unitName", "slug", "badge"] },
                    { title: "واحدهای فرعی و ضرایب تبدیل", keys: ["secondaryUnits"] },
                    { title: "قیمت و شرایط خرید", keys: ["priceAmount", "discountPercent"] },
                    { title: "وضعیت و زمان", keys: ["isStoreEnabled", "isWarehouseEnabled", "createdAtUtc", "updatedAtUtc"] },
                    { title: "تنوع‌های کالا", keys: ["variants"] },
                    { title: "ویژگی‌ها و مقادیر قابل انتخاب", keys: ["attributeDefinitions"] },
                    { title: "متعلقات و خدمات", keys: ["accessories"] },
                    { title: "پیشنهادهای طرح فروش", keys: ["salesOffers"] },
                    { title: "قیمت‌های جاری طرح‌های فروش", keys: ["currentPlanPrices"] },
                    { title: "تاریخچهٔ قیمت (۲۰۰ مورد اخیر)", keys: ["priceHistory"] },
                    { title: "تاریخچهٔ واحدهای غیرفعال", keys: ["unitHistory"] },
                    { title: "موجودی انبار و طرح فروش", keys: ["stockByWarehouseAndPlan"] },
                    { title: "مشخصات فنی", keys: ["specifications"] },
                    { title: "مزیت‌های کالا", keys: ["benefits"] },
                    { title: "رسانه و تصاویر", keys: ["media"] },
                    { title: "فایل‌های کالا", keys: ["documents"] },
                    { title: "شناسه‌های سیستمی", keys: ["id", "idBrand", "idCategory", "idBaseUnit"] }
                ]
            });
            status.textContent = "";
        } catch (error) {
            if (!page.isConnected) return;
            status.textContent = error.message || "دریافت جزئیات کالا ناموفق بود.";
            status.classList.add("text-danger");
        }
    }

    function updatePurchaseLimitBulk(page) {
        const button = page.querySelector("[data-purchase-limits-bulk]");
        if (button) button.disabled = !page.__purchaseLimitRows?.some(item => item.min.value !== item.originalMin || item.max.value !== item.originalMax);
        page.querySelectorAll("[data-purchase-limits-zero]").forEach(button => { button.disabled = !page.__purchaseLimitRows?.length; });
    }

    async function loadPurchaseLimits(page) {
        const form = page.querySelector("[data-admin-filter]");
        const query = new URLSearchParams({ all: "true" });
        const search = queryValue(form, "q"), plan = queryValue(form, "salesPlanId");
        if (search) query.set("q", search);
        if (plan) query.set("salesPlanId", plan);
        for (const productId of new FormData(form).getAll("productId")) if (productId) query.append("productId", String(productId));
        const controller = beginRequest(page);
        status(page, "در حال دریافت کالاها…");
        try {
            const result = await ui.getJson(`/api/admin/store/catalog/purchase-limits?${query}`, { signal: controller.signal });
            if (!page.isConnected || requests.get(page) !== controller) return;
            const body = page.querySelector("[data-purchase-limits-rows]"); body.replaceChildren();
            page.__purchaseLimitRows = [];
            const expandedProducts = page.__purchaseLimitExpanded ||= new Set();
            let productId = null, groupRows = [];
            for (const item of result.items || []) {
                const key = String(item.productId);
                if (key !== productId) {
                    productId = key; groupRows = [];
                    const heading = document.createElement("tr"), cell = document.createElement("th");
                    heading.className = "admin-datatable-group"; cell.colSpan = 6; cell.scope = "rowgroup";
                    const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "admin-datatable-group-toggle";
                    toggle.textContent = `کالا: ${item.nameFa} (کد: ${item.productKey})`; toggle.setAttribute("aria-expanded", String(expandedProducts.has(key)));
                    const rows = groupRows;
                    toggle.addEventListener("click", () => {
                        const expanded = toggle.getAttribute("aria-expanded") !== "true";
                        toggle.setAttribute("aria-expanded", String(expanded));
                        if (expanded) expandedProducts.add(key); else expandedProducts.delete(key);
                        rows.forEach(row => { row.hidden = !expanded; });
                    });
                    cell.append(toggle); heading.append(cell); body.append(heading);
                }
                const row = document.createElement("tr");
                row.hidden = !expandedProducts.has(key); groupRows.push(row);
                const variant = document.createElement("td"); variant.textContent = item.variantName || "بدون تنوع"; row.append(variant);
                const plans = document.createElement("td"); plans.textContent = item.plans?.length ? item.plans.join("، ") : "—"; row.append(plans);
                const stock = document.createElement("td"); stock.textContent = item.stockQuantity == null ? "—" : ui.formatNumber(item.stockQuantity); row.append(stock);
                const inputs = [];
                for (const [name, value] of [["minimumRemainingQuantity", item.minimumRemainingQuantity], ["maxPurchaseQuantity", item.maxPurchaseQuantity]]) {
                    const cell = document.createElement("td"), input = document.createElement("input"); input.type = "number"; input.min = "0"; input.max = "2147483647"; input.step = "1"; input.required = true; input.className = "form-control"; input.name = name; input.value = String(value); input.setAttribute("aria-label", `${name === "minimumRemainingQuantity" ? "کف موجودی فروش" : "حداکثر در سبد"} ${item.nameFa}`); cell.append(input); row.append(cell);
                    inputs.push(input); input.addEventListener("input", () => updatePurchaseLimitBulk(page));
                }
                const entry = { id: item.id, min: inputs[0], max: inputs[1], originalMin: inputs[0].value, originalMax: inputs[1].value }; page.__purchaseLimitRows.push(entry); row.__purchaseLimitEntry = entry;
                const actions = document.createElement("td"), button = document.createElement("button"); button.type = "button"; button.className = "btn btn-primary btn-sm"; button.textContent = "ذخیره"; button.dataset.purchaseLimitsSave = String(item.id); actions.append(button); row.prepend(actions); body.append(row);
            }
            updatePurchaseLimitBulk(page);
            status(page, result.items?.length ? "" : "کالایی پیدا نشد.");
        } catch (error) { if (error.name !== "AbortError" && requests.get(page) === controller) status(page, error.message || "دریافت کالاها ناموفق بود.", true); }
        finally { finishRequest(page, controller); }
    }

    async function loadPurchaseLimitPlans(page) {
        const select = page.querySelector("[data-purchase-limits-plans]");
        if (!select) return;
        try {
            const plans = await ui.getJson("/api/admin/store/catalog/purchase-limits/plans");
            if (!page.isConnected) return;
            for (const plan of plans) select.add(new Option(plan.name, String(plan.id)));
            const regular = plans.find(plan => plan.isRegular);
            if (regular) select.value = String(regular.id);
            window.jQuery?.(select).trigger("change.select2");
        } catch (error) { if (page.isConnected) ui.notify(error.message || "دریافت طرح‌های فروش ناموفق بود.", "danger"); }
    }

    function initialize(root = document) {
        root.querySelectorAll("[data-media-library]").forEach(page => {
            if (page.dataset.mediaLibraryInitialized === "true") return;
            page.dataset.mediaLibraryInitialized = "true";
            void loadMediaLibrary(page);
        });
        const pages = root.querySelectorAll("[data-admin-page]");
        pages.forEach(page => {
            if (page.dataset.adminInitialized === "true") return;
            page.dataset.adminInitialized = "true";
            if (page.dataset.adminPage === "catalog") {
                if (page.dataset.adminSection === "products") void loadCatalogBrandOptions();
                if (page.dataset.catalogFeatureOnly === "true") void loadCatalogFeatureManager(page);
                else {
                    void loadCatalog(page, 1, false);
                    if (page.dataset.adminSection === "attributes") void loadCatalogFeatureManager(page);
                }
            }
            else if (page.dataset.adminPage === "product-details") void loadProductDetails(page);
            else if (page.dataset.adminPage === "warehouses") void loadWarehouses(page, false);
            else if (page.dataset.adminPage === "stock") void loadStock(page, 1, false);
            else if (page.dataset.adminPage === "purchase-limits") { void loadPurchaseLimitPlans(page).then(() => loadPurchaseLimits(page)); }
            else if (page.dataset.adminPage === "orders") void loadOrders(page, 1, false);
            else if (page.dataset.adminPage === "customers") void loadCustomers(page, 1, false);
            else if (page.dataset.adminPage === "faq") void loadFaq(page);
            else if (page.dataset.adminPage === "content-magazine") void loadMagazine();
            else if (page.dataset.adminPage === "content-pages") void loadServicePages();
            else if (page.dataset.adminPage === "product-drafts") void loadProductDrafts(page);
        });
    }

    document.addEventListener("change", event => {
        const brandFilter = event.target.closest("[data-catalog-brand-filter]");
        if (!brandFilter) return;
        const page = brandFilter.closest("[data-admin-page]");
        if (page?.dataset.adminPage === "catalog") void loadCatalog(page, 1);
        else if (page?.dataset.adminPage === "product-drafts") void loadProductDrafts(page, 1);
    });

    document.addEventListener("click", event => {
        const zeroLimits = event.target.closest("[data-purchase-limits-zero]");
        if (zeroLimits) {
            const page = zeroLimits.closest('[data-admin-page="purchase-limits"]');
            const field = zeroLimits.dataset.purchaseLimitsZero;
            if (field !== "min" && field !== "max") return;
            for (const item of page.__purchaseLimitRows || []) item[field].value = "0";
            updatePurchaseLimitBulk(page);
            return;
        }
        const bulkLimits = event.target.closest("[data-purchase-limits-bulk]");
        if (bulkLimits) {
            const page = bulkLimits.closest('[data-admin-page="purchase-limits"]');
            const changed = (page.__purchaseLimitRows || []).filter(item => item.min.value !== item.originalMin || item.max.value !== item.originalMax);
            if (!changed.length) return;
            if (changed.some(item => !item.min.validity.valid || !item.max.validity.valid)) { ui.notify("مقادیر واردشده معتبر نیست.", "danger"); return; }
            const changes = changed.map(item => ({ id: item.id, minimumRemainingQuantity: Number(item.min.value), maxPurchaseQuantity: Number(item.max.value) }));
            void (async () => {
                if (!await ui.confirm(`تغییر محدودیت ${changes.length.toLocaleString("fa-IR")} قلم ذخیره شود؟`)) return;
                bulkLimits.disabled = true;
                try {
                    const token = page.querySelector('[name="__RequestVerificationToken"]').value;
                    const result = await ui.getJson("/api/admin/store/catalog/purchase-limits/bulk", { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(changes) });
                    changed.forEach((item, index) => { item.originalMin = String(changes[index].minimumRemainingQuantity); item.originalMax = String(changes[index].maxPurchaseQuantity); });
                    ui.notify(result.message, "success");
                } catch (error) { ui.notify(error.message || "ذخیرهٔ گروهی ناموفق بود.", "danger"); }
                finally { updatePurchaseLimitBulk(page); }
            })();
            return;
        }
        const saveLimit = event.target.closest("[data-purchase-limits-save]");
        if (saveLimit) {
            const page = saveLimit.closest('[data-admin-page="purchase-limits"]'), row = saveLimit.closest("tr");
            const min = row.querySelector('[name="minimumRemainingQuantity"]'), max = row.querySelector('[name="maxPurchaseQuantity"]');
            if (!min.reportValidity() || !max.reportValidity()) { ui.notify("مقادیر واردشده معتبر نیست.", "danger"); return; }
            const token = page.querySelector('[name="__RequestVerificationToken"]').value;
            saveLimit.disabled = true;
            const values = { minimumRemainingQuantity: Number(min.value), maxPurchaseQuantity: Number(max.value) };
            void ui.getJson(`/api/admin/store/catalog/purchase-limits/${encodeURIComponent(saveLimit.dataset.purchaseLimitsSave)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(values) }).then(result => { row.__purchaseLimitEntry.originalMin = String(values.minimumRemainingQuantity); row.__purchaseLimitEntry.originalMax = String(values.maxPurchaseQuantity); updatePurchaseLimitBulk(page); ui.notify(result.message, "success"); }).catch(error => ui.notify(error.message || "ذخیره ناموفق بود.", "danger")).finally(() => { saveLimit.disabled = false; });
            return;
        }
        const manager = event.target.closest("[data-catalog-feature-manager]");
        const openFeatureCreate = event.target.closest("[data-reference-feature-open]");
        if (openFeatureCreate && manager) {
            const form = manager.querySelector("[data-reference-feature-create]");
            const kind = Number(openFeatureCreate.dataset.referenceFeatureOpen);
            if (!form || ![1, 2].includes(kind)) return;
            form.reset(); form.elements.kind.value = String(kind);
            manager.querySelector("[data-reference-feature-create-title]").textContent = `افزودن ویژگی ${kind === 1 ? "به تنوع قیمتی" : "نمایشی"}`;
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("reference-feature-create-modal")).show();
            return;
        }
        const refreshFeatures = event.target.closest("[data-feature-manager-refresh]");
        if (refreshFeatures) { const page = refreshFeatures.closest("[data-admin-page]"); if (page) void loadCatalogFeatureManager(page); return; }
        const editFeatureIcon = event.target.closest("[data-reference-edit-icon]");
        if (editFeatureIcon && manager) {
            const form = manager.querySelector("[data-reference-feature-icon]");
            form.elements.featureId.value = editFeatureIcon.dataset.referenceEditIcon; form.elements.iconClass.value = editFeatureIcon.dataset.iconClass;
            form.elements.filterColumns.value = editFeatureIcon.dataset.filterColumns;
            form.querySelector("[data-reference-filter-columns]").hidden = editFeatureIcon.dataset.featureKind !== "2";
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("reference-feature-icon-modal")).show();
            return;
        }
        const deleteFeature = event.target.closest("[data-reference-delete-feature]");
        const deleteValue = event.target.closest("[data-reference-delete-value]");
        if (deleteFeature || deleteValue) {
            if (!manager) return;
            const button = deleteFeature || deleteValue;
            const featureId = deleteFeature?.dataset.referenceDeleteFeature || deleteValue.dataset.referenceFeatureId;
            const valueId = deleteValue?.dataset.referenceDeleteValue;
            const token = manager.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const url = `/api/admin/store/catalog-features/${encodeURIComponent(featureId)}${valueId ? `/values/${encodeURIComponent(valueId)}` : ""}`;
            button.disabled = true;
            void ui.getJson(url, { method: "DELETE", headers: { RequestVerificationToken: token } })
                .then(result => { ui.notify(result.message, "success"); return loadCatalogFeatureManager(manager.closest("[data-admin-page]")); })
                .catch(error => ui.notify(error.message || "Ø­Ø°Ù ÙˆÛŒÚ˜Ú¯ÛŒ Ù†Ø§Ù…ÙˆÙÙ‚ Ø¨ÙˆØ¯.", "danger"))
                .finally(() => { if (button.isConnected) button.disabled = false; });
            return;
        }
        const renameFeature = event.target.closest("[data-reference-rename-feature]");
        const renameValue = event.target.closest("[data-reference-rename-value]");
        if (renameFeature || renameValue) {
            if (!manager) return;
            const button = renameFeature || renameValue;
            const name = window.prompt("نام جدید را وارد کنید:", button.dataset.currentName || "");
            if (name === null || !name.trim()) return;
            const featureId = renameFeature?.dataset.referenceRenameFeature || renameValue?.dataset.referenceFeatureId;
            const valueId = renameValue?.dataset.referenceRenameValue;
            const suffix = valueId ? `/${encodeURIComponent(valueId)}` : "";
            const token = manager.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            button.disabled = true;
            void ui.getJson(`/api/admin/store/catalog-features/${encodeURIComponent(featureId)}${suffix}`, {
                method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify({ name: name.trim() })
            }).then(() => loadCatalogFeatureManager(manager.closest("[data-admin-page]")))
                .catch(error => ui.notify(error.message || "تغییر نام ناموفق بود.", "danger"))
                .finally(() => { button.disabled = false; });
            return;
        }
        const addUnitConversion = event.target.closest("[data-add-unit-conversion]");
        if (addUnitConversion) {
            const form = document.querySelector(addUnitConversion.dataset.addUnitConversion === "edit" ? "[data-product-editor]" : "[data-product-create-form]");
            if (form) appendProductUnitConversionRow(form);
            return;
        }
        const removeUnitConversion = event.target.closest("[data-remove-unit-conversion]");
        if (removeUnitConversion) {
            const form = removeUnitConversion.closest("form");
            removeUnitConversion.closest("[data-unit-conversion-row]")?.remove();
            if (form) updateProductUnitConversionOptions(form);
            return;
        }
        const categoryEdit = event.target.closest("[data-category-edit], [data-category-create]");
        if (categoryEdit) {
            const page = categoryEdit.closest('[data-admin-section="categories"]'), form = document.querySelector("[data-category-editor]");
            const item = categoryEdit.hasAttribute("data-category-edit") ? page?.__adminRows?.[Number(categoryEdit.dataset.categoryEdit)] : null;
            if (!page || !form || categoryEdit.disabled || (categoryEdit.hasAttribute("data-category-edit") && !item)) return;
            categoryEdit.disabled = true;
            void ui.getJson("/api/admin/store/catalog/categories/manage/options").then(nodes => {
                if (!page.isConnected || !form.isConnected) return;
                form.__categoryNodes = nodes;
                const category = item ? nodes.find(node => node.categoryKey === item.id) : null;
                if (item && !category) throw new Error("دسته دیگر در دسترس نیست؛ فهرست را به‌روز کنید.");
                form.reset(); form.elements.originalKey.value = category?.categoryKey || "";
                form.elements.key.value = category?.categoryKey || ""; form.elements.key.readOnly = !!category;
                form.elements.nameFa.value = category?.nameFa || ""; form.elements.nameEn.value = category?.nameEn || "";
                form.elements.sortOrder.value = item?.sortOrder ?? 0;
                const nodesById = new Map(nodes.map(node => [String(node.id), node]));
                const categoryPath = node => {
                    if (node.treePathNames) return node.treePathNames;
                    const names = [], visited = new Set();
                    let current = node;
                    while (current && !visited.has(String(current.id))) {
                        visited.add(String(current.id));
                        names.push(current.nameFa);
                        current = nodesById.get(String(current.idParentCategory));
                    }
                    return names.reverse().join(" / ");
                };
                form.elements.parentId.replaceChildren(new Option("بدون والد", ""), ...nodes.map(node => new Option(categoryPath(node), String(node.id))));
                form.elements.parentId.value = category?.idParentCategory == null ? "" : String(category.idParentCategory);
                form.elements.parentId.disabled = !!category;
                window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("category-editor-modal")).show();
            }).catch(error => ui.notify(error.message || "دریافت دسته‌ها ناموفق بود.", "danger"))
                .finally(() => { categoryEdit.disabled = false; });
            return;
        }
        const productCreate = event.target.closest("[data-product-create]");
        if (productCreate) {
            const form = document.querySelector("[data-product-create-form]");
            if (!form || productCreate.disabled) return;
            productCreate.disabled = true;
            void ui.getJson("/api/admin/store/catalog/products/create-options").then(data => {
                form.reset();
                for (const [field, items] of [["brandId", data.brands], ["categoryId", data.categories], ["unitId", data.units]])
                    form.elements[field].replaceChildren(new Option("انتخاب کنید", ""), ...items.map(item => new Option(item.name, String(item.id))));
                setProductUnitConversions(form, "create", data.units);
                updateProductFinalPricePreview(form);
                window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("product-create-modal")).show();
            }).catch(error => ui.notify(error.message || "دریافت اطلاعات ناموفق بود.", "danger"))
                .finally(() => { productCreate.disabled = false; });
            return;
        }
        const unpublish = event.target.closest("[data-product-unpublish]");
        if (unpublish) {
            const page = unpublish.closest('[data-admin-section="products"]');
            const item = page?.__adminRows?.[Number(unpublish.dataset.productUnpublish)];
            if (!item || unpublish.disabled) return;
            const token = document.querySelector('[data-product-create-form] [name="__RequestVerificationToken"]')?.value || "";
            unpublish.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(item.id)}/unpublish`, { method: "POST", headers: { RequestVerificationToken: token } })
                .then(result => { ui.notify(result.message, "success"); refreshProductDrafts(); void loadCatalog(page, 1); })
                .catch(error => { ui.notify(error.message || "خروج از انتشار ناموفق بود.", "danger"); unpublish.disabled = false; });
            return;
        }
        const publish = event.target.closest("[data-product-publish]");
        if (publish) {
            const page = publish.closest('[data-admin-page="product-drafts"]');
            const item = page?.__adminRows?.[Number(publish.dataset.productPublish)];
            if (!item || publish.disabled) return;
            const token = document.querySelector('[data-product-create-form] [name="__RequestVerificationToken"]')?.value || "";
            publish.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(item.id)}/publish`, { method: "POST", headers: { RequestVerificationToken: token } })
                .then(result => { ui.notify(result.message, "success"); refreshProductDrafts(); const catalog = document.querySelector('[data-admin-page="catalog"][data-admin-section="products"]'); if (catalog) void loadCatalog(catalog, 1); })
                .catch(error => { ui.notify(error.message || "انتشار ناموفق بود.", "danger"); publish.disabled = false; });
            return;
        }
        const customerEdit = event.target.closest("[data-customer-edit]");
        if (customerEdit) {
            const page = customerEdit.closest('[data-admin-page="customers"]');
            const item = page?.__adminRows?.[Number(customerEdit.dataset.customerEdit)];
            const form = document.querySelector("[data-customer-editor]");
            if (!item || !form || customerEdit.disabled) return;
            customerEdit.disabled = true;
            void ui.getJson(`${page.dataset.adminApi}/${encodeURIComponent(item.id)}`)
                .then(details => {
                    form.reset(); form.elements.id.value = item.id;
                    form.querySelector("[data-customer-password-fields]").hidden = false;
                    form.elements.email.value = details.email;
                    form.elements.firstName.value = details.firstName; form.elements.lastName.value = details.lastName;
                    form.elements.phone.value = details.phone || "";
                    form.elements.newPassword.value = details.password || "";
                    form.elements.newPasswordConfirmation.value = details.password || "";
                    form.__expected = { expectedEmail: details.email, expectedFirstName: details.firstName, expectedLastName: details.lastName, expectedPhone: details.phone };
                    document.getElementById("customer-editor-title").textContent = "ویرایش مشتری";
                    window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("customer-editor-modal")).show();
                })
                .catch(error => ui.notify(error.message || "دریافت اطلاعات مشتری ناموفق بود.", "danger"))
                .finally(() => { customerEdit.disabled = false; });
            return;
        }
        const customerCreate = event.target.closest("[data-customer-create]");
        if (customerCreate) {
            const form = document.querySelector("[data-customer-editor]");
            if (!form) return;
            form.reset(); form.elements.id.value = ""; form.__expected = null;
            form.querySelector("[data-customer-password-fields]").hidden = true;
            document.getElementById("customer-editor-title").textContent = "ایجاد مشتری";
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("customer-editor-modal")).show();
            return;
        }
        const customerDelete = event.target.closest("[data-customer-delete]");
        if (customerDelete) {
            const page = customerDelete.closest('[data-admin-page="customers"]');
            const item = page?.__adminRows?.[Number(customerDelete.dataset.customerDelete)];
            if (!item) return;
            const form = document.querySelector("[data-customer-editor]"), token = form?.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            customerDelete.disabled = true;
            void ui.getJson(`${page.dataset.adminApi}/${encodeURIComponent(item.id)}`, { method: "DELETE", headers: { RequestVerificationToken: token } })
                .then(result => { ui.notify(result.message, "success"); return loadCustomers(page, Number(page.dataset.adminPageNumber || 1)); })
                .catch(error => { ui.notify(error.message || "حذف مشتری ناموفق بود.", "danger"); customerDelete.disabled = false; });
            return;
        }
        const faqAction = event.target.closest("[data-faq-create], [data-faq-edit]");
        if (faqAction) {
            const page = faqAction.closest('[data-admin-page="faq"]'), form = document.querySelector("[data-faq-editor]");
            const item = faqAction.hasAttribute("data-faq-edit") ? page?.__faqRows?.[Number(faqAction.dataset.faqEdit)] : null;
            if (!page || !form || (faqAction.hasAttribute("data-faq-edit") && !item)) return;
            form.reset(); form.elements.id.value = item?.id || ""; form.elements.question.value = item?.question || "";
            window.AdminRichEditor?.setValue(form.elements.answer, item?.answer || ""); form.elements.linkText.value = item?.linkText || "";
            form.elements.linkUrl.value = item?.linkUrl || ""; form.elements.sortOrder.value = item?.sortOrder ?? 0;
            form.elements.isPublished.checked = item?.isPublished ?? false;
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("faq-editor-modal")).show();
            return;
        }
        const faqDelete = event.target.closest("[data-faq-delete]");
        if (faqDelete) {
            const page = faqDelete.closest('[data-admin-page="faq"]'), item = page?.__faqRows?.[Number(faqDelete.dataset.faqDelete)];
            if (!page || !item) return;
            const token = document.querySelector("[data-faq-editor] [name=__RequestVerificationToken]")?.value || ""; faqDelete.disabled = true;
            void ui.getJson(`${page.dataset.adminApi}/${encodeURIComponent(item.id)}`, { method: "DELETE", headers: { RequestVerificationToken: token } })
                .then(result => { ui.notify(result.message, "success"); return loadFaq(page); })
                .catch(error => { faqDelete.disabled = false; ui.notify(error.message || "حذف پرسش ناموفق بود.", "danger"); });
            return;
        }
        const productEdit = event.target.closest("[data-product-edit]");
        if (productEdit) {
            const page = productEdit.closest('[data-admin-section="products"]');
            const item = page?.__adminRows?.[Number(productEdit.dataset.productEdit)];
            const form = document.querySelector("[data-product-editor]");
            if (!item || !form || productEdit.disabled) return;
            productEdit.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(item.id)}`).then(data => {
                if (!page.isConnected) return;
                const product = data.product;
                form.reset(); form.elements.id.value = product.id;
                form.elements.key.value = product.code;
                form.elements.name.value = product.name; form.elements.englishName.value = product.englishName || product.name;
                form.elements.brandId.replaceChildren(new Option("انتخاب برند", ""), ...data.brands.map(brand => new Option(brand.name, String(brand.id))));
                form.elements.categoryId.replaceChildren(new Option("انتخاب دسته", ""), ...data.categories.map(category => new Option(category.name, String(category.id))));
                form.elements.brandId.value = String(product.idBrand || ""); form.elements.categoryId.value = String(product.idCategory || "");
                form.elements.unitId.replaceChildren(new Option("انتخاب واحد", ""), ...data.units.map(unit => new Option(unit.name, String(unit.id))));
                form.elements.unitId.value = String(product.idBaseUnit || "");
                setProductUnitConversions(form, "edit", data.units, data.unitConversions || [], product.idBaseUnit, data.unavailableUnitIds || []);
                form.elements.unitId.disabled = data.hasVouchers !== false;
                form.querySelector("[data-product-unit-help]").textContent = data.hasVouchers === true
                    ? "برای این کالا سند انبار ثبت شده است و واحد پایه قابل تغییر نیست."
                    : data.hasVouchers === false
                        ? "پس از تغییر واحد پایه، واحدهای فرعی باید دوباره تنظیم شوند."
                        : "وضعیت اسناد مشخص نیست؛ تغییر واحد پایه ممکن نیست.";
                ui.setPriceValue(form.elements.priceAmount, product.priceAmount ?? ""); form.elements.discountPercent.value = product.discountPercent ?? 0;
                updateProductFinalPricePreview(form, product.finalPriceAmount);
                window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("product-editor-modal")).show();
            }).catch(error => ui.notify(error.message || "دریافت اطلاعات کالا ناموفق بود.", "danger"))
                .finally(() => { productEdit.disabled = false; });
            return;
        }
        const institutionEdit = event.target.closest("[data-payment-institution-edit], [data-payment-institution-create]");
        if (institutionEdit) {
            const page = institutionEdit.closest('[data-admin-section="payment-institutions"]'), form = document.querySelector("[data-payment-institution-editor]");
            const item = institutionEdit.hasAttribute("data-payment-institution-edit") ? page?.__adminRows?.[Number(institutionEdit.dataset.paymentInstitutionEdit)] : null;
            if (!page || !form || (institutionEdit.hasAttribute("data-payment-institution-edit") && !item)) return;
            form.reset(); form.elements.id.value = item?.id || ""; form.elements.code.value = item?.code || ""; form.elements.code.readOnly = !!item;
            if (item) form.elements.code.removeAttribute("pattern"); else form.elements.code.pattern = "[a-z0-9]+(?:-[a-z0-9]+)*";
            form.elements.nameFa.value = item?.nameFa || ""; form.elements.isActive.checked = item ? !!item.isActive : true; form.elements.isActive.disabled = !item;
            form.elements.logoFile.required = !item?.logoPath;
            const currentLogo = form.querySelector("[data-institution-logo-current]"), logoPreview = form.querySelector("[data-institution-logo-preview]");
            currentLogo.hidden = !item?.logoUrl;
            if (item?.logoUrl) logoPreview.src = item.logoUrl; else logoPreview.removeAttribute("src");
            document.getElementById("payment-institution-editor-title").textContent = item ? "ویرایش مؤسسه پرداخت" : "افزودن مؤسسه پرداخت";
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("payment-institution-editor-modal")).show();
            return;
        }
        const brandEdit = event.target.closest("[data-brand-edit], [data-brand-create]");
        if (brandEdit) {
            const page = brandEdit.closest('[data-admin-section="brands"]');
            const form = document.querySelector("[data-brand-editor]");
            const item = brandEdit.hasAttribute("data-brand-edit") ? page?.__adminRows?.[Number(brandEdit.dataset.brandEdit)] : null;
            if (!page || !form || brandEdit.disabled) return;
            brandEdit.disabled = true;
            void ui.getJson("/api/admin/store/catalog/brands/countries").then(countries => {
                if (!page.isConnected) return;
                form.reset(); form.elements.originalKey.value = item?.id || "";
                form.elements.key.value = item?.id || ""; form.elements.key.readOnly = !!item;
                form.elements.nameFa.value = item?.name || ""; form.elements.nameEn.value = item?.englishName || "";
                form.elements.sortOrder.value = item?.sortOrder ?? 0;
                form.elements.brandLogo.required = !item?.logoPath;
                form.elements.showInStore.checked = item ? !!item.showInStore : true;
                const currentLogo = form.querySelector("[data-brand-logo-current]");
                const logoPreview = form.querySelector("[data-brand-logo-preview]");
                currentLogo.hidden = !item?.logoUrl;
                if (item?.logoUrl) logoPreview.src = item.logoUrl;
                else logoPreview.removeAttribute("src");
                form.elements.countryCode.replaceChildren(new Option("بدون کشور", ""), ...countries.map(country => new Option(country.nameFa, country.countryCode)));
                form.elements.countryCode.value = item?.countryCode || "";
                window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("brand-editor-modal")).show();
            }).catch(error => ui.notify(error.message || "دریافت کشورها ناموفق بود.", "danger"))
                .finally(() => { brandEdit.disabled = false; });
            return;
        }
        const attributeAction = event.target.closest("[data-attribute-edit], [data-attribute-create]");
        if (attributeAction) {
            const page = attributeAction.closest('[data-admin-section="attributes"]');
            const form = document.querySelector("[data-attribute-editor]");
            const item = attributeAction.hasAttribute("data-attribute-edit") ? page?.__adminRows?.[Number(attributeAction.dataset.attributeEdit)] : null;
            if (!page || !form || attributeAction.disabled || (attributeAction.hasAttribute("data-attribute-edit") && !item)) return;
            attributeAction.disabled = true;
            const load = item
                ? ui.getJson(`/api/admin/store/catalog/attributes/manage/${encodeURIComponent(item.key)}`)
                : Promise.resolve(null);
            void load.then(data => {
                if (!page.isConnected || !form.isConnected) return;
                const attribute = data || {};
                form.reset();
                form.elements.originalKey.value = attribute.key || "";
                form.elements.key.value = attribute.key || "";
                form.elements.key.readOnly = !!item;
                form.elements.label.value = attribute.label || "";
                form.elements.icon.value = attribute.icon || "";
                form.elements.sourceKey.value = attribute.sourceKey || "";
                form.elements.filterKey.value = attribute.filterKey || "";
                form.elements.isFilterable.checked = !!attribute.isFilterable;
                form.elements.isHighlight.checked = !!attribute.isHighlight;
                window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("attribute-editor-modal")).show();
            }).catch(error => ui.notify(error.message || "دریافت ویژگی ناموفق بود.", "danger"))
                .finally(() => { attributeAction.disabled = false; });
            return;
        }
        const brandToggle = event.target.closest("[data-brand-toggle]");
        if (brandToggle instanceof HTMLInputElement) {
            const page = brandToggle.closest('[data-admin-page="catalog"]');
            const item = page?.__adminRows?.[Number(brandToggle.dataset.brandToggle)];
            const field = brandToggle.dataset.brandToggleField;
            if (!page || !item || !["isActive", "showInStore"].includes(field) || brandToggle.disabled) return;
            const nextValue = brandToggle.checked, previousValue = Boolean(item[field]);
            const label = field === "isActive" ? "فعال‌بودن برند برای ثبت کالا" : "نمایش برند در فروشگاه";
            const token = document.querySelector('[data-brand-editor] [name="__RequestVerificationToken"]')?.value || "";
            brandToggle.disabled = true;
            void (async () => {
                try {
                    if (!await ui.confirm(`${label} «${item.name}» ${nextValue ? "فعال" : "غیرفعال"} شود؟`)) { brandToggle.checked = previousValue; return; }
                    const body = field === "isActive" ? { isActive: nextValue } : { showInStore: nextValue };
                    const endpoint = field === "isActive" ? "status" : "visibility";
                    const result = await ui.getJson(`/api/admin/store/catalog/brands/manage/${encodeURIComponent(item.id)}/${endpoint}`, { method: "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) });
                    ui.notify(result.message, "success");
                    await loadCatalog(page, Number(page.dataset.adminPageNumber || 1));
                } catch (error) { brandToggle.checked = previousValue; ui.notify(error.message || "تغییر وضعیت برند ناموفق بود.", "danger"); }
                finally { brandToggle.disabled = false; }
            })();
            return;
        }
        const catalogStatus = event.target.closest("[data-catalog-status]");
        if (catalogStatus) {
            const page = catalogStatus.closest('[data-admin-page="catalog"]');
            const section = page?.dataset.adminSection;
            const item = page?.__adminRows?.[Number(catalogStatus.dataset.catalogStatus)];
            if (!page || !item || !["categories", "brands", "attributes"].includes(section) || catalogStatus.disabled) return;
            const nextActive = section === "brands" && catalogStatus instanceof HTMLInputElement ? catalogStatus.checked : !item.isActive;
            const typeName = section === "categories" ? "دسته" : section === "brands" ? "برند" : "ویژگی";

            const editorSelector = section === "categories" ? "[data-category-editor]" : section === "brands" ? "[data-brand-editor]" : "[data-attribute-editor]";
            const token = document.querySelector(`${editorSelector} [name="__RequestVerificationToken"]`)?.value || "";
            const key = section === "attributes" ? item.key : item.id;
            catalogStatus.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/${section}/manage/${encodeURIComponent(key)}/status`, {
                method: "POST",
                headers: { "Content-Type": "application/json", RequestVerificationToken: token },
                body: JSON.stringify({ isActive: nextActive })
            }).then(result => {
                ui.notify(result.message, "success");
                return loadCatalog(page, Number(page.dataset.adminPageNumber || 1));
            }).catch(error => {
                ui.notify(error.message || "تغییر وضعیت انتشار ناموفق بود.", "danger");
                if (section === "brands" && catalogStatus instanceof HTMLInputElement) catalogStatus.checked = Boolean(item.isActive);
                catalogStatus.disabled = false;
            });
            return;
        }
        const manualPaymentButton = event.target.closest("[data-manual-payment]");
        if (manualPaymentButton) {
            const page = manualPaymentButton.closest('[data-admin-page="orders"]');
            const item = page?.__adminRows?.[Number(manualPaymentButton.dataset.manualPayment)];
            const modal = document.getElementById("manual-payment-modal");
            const form = modal?.querySelector("[data-manual-payment-form]");
            if (!item || !form || item.status !== "pending-payment") return;
            form.reset(); form.dataset.orderId = String(item.id); form.dataset.amount = String(item.totalAmount);
            form.elements.amount.value = ui.formatNumber(item.totalAmount);
            form.querySelector("[data-manual-payment-order]").textContent = `سفارش ${item.orderNumber}، مبلغ قابل پرداخت ${ui.formatNumber(item.totalAmount)} تومان`;
            form.querySelector("[data-manual-payment-error]").textContent = "";
            const bankSelect = form.elements.idBank;
            const save = form.querySelector('[type="submit"]');
            bankSelect.replaceChildren(new Option("در حال دریافت بانک‌ها…", ""));
            save.disabled = true;
            window.bootstrap?.Modal?.getOrCreateInstance(modal).show();
            const orderId = String(item.id);
            void ui.getJson(`${page.dataset.adminApi}/payment-banks`).then(banks => {
                if (form.dataset.orderId !== orderId) return;
                bankSelect.replaceChildren(new Option("انتخاب کنید", ""), ...banks.map(bank => new Option(bank.nameFa, bank.id)));
                if (!banks.length) form.querySelector("[data-manual-payment-error]").textContent = "بانک یا مؤسسه پرداخت فعالی وجود ندارد.";
                save.disabled = !banks.length;
            }).catch(() => {
                if (form.dataset.orderId === orderId) form.querySelector("[data-manual-payment-error]").textContent = "دریافت فهرست بانک‌ها ناموفق بود؛ پنجره را دوباره باز کنید.";
            });
            return;
        }
        const rejectPaymentButton = event.target.closest("[data-reject-payment]");
        if (rejectPaymentButton) {
            const page = rejectPaymentButton.closest('[data-admin-page="orders"]');
            const item = page?.__adminRows?.[Number(rejectPaymentButton.dataset.rejectPayment)];
            if (!item || item.status !== "payment-confirmed" || rejectPaymentButton.disabled) return;
            rejectPaymentButton.disabled = true;
            const token = page.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            void ui.getJson(`${page.dataset.adminApi}/${encodeURIComponent(item.id)}/reject-payment`, { method: "POST", headers: { RequestVerificationToken: token } })
                .then(result => { ui.notify(result.message, "success"); if (page.isConnected) return loadOrders(page, Number(page.dataset.adminPageNumber || 1)); })
                .catch(error => ui.notify(error.message || "رد پرداخت ناموفق بود.", "danger"))
                .finally(() => { rejectPaymentButton.disabled = false; });
            return;
        }
        const shippingButton = event.target.closest("[data-order-status]");
        if (shippingButton) {
            const page = shippingButton.closest('[data-admin-page="orders"]');
            const item = page?.__adminRows?.[Number(shippingButton.dataset.orderIndex)];
            if (!item || shippingButton.disabled) return;
            shippingButton.disabled = true;
            const token = page.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            void ui.getJson(`${page.dataset.adminApi}/${encodeURIComponent(item.id)}/shipping-status`, {
                method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token },
                body: JSON.stringify({ expectedStatus: item.status, status: shippingButton.dataset.orderStatus })
            }).then(result => { ui.notify(result.message, "success"); if (page.isConnected) return loadOrders(page, Number(page.dataset.adminPageNumber || 1)); })
                .catch(error => ui.notify(error.message || "ثبت وضعیت ارسال ناموفق بود.", "danger"))
                .finally(() => { shippingButton.disabled = false; });
            return;
        }
        const fileButton = event.target.closest("[data-product-file]");
        if (fileButton) {
            const page = fileButton.closest('[data-admin-section="products"]');
            const item = page?.__adminRows?.[Number(fileButton.dataset.productFile)];
            const form = document.querySelector("[data-product-file-form]");
            if (!item || !form) return;
            form.reset(); form.elements.productId.value = item.id;
            form.querySelector("[data-product-file-name]").textContent = item.name;
            form.elements.title.value = item.name;
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("product-file-modal")).show();
            void loadProductFiles(item.id);
            return;
        }
        const imageButton = event.target.closest("[data-product-image]");
        if (imageButton) {
            const page = imageButton.closest('[data-admin-section="products"]');
            const item = page?.__adminRows?.[Number(imageButton.dataset.productImage)];
            const form = document.querySelector("[data-product-image-form]");
            if (!item || !form) return;
            form.reset(); form.elements.productId.value = item.id;
            form.querySelector("[data-product-image-name]").textContent = item.name;
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("product-image-modal")).show();
            void loadProductImages(item.id);
            return;
        }
        const defaultImageButton = event.target.closest("[data-product-image-default]");
        if (defaultImageButton) {
            const form = defaultImageButton.closest("[data-product-image-form]");
            const productId = form?.elements.productId.value;
            if (!productId || defaultImageButton.disabled) return;
            defaultImageButton.disabled = true;
            const token = form.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            void ui.getJson(`/api/admin/store/product-images/${encodeURIComponent(productId)}/default`, {
                method: "PUT",
                headers: { "Content-Type": "application/json", RequestVerificationToken: token },
                body: JSON.stringify({ path: defaultImageButton.dataset.productImageDefault })
            }).then(result => {
                ui.notify(result.message, "success");
                return loadProductImages(productId);
            }).catch(error => ui.notify(error.message || "تغییر تصویر پیش‌فرض ناموفق بود.", "danger"))
                .finally(() => { defaultImageButton.disabled = false; });
            return;
        }
        const deleteImageButton = event.target.closest("[data-product-image-delete]");
        if (deleteImageButton) {
            const form = deleteImageButton.closest("[data-product-image-form]");
            const productId = form?.elements.productId.value;
            if (!productId || deleteImageButton.disabled) return;
            deleteImageButton.disabled = true;
            const token = form.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const path = encodeURIComponent(deleteImageButton.dataset.productImageDelete);
            void ui.getJson(`/api/admin/store/product-images/${encodeURIComponent(productId)}?path=${path}`, {
                method: "DELETE", headers: { RequestVerificationToken: token }
            }).then(result => {
                ui.notify(result.message, "success");
                refreshProductDrafts();
                return loadProductImages(productId);
            }).catch(error => ui.notify(error.message || "حذف تصویر ناموفق بود.", "danger"))
                .finally(() => { deleteImageButton.disabled = false; });
            return;
        }
        const categoryButton = event.target.closest("[data-category-content]");
        if (categoryButton) {
            const page = categoryButton.closest('[data-admin-section="categories"]');
            const item = page?.__adminRows?.[Number(categoryButton.dataset.categoryContent)];
            const form = document.querySelector("[data-category-content-form]");
            if (!item || !form) return;
            categoryButton.disabled = true;
            void ui.getJson(`/api/admin/store/category-content/${encodeURIComponent(item.id)}`)
                .then(data => {
                    form.elements.key.value = item.id; form.elements.intro.value = data.intro || "";
                    form.elements.highlights.value = JSON.parse(data.highlights || "[]").join("\n");
                    form.elements.specs.value = data.specs || "[]";
                    form.querySelector("[data-category-content-name]").textContent = item.name;
                    window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("category-content-modal")).show();
                    void loadCategoryFeatures(form);
                }).catch(error => ui.notify(error.message || "دریافت محتوای دسته ناموفق بود.", "danger"))
                .finally(() => { categoryButton.disabled = false; });
            return;
        }
        const treeButton = event.target.closest("[data-category-tree-expand], [data-category-tree-collapse]");
        if (treeButton) {
            const page = treeButton.closest('[data-admin-section="categories"]');
            const rows = page?.__adminCategoryData;
            if (!page || !rows) return;
            if (treeButton.hasAttribute("data-category-tree-expand")) {
                const parentIds = new Set(rows.map(item => String(item.parentId || "")).filter(Boolean));
                page.__adminCategoryExpanded = new Set(rows.filter(item => parentIds.has(String(item.id))).map(item => String(item.id)));
            } else {
                page.__adminCategoryExpanded = new Set();
            }
            renderCategoryTree(page, rows, queryValue(page.querySelector("[data-admin-filter]"), "q"));
            return;
        }
        const attributeGroupButton = event.target.closest("[data-attribute-tree-toggle]");
        if (attributeGroupButton) {
            const page = attributeGroupButton.closest('[data-admin-section="attributes"]');
            const group = attributeGroupButton.dataset.attributeTreeToggle;
            if (!page || !group) return;
            if (page.__adminAttributeExpanded.has(group)) page.__adminAttributeExpanded.delete(group);
            else page.__adminAttributeExpanded.add(group);
            renderAttributeTree(page, page.__adminRows || []);
            return;
        }
        const attributeTreeAction = event.target.closest("[data-attribute-tree-expand], [data-attribute-tree-collapse]");
        if (attributeTreeAction) {
            const page = attributeTreeAction.closest('[data-admin-section="attributes"]');
            if (!page) return;
            const groups = new Set((page.__adminRows || []).map(attributeGroup));
            page.__adminAttributeExpanded = attributeTreeAction.hasAttribute("data-attribute-tree-expand")
                ? groups
                : new Set();
            renderAttributeTree(page, page.__adminRows || []);
            return;
        }
        const refreshButton = event.target.closest("[data-admin-refresh]");
        if (refreshButton) {
            const page = refreshButton.closest("[data-admin-page]");
            if (page) void refresh(page, true);
            return;
        }
        const detailButton = event.target.closest("[data-admin-record]");
        if (detailButton) {
            const page = detailButton.closest("[data-admin-page]");
            const item = page?.__adminRows?.[Number(detailButton.dataset.adminRecord)];
            if (item && page.dataset.adminPage === "orders") {
                detailButton.disabled = true;
                void ui.getJson(`/api/admin/store/orders/${encodeURIComponent(item.id)}`).then(order => {
                    const address = JSON.parse(order.addressJson || "{}");
                    const components = JSON.parse(order.componentsJson || "[]");
                    const items = JSON.parse(order.itemsJson || "[]");
                    const componentsTotal = components.reduce((sum, component) => sum + Number(component.lineTotal || 0), 0);
                    const componentsTotalAfterCoupon = componentsTotal - Number(order.couponDiscountAmount || 0);
                    ui.showRecord("جزئیات سفارش", {
                        "شماره سفارش": order.orderNumber, "مشتری": order.customerName,
                        "وضعیت": order.statusName || order.status, "تاریخ ثبت سفارش": ui.formatDateTime(order.createdAtUtc), "تعداد اقلام": order.itemCount,
                        "مبلغ قابل پرداخت (تومان)": order.totalAmount,
                        "جمع ثبت‌شده پیش از تخفیف": order.subtotalAmount,
                        "جمع اجزا": componentsTotal,
                        "تخفیف کوپن": order.couponDiscountAmount,
                        "جمع اجزا پس از کوپن": componentsTotalAfterCoupon,
                        "اختلاف جمع اجزا (تومان)": componentsTotal - Number(order.subtotalAmount),
                        "اختلاف مبلغ نهایی (تومان)": componentsTotalAfterCoupon - Number(order.totalAmount),
                        "جمع محاسبه‌شده از نسخه‌های قیمت": order.calculatedItemSubtotal,
                        ...(order.hasItemSubtotalMismatch ? { "هشدار مبلغ": "جمع اقلام با مبلغ ثبت‌شده سفارش یکسان نیست؛ قبل از اقدام، سوابق سفارش را بررسی کنید." } : {}),
                        "شناسه حواله": order.idVoucher || "ثبت نشده",
                        "نشانی ثبت‌شده": Object.values(address).filter(value => typeof value === "string" && value).join("، ") || "نشانی ثبت نشده است",
                        "وضعیت پرداخت": order.paymentStatusId === 4 ? "پرداخت تأییدشده" : order.paymentStatusId === 5 ? "در انتظار پرداخت" : "رکورد پرداخت ثبت نشده است",
                        ...(order.verificationFailureReason ? { "علت تأیید نشدن پرداخت": order.verificationFailureReason } : {}),
                        ...(order.payment && Number(order.idStatus) === 5 ? { "وضعیت بررسی": "رسید پرداخت ثبت شده است؛ سفارش همچنان در انتظار پرداخت و بررسی است." } : {}),
                        "وضعیت رسید": order.payment ? "رسید ثبت شده است" : "رسید پرداخت تأییدشده‌ای ثبت نشده است",
                        ...(order.payment ? { "بانک رسید": order.payment.bankName || "ثبت نشده", "مبلغ پرداخت‌شده (تومان)": order.payment.amount, "شماره پیگیری": order.payment.idRef || "ثبت نشده", "شناسه تراکنش": order.payment.idTransaction || "ثبت نشده", "زمان واریز": order.payment.paidAtUtc ? ui.formatDateTime(order.payment.paidAtUtc) : "ثبت نشده", "زمان ثبت پرداخت": ui.formatDateTime(order.payment.createdAtUtc) } : {}),
                        "اقلام سفارش": items.map(line => ({
                            "کالا": line.name, "تنوع": line.variantName || "—", "طرح فروش": line.salesPlan, "تعداد": line.quantity,
                            "قیمت واحد با متعلقات (تومان)": line.unitAmount, "جمع قلم (تومان)": Number(line.unitAmount) * Number(line.quantity),
                            "نسخه‌های قیمت ثبت‌شده": (line.priceReferences || []).map(reference => ({ "نام جزء": reference.name, "نوع جزء": reference.component, "شناسه نسخه قیمت": reference.priceVersionId, "مبلغ ثبت‌شده (تومان)": reference.recordedPriceAmount, "درصد تخفیف": reference.discountPercent, "قیمت محاسبه‌شده واحد (تومان)": reference.calculatedUnitAmount, "نسخه جاری": reference.isCurrent, "تاریخ ثبت نسخه": ui.formatDateTime(reference.recordedAtUtc), "دلیل تغییر": reference.reason }))
                        })),
                        "اجزای قیمت‌گذاری": components.map(component => ({
                            "کالا": component.productName,
                            "متعلقه": component.accessoryName || "—",
                            "الزام متعلقه": component.accessoryRequirement || "—",
                            "مسیر تنوع": component.treePathNames || "—",
                            "نوع جزء": component.componentType,
                            "شناسه جزء": component.componentId,
                            "نسخه قیمت": `#${component.priceVersionId}`,
                            "طرح فروش": component.salesPlan,
                            "تعداد": component.quantity,
                            "مبلغ پایه (تومان)": component.baseAmount,
                            "درصد تخفیف": component.discountPercent,
                            "مبلغ تخفیف (تومان)": component.discountAmount,
                            "قیمت نهایی واحد (تومان)": component.finalUnitAmount,
                            "جمع ردیف (تومان)": component.lineTotal
                        }))
                    }, { layout: "order", groups: [
                        { title: "مشخصات سفارش", keys: ["شماره سفارش", "مشتری", "وضعیت", "تاریخ ثبت سفارش", "تعداد اقلام"] },
                        { title: "خلاصه مالی", keys: ["جمع ثبت‌شده پیش از تخفیف", "تخفیف کوپن", "مبلغ قابل پرداخت (تومان)"] },
                        { title: "وضعیت پرداخت", keys: ["وضعیت پرداخت", "وضعیت بررسی", "علت تأیید نشدن پرداخت"] },
                        { title: "رسید پرداخت ثبت‌شده", keys: ["وضعیت رسید", "بانک رسید", "مبلغ پرداخت‌شده (تومان)", "شماره پیگیری", "شناسه تراکنش", "زمان واریز", "زمان ثبت پرداخت"] },
                        { title: "تحویل و نشانی", keys: ["شناسه حواله", "نشانی ثبت‌شده"] },
                        { title: "اقلام سفارش و نسخه‌های قیمت", keys: ["اقلام سفارش"] },
                        { title: "جزئیات قیمت هر جزء", keys: ["اجزای قیمت‌گذاری"] },
                        { title: "بررسی محاسبات", keys: ["جمع اجزا", "جمع اجزا پس از کوپن", "جمع محاسبه‌شده از نسخه‌های قیمت", "اختلاف جمع اجزا (تومان)", "اختلاف مبلغ نهایی (تومان)", "هشدار مبلغ"] }
                    ] });
                }).catch(error => ui.notify(error.message || "دریافت جزئیات سفارش ناموفق بود.", "danger"))
                    .finally(() => { detailButton.disabled = false; });
            } else if (item && page.dataset.adminPage === "customers") {
                detailButton.disabled = true;
                void ui.getJson(`/api/admin/store/customers/${encodeURIComponent(item.id)}`).then(customer => {
                    if (!page.isConnected) return;
                    const addresses = JSON.parse(customer.addressesJson || "[]");
                    const orders = JSON.parse(customer.ordersJson || "[]");
                    const feedback = JSON.parse(customer.feedbackJson || "[]");
                    const cart = JSON.parse(customer.cartJson || "[]");
                    ui.showRecord("جزئیات مشتری", {
                        "نام": `${customer.firstName} ${customer.lastName}`.trim(), "ایمیل": customer.email,
                        "سبد خرید فعلی": cart.length ? cart.map(line => `${line.ProductName}${line.VariantPath ? ` (${line.VariantPath})` : ""}، طرح ${line.SalesPlanName}، ${ui.formatNumber(line.Quantity)} عدد${line.Accessories?.length ? `، متعلقات: ${line.Accessories.map(a => `${a.Name} (${a.IsRequired ? "الزامی" : "اختیاری"})`).join("، ")}` : ""}`) : "سبد خرید خالی است",
                        "تلفن": customer.phone, "تعداد سفارش": customer.orderCount,
                        "نشانی‌ها": addresses.length ? addresses.map(a => [a.Title, a.Recipient, a.Phone, a.Country, a.Province, a.City, a.Street, a.PostalCode, a.IsDefault ? "پیش‌فرض" : ""].filter(Boolean).join("، ")) : "نشانی ثبت نشده است",
                        "۵۰ سفارش اخیر": orders.length ? orders.map(o => `${o.OrderNumber}، ${o.Status}، ${ui.formatNumber(o.TotalAmount)} تومان`) : "سفارشی ثبت نشده است",
                        "تعداد علاقه‌مندی‌ها": customer.favoriteCount, "تعداد پیگیری قیمت": customer.priceAlertCount,
                        "تعداد تعامل‌های مجله": customer.articleInteractionCount,
                        "۵۰ بازخورد اخیر": feedback.length ? feedback.map(f => `${f.ProductName}، ${f.FeedbackType}، ${f.Status}: ${f.FeedbackText}`) : "بازخوردی ثبت نشده است"
                    }, { layout: "customer", groups: [
                        { title: "اطلاعات مشتری", keys: ["نام", "ایمیل", "تلفن"] },
                        { title: "خلاصه فعالیت", keys: ["تعداد سفارش", "تعداد علاقه‌مندی‌ها", "تعداد پیگیری قیمت", "تعداد تعامل‌های مجله"] },
                        { title: "نشانی‌ها", keys: ["نشانی‌ها"] },
                        { title: "سبد خرید", keys: ["سبد خرید فعلی"] },
                        { title: "سفارش‌ها", keys: ["۵۰ سفارش اخیر"] },
                        { title: "بازخوردها", keys: ["۵۰ بازخورد اخیر"] }
                    ] });
                }).catch(error => ui.notify(error.message || "دریافت جزئیات مشتری ناموفق بود.", "danger"))
                    .finally(() => { detailButton.disabled = false; });
            } else if (item) ui.showRecord("جزئیات رکورد", item);
            return;
        }
    });

    document.addEventListener("submit", event => {
        const manualPaymentForm = event.target.closest("[data-manual-payment-form]");
        if (manualPaymentForm) {
            event.preventDefault();
            const page = document.querySelector('[data-admin-page="orders"]');
            const save = manualPaymentForm.querySelector('[type="submit"]');
            const error = manualPaymentForm.querySelector("[data-manual-payment-error]");
            const paidAt = new Date(manualPaymentForm.elements.paidAt.value);
            const amount = Number(manualPaymentForm.dataset.amount);
            if (!page || save.disabled) return;
            if (!Number.isFinite(paidAt.getTime()) || !Number.isFinite(amount) || amount <= 0) { error.textContent = "مبلغ سفارش و تاریخ واریز باید معتبر باشند."; return; }
            error.textContent = ""; save.disabled = true;
            const token = page.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = { idBank: Number(manualPaymentForm.elements.idBank.value), idRef: manualPaymentForm.elements.idRef.value.trim(), idTransaction: manualPaymentForm.elements.idTransaction.value.trim(), amount, paidAt: paidAt.toISOString() };
            void ui.getJson(`${page.dataset.adminApi}/${encodeURIComponent(manualPaymentForm.dataset.orderId)}/manual-payment`, { method: "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("manual-payment-modal"))?.hide(); return loadOrders(page, Number(page.dataset.adminPageNumber || 1)); })
                .catch(failure => { error.textContent = failure.message || "ثبت پرداخت ناموفق بود."; })
                .finally(() => { save.disabled = false; });
            return;
        }
        const iconForm = event.target.closest("[data-reference-feature-icon]");
        if (iconForm) {
            event.preventDefault();
            const manager = iconForm.closest("[data-catalog-feature-manager]"), button = iconForm.querySelector('[type="submit"]');
            const token = iconForm.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            button.disabled = true;
            void ui.getJson(`/api/admin/store/catalog-features/${encodeURIComponent(iconForm.elements.featureId.value)}/icon`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify({ iconClass: iconForm.elements.iconClass.value.trim(), filterColumns: iconForm.querySelector("[data-reference-filter-columns]").hidden ? null : Number(iconForm.elements.filterColumns.value) }) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("reference-feature-icon-modal"))?.hide(); return loadCatalogFeatureManager(manager.closest("[data-admin-page]")); })
                .catch(error => ui.notify(error.message || "ذخیرهٔ آیکن ناموفق بود.", "danger"))
                .finally(() => { button.disabled = false; });
            return;
        }
        const featureForm = event.target.closest("[data-reference-feature-create]");
        const valueForm = event.target.closest("[data-reference-value-create]");
        const valueUpdateForm = event.target.closest("[data-reference-value-update]");
        if (!featureForm && !valueForm && !valueUpdateForm) return;
        event.preventDefault();
        const form = featureForm || valueForm || valueUpdateForm;
        const page = form.closest("[data-admin-page]");
        const manager = page?.querySelector("[data-catalog-feature-manager]");
        const name = form.elements.name.value.trim();
        if (!page || !manager || !name) return;
        const token = manager.querySelector('[name="__RequestVerificationToken"]')?.value || "";
        const kind = featureForm ? Number(form.elements.kind.value) : null;
        const featureId = valueForm?.dataset.referenceValueCreate || valueUpdateForm?.dataset.referenceFeatureId;
        const valueId = valueUpdateForm?.dataset.referenceValueUpdate;
        const baseUrl = "/api/admin/store/catalog-features";
        const url = featureForm ? baseUrl : valueUpdateForm
            ? `${baseUrl}/${encodeURIComponent(featureId)}/values/${encodeURIComponent(valueId)}`
            : `${baseUrl}/${encodeURIComponent(featureId)}/values`;
        const isColorValue = form.hasAttribute("data-reference-color-value");
        const body = featureForm ? { name, kind, iconClass: form.elements.iconClass.value.trim() } : isColorValue
            ? { name, nameEn: form.elements.nameEn.value.trim(), valueKey: form.elements.valueKey.value.trim(), hexCode: form.elements.hexCode.value.trim() }
            : { name };
        const button = form.querySelector('[type="submit"]'); button.disabled = true;
        void ui.getJson(url, { method: valueUpdateForm ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
            .then(() => {
                if (!valueUpdateForm) form.reset();
                if (featureForm) window.bootstrap?.Modal?.getInstance(document.getElementById("reference-feature-create-modal"))?.hide();
                return loadCatalogFeatureManager(page);
            })
            .catch(error => ui.notify(error.message || "ثبت ویژگی یا مقدار ناموفق بود.", "danger"))
            .finally(() => { button.disabled = false; });
    });

    document.addEventListener("submit", event => {
        const categoryEditor = event.target.closest("[data-category-editor]");
        if (categoryEditor) {
            event.preventDefault();
            const save = categoryEditor.querySelector('[type="submit"]'); if (save.disabled) return;
            const original = categoryEditor.elements.originalKey.value, token = categoryEditor.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const keyInput = categoryEditor.elements.key, categoryKey = keyInput.value.trim().toLowerCase();
            const duplicateKey = (categoryEditor.__categoryNodes || []).some(category => category.categoryKey.toLowerCase() === categoryKey && category.categoryKey.toLowerCase() !== original.toLowerCase());
            keyInput.setCustomValidity(duplicateKey ? "این slug قبلاً برای دستهٔ دیگری ثبت شده است." : "");
            if (duplicateKey) { keyInput.reportValidity(); return; }
            const parentId = categoryEditor.elements.parentId.value;
            const body = { key: categoryEditor.elements.key.value, nameFa: categoryEditor.elements.nameFa.value, nameEn: categoryEditor.elements.nameEn.value, parentId: parentId ? Number(parentId) : null, sortOrder: Number(categoryEditor.elements.sortOrder.value) };
            save.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/categories/manage${original ? `/${encodeURIComponent(original)}` : ""}`, { method: original ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("category-editor-modal"))?.hide(); const page = document.querySelector('[data-admin-section="categories"]'); if (page) return loadCatalog(page, Number(page.dataset.adminPageNumber || 1)); })
                .catch(error => ui.notify(error.message || "ذخیرهٔ دسته ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const productCreateForm = event.target.closest("[data-product-create-form]");
        if (productCreateForm) {
            event.preventDefault();
            const save = productCreateForm.querySelector('[type="submit"]'); if (save.disabled) return;
            const fields = productCreateForm.elements;
            const body = { name: fields.name.value, englishName: fields.englishName.value, brandId: Number(fields.brandId.value), categoryId: Number(fields.categoryId.value), unitId: Number(fields.unitId.value), unitConversions: readProductUnitConversions(productCreateForm), priceAmount: ui.priceValue(fields.priceAmount), discountPercent: Number(fields.discountPercent.value) };
            if (!Number.isSafeInteger(body.priceAmount)) { ui.notify("قیمت صحیح و معتبر وارد کنید.", "danger"); return; }
            const token = productCreateForm.querySelector('[name="__RequestVerificationToken"]')?.value || ""; save.disabled = true;
            void ui.getJson("/api/admin/store/catalog/products/manage", { method: "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("product-create-modal"))?.hide(); refreshProductDrafts(); })
                .catch(error => ui.notify(error.message || "ساخت پیش‌نویس ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const customerForm = event.target.closest("[data-customer-editor]");
        if (customerForm) {
            event.preventDefault();
            const button = customerForm.querySelector('[type="submit"]');
            const id = customerForm.elements.id.value;
            if (button.disabled || id && !customerForm.__expected) return;
            const token = customerForm.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = { ...(customerForm.__expected || {}), email: customerForm.elements.email.value, firstName: customerForm.elements.firstName.value, lastName: customerForm.elements.lastName.value, phone: customerForm.elements.phone.value };
            if (id) { body.newPassword = customerForm.elements.newPassword.value; body.newPasswordConfirmation = customerForm.elements.newPasswordConfirmation.value; }
            button.disabled = true;
            void ui.getJson(`/api/admin/store/customers${id ? `/${encodeURIComponent(id)}` : ""}`, { method: id ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("customer-editor-modal"))?.hide(); const page = document.querySelector('[data-admin-page="customers"]'); if (page) return loadCustomers(page, id ? Number(page.dataset.adminPageNumber || 1) : 1); })
                .catch(error => ui.notify(error.message || "ذخیرهٔ مشتری ناموفق بود.", "danger"))
                .finally(() => { button.disabled = false; });
            return;
        }
        const faqForm = event.target.closest("[data-faq-editor]");
        if (faqForm) {
            event.preventDefault();
            const button = faqForm.querySelector('[type="submit"]'); if (button.disabled) return;
            const id = faqForm.elements.id.value, token = faqForm.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = { question: faqForm.elements.question.value, answer: window.AdminRichEditor?.getValue(faqForm.elements.answer) ?? faqForm.elements.answer.value, linkText: faqForm.elements.linkText.value, linkUrl: faqForm.elements.linkUrl.value, sortOrder: Number(faqForm.elements.sortOrder.value), isPublished: faqForm.elements.isPublished.checked };
            button.disabled = true;
            void ui.getJson(`/api/admin/store/faq${id ? `/${encodeURIComponent(id)}` : ""}`, { method: id ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("faq-editor-modal"))?.hide(); const page = document.querySelector('[data-admin-page="faq"]'); if (page) return loadFaq(page); })
                .catch(error => ui.notify(error.message || "ذخیرهٔ پرسش ناموفق بود.", "danger"))
                .finally(() => { button.disabled = false; });
            return;
        }
        const productEditor = event.target.closest("[data-product-editor]");
        if (productEditor) {
            event.preventDefault();
            const save = productEditor.querySelector('[type="submit"]');
            if (save.disabled) return;
            const token = productEditor.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = { key: productEditor.elements.key.value, name: productEditor.elements.name.value, englishName: productEditor.elements.englishName.value, brandId: Number(productEditor.elements.brandId.value), categoryId: Number(productEditor.elements.categoryId.value), unitId: Number(productEditor.elements.unitId.value), unitConversions: readProductUnitConversions(productEditor), priceAmount: ui.priceValue(productEditor.elements.priceAmount), discountPercent: Number(productEditor.elements.discountPercent.value) };
            if (!Number.isSafeInteger(body.priceAmount)) { ui.notify("قیمت صحیح و معتبر وارد کنید.", "danger"); return; }
            save.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(productEditor.elements.id.value)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("product-editor-modal"))?.hide(); refreshProductDrafts(); const page = document.querySelector('[data-admin-page="catalog"][data-admin-section="products"]'); if (page) return loadCatalog(page, Number(page.dataset.adminPageNumber || 1)); })
                .catch(error => ui.notify(error.message || "ذخیرهٔ کالا ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const productBenefitEditor = event.target.closest("[data-product-benefit-editor]");
        if (productBenefitEditor) {
            event.preventDefault();
            const save = productBenefitEditor.querySelector('[type="submit"]');
            if (save.disabled || activeBenefitProductId < 1) return;
            const id = productBenefitEditor.elements.id.value;
            const token = productBenefitEditor.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = {
                title: productBenefitEditor.elements.title.value,
                detail: productBenefitEditor.elements.detail.value,
                icon: productBenefitEditor.elements.icon.value,
                sortOrder: Number(productBenefitEditor.elements.sortOrder.value),
                isActive: productBenefitEditor.elements.isActive.checked
            };
            save.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(activeBenefitProductId)}/benefits${id ? `/${encodeURIComponent(id)}` : ""}`, {
                method: id ? "PUT" : "POST",
                headers: { "Content-Type": "application/json", RequestVerificationToken: token },
                body: JSON.stringify(body)
            })
                .then(result => {
                    ui.notify(result.message, "success");
                    productBenefitEditor.classList.add("d-none");
                    productBenefitEditor.closest("[data-product-benefits-manager]")?.querySelector("[data-product-benefits-list-view]")?.classList.remove("d-none");
                    return loadProductBenefits();
                })
                .catch(error => ui.notify(error.message || "ذخیرهٔ مزیت کالا ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const institutionEditor = event.target.closest("[data-payment-institution-editor]");
        if (institutionEditor) {
            event.preventDefault();
            const save = institutionEditor.querySelector('[type="submit"]'), id = institutionEditor.elements.id.value;
            if (save.disabled) return;
            const token = institutionEditor.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = { code: institutionEditor.elements.code.value, nameFa: institutionEditor.elements.nameFa.value, isActive: institutionEditor.elements.isActive.checked, logoPath: null };
            const logoFile = institutionEditor.elements.logoFile.files[0];
            save.disabled = true;
            void (async () => {
                if (logoFile) {
                    const media = new FormData(); media.append("__RequestVerificationToken", token); media.append("kind", "payment"); media.append("file", logoFile);
                    const upload = await ui.getJson("/api/admin/store/media", { method: "POST", body: media }); body.logoPath = upload.path;
                }
                return ui.getJson(`/api/admin/store/payment-institutions${id ? `/${encodeURIComponent(id)}` : ""}`, { method: id ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) });
            })()
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("payment-institution-editor-modal"))?.hide(); const page = document.querySelector('[data-admin-section="payment-institutions"]'); if (page) return loadCatalog(page, 1); })
                .catch(error => ui.notify(error.message || "ذخیرهٔ مؤسسه ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const brandEditor = event.target.closest("[data-brand-editor]");
        if (brandEditor) {
            event.preventDefault();
            const save = brandEditor.querySelector('[type="submit"]');
            if (save.disabled) return;
            const original = brandEditor.elements.originalKey.value;
            const token = brandEditor.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = { key: brandEditor.elements.key.value, nameFa: brandEditor.elements.nameFa.value, nameEn: brandEditor.elements.nameEn.value, countryCode: brandEditor.elements.countryCode.value, showInStore: brandEditor.elements.showInStore.checked, sortOrder: Number(brandEditor.elements.sortOrder.value), logoPath: null };
            const logoFile = brandEditor.elements.brandLogo.files[0];
            save.disabled = true;
            void (async () => {
                    if (logoFile) {
                        const media = new FormData();
                        media.append("__RequestVerificationToken", token); media.append("kind", "brand"); media.append("file", logoFile);
                        const upload = await ui.getJson("/api/admin/store/media", { method: "POST", body: media });
                        body.logoPath = upload.path;
                    }
                    const result = await ui.getJson(`/api/admin/store/catalog/brands/manage${original ? `/${encodeURIComponent(original)}` : ""}`, { method: original ? "PUT" : "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) });
                    ui.notify(result.message, "success");
                    window.bootstrap?.Modal?.getInstance(document.getElementById("brand-editor-modal"))?.hide();
                    return refreshBrandList();
                })()
                .catch(error => ui.notify(error.message || "ذخیرهٔ برند ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const attributeEditor = event.target.closest("[data-attribute-editor]");
        if (attributeEditor) {
            event.preventDefault();
            const save = attributeEditor.querySelector('[type="submit"]');
            if (save.disabled) return;
            const original = attributeEditor.elements.originalKey.value;
            const token = attributeEditor.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = {
                key: attributeEditor.elements.key.value,
                label: attributeEditor.elements.label.value,
                icon: attributeEditor.elements.icon.value,
                sourceKey: attributeEditor.elements.sourceKey.value,
                filterKey: attributeEditor.elements.filterKey.value,
                isFilterable: attributeEditor.elements.isFilterable.checked,
                isHighlight: attributeEditor.elements.isHighlight.checked
            };
            save.disabled = true;
            void ui.getJson(`/api/admin/store/catalog/attributes/manage${original ? `/${encodeURIComponent(original)}` : ""}`, {
                method: original ? "PUT" : "POST",
                headers: { "Content-Type": "application/json", RequestVerificationToken: token },
                body: JSON.stringify(body)
            }).then(result => {
                ui.notify(result.message, "success");
                window.bootstrap?.Modal?.getInstance(document.getElementById("attribute-editor-modal"))?.hide();
                const page = document.querySelector('[data-admin-section="attributes"]');
                if (page) return loadCatalog(page, Number(page.dataset.adminPageNumber || 1));
            }).catch(error => ui.notify(error.message || "ذخیرهٔ ویژگی ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const fileForm = event.target.closest("[data-product-file-form]");
        if (fileForm) {
            event.preventDefault();
            const save = fileForm.querySelector('[type="submit"]'); save.disabled = true;
            const productId = fileForm.elements.productId.value;
            void ui.getJson("/api/admin/store/media", { method: "POST", body: new FormData(fileForm) })
                .then(result => {
                    ui.notify(result.message, "success");
                    if (fileForm.elements.productId.value !== productId) return;
                    fileForm.elements.file.value = "";
                    fileForm.elements.title.value = fileForm.querySelector("[data-product-file-name]").textContent;
                    return loadProductFiles(productId);
                })
                .catch(error => ui.notify(error.message || "بارگذاری فایل ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const mediaForm = event.target.closest("[data-media-upload-form]");
        if (mediaForm) {
            event.preventDefault();
            const result = mediaForm.querySelector("[data-media-upload-result]");
            const save = mediaForm.querySelector('[type="submit"]');
            if (mediaForm.elements.kind.value === "country" && !mediaForm.elements.countryCode.value) {
                result.textContent = "کشور را انتخاب کنید."; return;
            }
            if (mediaForm.elements.kind.value === "article" && !mediaForm.elements.articleKey.value) {
                result.textContent = "مقاله را انتخاب کنید."; return;
            }
            result.textContent = "در حال بارگذاری…"; save.disabled = true;
            void ui.getJson("/api/admin/store/media", { method: "POST", body: new FormData(mediaForm) })
                .then(data => {
                    const display = (url, path) => url || path;
                    const fileUrl = display(data.url, data.path);
                    const thumbnailUrl = display(data.thumbnailUrl, data.thumbnail);
                    result.textContent = data.thumbnail ? `نشانی فایل: ${fileUrl} — تصویر کوچک: ${thumbnailUrl}` : `نشانی فایل: ${fileUrl}`;
                    ui.notify(data.message, "success");
                    if (mediaForm.elements.kind.value === "country")
                        document.dispatchEvent(new CustomEvent("admin:media-uploaded", { detail: { kind: "country", countryCode: mediaForm.elements.countryCode.value, path: data.path } }));
                    if (mediaForm.hasAttribute("data-article-image-form")) {
                        window.bootstrap?.Modal?.getInstance(document.getElementById("article-image-modal"))?.hide();
                        void loadMagazine();
                    }
                    const library = mediaForm.closest("[data-media-library]");
                    if (library) void loadMediaLibrary(library);
                })
                .catch(error => { result.textContent = error.message || "بارگذاری ناموفق بود."; ui.notify(result.textContent, "danger"); })
                .finally(() => { save.disabled = false; });
            return;
        }
        const imageForm = event.target.closest("[data-product-image-form]");
        if (imageForm) {
            event.preventDefault();
            const token = imageForm.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const save = imageForm.querySelector('[type="submit"]'); save.disabled = true;
            const productId = imageForm.elements.productId.value;
            void ui.getJson(`/api/admin/store/product-images/${encodeURIComponent(productId)}`, { method: "POST", headers: { RequestVerificationToken: token }, body: new FormData(imageForm) })
                .then(result => {
                    ui.notify(result.message, "success");
                    imageForm.elements.images.value = "";
                    refreshProductDrafts();
                    return loadProductImages(productId);
                })
                .catch(error => ui.notify(error.message || "بارگذاری تصویر ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const categoryForm = event.target.closest("[data-category-content-form]");
        if (categoryForm) {
            event.preventDefault();
            const lines = value => value.split(/\r?\n/).map(line => line.trim()).filter(Boolean);
            const token = categoryForm.querySelector('[name="__RequestVerificationToken"]')?.value || "";
            const body = { intro: categoryForm.elements.intro.value, highlights: JSON.stringify(lines(categoryForm.elements.highlights.value)), specs: categoryForm.elements.specs.value };
            const save = categoryForm.querySelector('[type="submit"]'); save.disabled = true;
            void ui.getJson(`/api/admin/store/category-content/${encodeURIComponent(categoryForm.elements.key.value)}`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token }, body: JSON.stringify(body) })
                .then(result => { ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("category-content-modal"))?.hide(); })
                .catch(error => ui.notify(error.message || "ذخیرهٔ محتوای دسته ناموفق بود.", "danger"))
                .finally(() => { save.disabled = false; });
            return;
        }
        const form = event.target.closest("[data-admin-filter]");
        if (!form) return;
        event.preventDefault();
        const page = form.closest("[data-admin-page]");
        if (page?.dataset.adminPage === "catalog") void loadCatalog(page, 1);
        else if (page?.dataset.adminPage === "product-drafts") void loadProductDrafts(page, 1);
        else if (page?.dataset.adminPage === "orders") void loadOrders(page, 1);
        else if (page?.dataset.adminPage === "warehouses") void loadWarehouses(page);
        else if (page?.dataset.adminPage === "stock") void loadStock(page, 1);
        else if (page?.dataset.adminPage === "purchase-limits") void loadPurchaseLimits(page);
        else if (page?.dataset.adminPage === "orders") void loadOrders(page, 1);
        else if (page?.dataset.adminPage === "orders") void loadOrders(page, 1);
        else if (page?.dataset.adminPage === "customers") void loadCustomers(page, 1);
    });

    document.addEventListener("click", event => {
        const manageBenefits = event.target.closest("[data-product-benefits]");
        if (manageBenefits) {
            const page = manageBenefits.closest('[data-admin-section="products"]');
            const product = page?.__adminRows?.[Number(manageBenefits.dataset.productBenefits)];
            if (!product || manageBenefits.disabled) return;
            activeBenefitProductId = Number(product.id);
            activeBenefitProductName = product.name || product.code || "";
            const manager = document.querySelector("[data-product-benefits-manager]");
            const editor = manager?.querySelector("[data-product-benefit-editor]");
            if (!manager || !editor) return;
            manager.querySelector("[data-product-benefits-name]").textContent = `${activeBenefitProductName} · ${product.code || ""}`;
            editor.classList.add("d-none");
            manager.querySelector("[data-product-benefits-list-view]").classList.remove("d-none");
            window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("product-benefits-modal")).show();
            void loadProductBenefits();
            return;
        }
        const addBenefit = event.target.closest("[data-product-benefit-create]");
        if (addBenefit) { showProductBenefitEditor(); return; }
        const cancelBenefit = event.target.closest("[data-product-benefit-cancel]");
        if (cancelBenefit) {
            const manager = cancelBenefit.closest("[data-product-benefits-manager]");
            manager?.querySelector("[data-product-benefit-editor]")?.classList.add("d-none");
            manager?.querySelector("[data-product-benefits-list-view]")?.classList.remove("d-none");
            return;
        }
        const editBenefit = event.target.closest("[data-product-benefit-edit]");
        if (editBenefit) {
            const item = activeProductBenefits[Number(editBenefit.dataset.productBenefitEdit)];
            if (item) showProductBenefitEditor(item);
            return;
        }
        const toggleBenefit = event.target.closest("[data-product-benefit-toggle]");
        if (toggleBenefit) {
            const item = activeProductBenefits[Number(toggleBenefit.dataset.productBenefitToggle)];
            if (!item || toggleBenefit.disabled) return;
            toggleBenefit.disabled = true;
            const token = document.querySelector("[data-product-benefit-editor] [name=__RequestVerificationToken]")?.value || "";
            void ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(activeBenefitProductId)}/benefits/${encodeURIComponent(item.id)}`, {
                method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token },
                body: JSON.stringify({ title: item.title, detail: item.detail || "", icon: item.icon || "", sortOrder: item.sortOrder, isActive: !item.isActive })
            }).then(result => { ui.notify(result.message, "success"); return loadProductBenefits(); })
                .catch(error => ui.notify(error.message || "تغییر وضعیت مزیت ناموفق بود.", "danger"))
                .finally(() => { toggleBenefit.disabled = false; });
            return;
        }
        const deleteBenefit = event.target.closest("[data-product-benefit-delete]");
        if (deleteBenefit) {
            const item = activeProductBenefits[Number(deleteBenefit.dataset.productBenefitDelete)];
            if (!item || deleteBenefit.disabled) return;
            deleteBenefit.disabled = true;
            const token = document.querySelector("[data-product-benefit-editor] [name=__RequestVerificationToken]")?.value || "";
            void ui.getJson(`/api/admin/store/catalog/products/manage/${encodeURIComponent(activeBenefitProductId)}/benefits/${encodeURIComponent(item.id)}`, {
                method: "DELETE", headers: { RequestVerificationToken: token }
            }).then(result => { ui.notify(result.message, "success"); return loadProductBenefits(); })
                .catch(error => ui.notify(error.message || "حذف مزیت ناموفق بود.", "danger"))
                .finally(() => { deleteBenefit.disabled = false; });
            return;
        }
        const reset = event.target.closest("[data-admin-reset-filter]");
        if (!reset) return;
        const page = reset.closest("[data-admin-page]");
        const form = page?.querySelector("[data-admin-filter]");
        form?.reset();
        if (page?.dataset.adminPage === "catalog") void loadCatalog(page, 1);
        else if (page?.dataset.adminPage === "product-drafts") void loadProductDrafts(page, 1);
        else if (page?.dataset.adminPage === "warehouses") void loadWarehouses(page);
        else if (page?.dataset.adminPage === "stock") {
            const salesWarehouse = page.querySelector('[data-admin-warehouse-options] option:default');
            if (salesWarehouse) page.querySelector('[data-admin-warehouse-options]').value = salesWarehouse.value;
            const regular = page.querySelector('[data-admin-plan-options] option[data-is-regular="true"]');
            if (regular) page.querySelector('[data-admin-plan-options]').value = regular.value;
            void loadStock(page, 1);
        }
    });

    document.addEventListener("click", event => {
        const exportLink = event.target.closest("[data-stock-export]");
        if (!exportLink) return;
        const page = exportLink.closest('[data-admin-page="stock"]');
        const form = page?.querySelector("[data-admin-filter]");
        if (!form) return;
        event.preventDefault();
        const url = new URL(exportLink.href, window.location.origin);
        for (const [key, value] of new FormData(form).entries()) {
            if (!value) continue;
            if (key === "productId") url.searchParams.append(key, String(value));
            else url.searchParams.set(key, String(value));
        }
        window.location.assign(url);
    });

    window.AdminPages = Object.freeze({ initialize });
})();
