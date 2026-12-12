(() => {
    "use strict";
    const ui = window.AdminUI;
    if (!ui) return;
    const initialized = new WeakSet();
    const formRequests = new WeakMap();
    const variantRows = new WeakMap();
    const variantNames = new WeakMap();
    const fmt = new Intl.NumberFormat("fa-IR");
    const conversionFmt = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 9 });
    const configs = {
        "stock-owners": { fields: [["storeSalesPlanKey", "شناسهٔ انگلیسی", "text", true], ["displayName", "نام فارسی", "text", true], ["idStockOwnerType", "نوع", "select", true]], columns: [["storeSalesPlanKey", "شناسهٔ انگلیسی"], ["displayName", "نام فارسی"], ["warehouseLabel", "شرکت / انبار"], ["stockOwnerTypeName", "نوع"], ["isActive", "وضعیت", "active"]] },
        companies: { fields: [["code", "کد شرکت", "text", true], ["name", "نام شرکت", "text", true], ["phone", "تلفن", "text"], ["address", "آدرس", "textarea"], ["description", "توضیحات", "textarea"]], columns: [["code", "کد"], ["name", "شرکت"], ["phone", "تلفن"], ["address", "آدرس"], ["description", "توضیحات"], ["isActive", "وضعیت", "active"]] },
        warehouses: { fields: [["companyId", "شرکت", "companies", true], ["code", "کد انبار", "text", true], ["name", "نام انبار", "text", true], ["isSalesWarehouse", "انبار فروش است", "checkbox"], ["ownerSalesPlanId", "مالک پیش‌فرض انبار", "plans"]], columns: [["warehouseLabel", "شرکت / انبار"], ["isSalesWarehouse", "انبار فروش", "affects"], ["ownerSalesPlan", "مالک پیش‌فرض"], ["isActive", "وضعیت", "active"]] },
        references: { fields: [["name", "نام مرجع", "text", true], ["partyType", "نوع مرجع", "select", true], ["warehouseId", "انبار مرتبط", "warehouses"]], columns: [["name", "نام"], ["partyTypeName", "نوع"], ["idWarehouse", "شناسهٔ انبار"], ["isActive", "وضعیت", "active"]] },
        units: { fields: [["parentId", "گروه والد", "unit-groups", true], ["nameFa", "نام فارسی", "text", true], ["nameEn", "نام انگلیسی", "text"], ["isActive", "واحد فعال است", "checkbox"]], columns: [["parentName", "گروه والد"], ["nameFa", "نام فارسی"], ["nameEn", "نام انگلیسی"], ["isActive", "وضعیت", "active"]] },
        "voucher-types": { fields: [["name", "نام سند", "text", true], ["direction", "جهت سند", "select", true], ["affectsStock", "بر موجودی اثر دارد", "checkbox"]], columns: [["name", "نوع سند"], ["directionName", "جهت"], ["affectsStock", "اثر موجودی", "affects"], ["isActive", "وضعیت", "active"]] }
        ,"product-units": { fields: [["productId", "کالا", "products", true], ["unitId", "واحد", "units", true], ["conversionFactor", "ضریب تبدیل به واحد اصلی", "number", true], ["isBaseUnit", "واحد اصلی کالا", "checkbox"]], columns: [["productName", "کالا"], ["unitName", "واحد"], ["conversionFactor", "ضریب تبدیل"], ["isBaseUnit", "اصلی", "base"], ["isActive", "وضعیت", "active"]] },
        variants: { fields: [["productId", "کالا", "products", true], ["variantNameId", "نام تنوع", "variant-names", true], ["attributes", "ویژگی‌های تنوع", "attributes"], ["isDefault", "تنوع پیش‌فرض", "checkbox"]], columns: [["productName", "کالا"], ["name", "تنوع"], ["attributes", "ویژگی‌ها", "attributes"], ["createdAtUtc", "تاریخ ثبت", "date"], ["isDefault", "پیش‌فرض", "default"], ["isActive", "وضعیت", "active"]] }
    };
    const esc = value => value == null || value === "" ? "—" : String(value);
    function setStatus(page, message, error = false) {
        const target = page.querySelector("[data-definition-status]");
        if (!target) return;
        target.textContent = message;
        target.classList.toggle("text-danger", error); target.classList.toggle("text-muted", !error); target.classList.add("small");
        target.classList.toggle("d-none", !message);
    }
    function token(page) { return page.querySelector('[name="__RequestVerificationToken"]')?.value || document.querySelector('[name="__RequestVerificationToken"]')?.value || ""; }
    async function request(page, url, method = "GET", body) {
        return ui.getJson(url, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), RequestVerificationToken: token(page) }, ...(body ? { body: JSON.stringify(body) } : {}) });
    }
    function element(tag, text, cls) { const node = document.createElement(tag); if (text != null) node.textContent = text; if (cls) node.className = cls; return node; }
    function actionButton(label, iconName, cls, iconOnly = false) {
        const button = element("button", null, cls);
        button.type = "button";
        button.setAttribute("aria-label", label);
        button.title = label;
        if (iconOnly) button.dataset.adminIconOnly = "true";
        const icon = element("i", null, `fa ${iconName}`);
        icon.setAttribute("aria-hidden", "true");
        button.append(icon);
        if (!iconOnly) button.append(document.createTextNode(label));
        return button;
    }
    function appendAction(actions, button) {
        if (button.disabled && button.title) {
            const tooltip = element("span", null, "d-inline-block");
            tooltip.title = button.title;
            tooltip.setAttribute("aria-label", button.title);
            tooltip.tabIndex = 0;
            tooltip.append(button);
            actions.append(tooltip);
            return;
        }
        actions.append(button);
    }
    function active(value) { return value ? "فعال" : "غیرفعال"; }
    function renderTable(page, rows, config) {
        const head = page.querySelector("[data-definition-head]"), body = page.querySelector("[data-definition-rows]");
        const referenceType = page.querySelector("[data-reference-type-filter]")?.value;
        const productFilter = new Set([...page.querySelector("[data-variant-product-filter]")?.selectedOptions || []].map(option => option.value).filter(Boolean));
        const statusFilter = page.querySelector("[data-variant-status-filter]")?.value || "";
        const ownerTypeFilter = page.querySelector("[data-stock-owner-type-filter]")?.value || "";
        const voucherDirections = new Set([...page.querySelectorAll("[data-voucher-direction-filter]:checked")].map(input => input.dataset.voucherDirectionFilter));
        const voucherStockEffects = new Set([...page.querySelectorAll("[data-voucher-affects-filter]:checked")].map(input => input.dataset.voucherAffectsFilter === "true"));
        const visibleRows = rows.filter(item =>
            (page.dataset.definitionSection !== "references" || !referenceType || item.partyType === referenceType) &&
            (page.dataset.definitionSection !== "stock-owners" || !ownerTypeFilter || String(item.idStockOwnerType) === ownerTypeFilter) &&
            (page.dataset.definitionSection !== "variants" || ((!productFilter.size || productFilter.has(String(item.idProduct))) &&
                (!statusFilter || item.isActive === (statusFilter === "active")))) &&
            (page.dataset.definitionSection !== "voucher-types" ||
                (voucherDirections.has(item.direction) && voucherStockEffects.has(Boolean(item.affectsStock)))));
        ui.destroyDataTable(page.querySelector("[data-admin-datatable]"));
        head.replaceChildren(); body.replaceChildren();
        const tr = document.createElement("tr");
        for (const [, label] of config.columns) tr.append(element("th", label));
        tr.prepend(element("th", "عملیات")); head.append(tr);
        for (const item of visibleRows) {
            const row = document.createElement("tr");
            if (page.dataset.definitionSection === "variants") row.dataset.adminGroupKey = String(item.idProduct);
            for (const [key, , format] of config.columns) {
                let value = item[key];
                if (key === "productName" && page.dataset.definitionSection === "variants") {
                    const cell = element("td");
                    cell.dataset.order = `${esc(value)} (${item.idProduct})`;
                    cell.append(element("span", esc(value), "d-block"));
                    if (item.productCode) cell.append(document.createTextNode(" "), element("small", `کد: ${item.productCode}`, "text-muted d-block"));
                    row.append(cell);
                    continue;
                }
                if (key === "warehouseLabel") value = page.dataset.definitionSection === "stock-owners"
                    ? (item.warehouseLabel || "بدون تخصیص به انبار")
                    : `${item.companyName} / ${item.name}`;
                if (format === "active" && page.dataset.definitionSection === "voucher-types") {
                    const cell = element("td", null, "text-center");
                    const switchLabel = element("label", null, "d-inline-flex align-items-center gap-2 mb-0");
                    const toggle = element("input");
                    toggle.type = "checkbox"; ui.initStatusSwitch(toggle); toggle.checked = Boolean(item.isActive);
                    toggle.setAttribute("aria-label", `${toggle.checked ? "غیرفعال‌کردن" : "فعال‌کردن"} ${item.name}`);
                    toggle.disabled = page.dataset.canEdit !== "true" || page.dataset.canDeactivate !== "true";
                    toggle.addEventListener("change", async () => {
                        const nextActive = toggle.checked;
                        toggle.disabled = true;
                        const approved = await ui.confirm(`نوع سند «${item.name}» ${nextActive ? "فعال" : "غیرفعال"} شود؟`);
                        if (!approved) { toggle.checked = !nextActive; toggle.disabled = false; return; }
                        try {
                            const result = nextActive
                                ? await request(page, `${page.dataset.api}/voucher-types/${item.id}`, "PUT", { name: item.name, direction: item.direction, affectsStock: item.affectsStock, isActive: true })
                                : await request(page, `${page.dataset.api}/voucher-types/${item.id}/deactivate`, "POST", {});
                            ui.notify(result.message, "success"); await load(page);
                        } catch (error) {
                            toggle.checked = !nextActive;
                            ui.notify(error.message, "danger");
                        } finally { if (toggle.isConnected) toggle.disabled = false; }
                    });
                    switchLabel.append(toggle, element("span", active(item.isActive), "small"));
                    cell.append(switchLabel); row.append(cell); continue;
                }
                if (format === "active") value = active(value);
                if (format === "date") value = value ? ui.formatDateTime(value) : "—";
                if (format === "default") value = value ? "پیش‌فرض" : "خیر";
                if (format === "yesno") value = value ? "بله" : "خیر";
                if (format === "affects") value = value ? "دارد" : "ندارد";
                if (format === "base") value = value ? "واحد اصلی" : "واحد فرعی";
                if (format === "attributes") value = Array.isArray(value) ? value.map(attribute => `${attribute.label}: ${attribute.display}`).join("، ") : "—";
                const cell = element("td", esc(value));
                if (page.dataset.definitionSection === "voucher-types" && key === "affectsStock") cell.dataset.order = item.affectsStock ? "0" : "1";
                row.append(cell);
            }
            const actions = element("td", null, "text-nowrap");
            if (item.isActive === false && page.dataset.definitionSection === "units" && page.dataset.canEdit === "true") {
                const activate = actionButton("فعال‌سازی", "fa-toggle-on", "btn btn-sm btn-outline-success");
                activate.addEventListener("click", async () => {
                    if (activate.disabled) return;
                    activate.disabled = true;
                    try { const result = await request(page, `${page.dataset.api}/units/${item.id}`, "PUT", { code: item.code, name: item.name, isActive: true }); ui.notify(result.message, "success"); await load(page); }
                    catch (error) { ui.notify(error.message, "danger"); }
                    finally { activate.disabled = false; }
                });
                actions.append(activate);
            }
            if (item.isActive === false && page.dataset.definitionSection === "warehouses" && page.dataset.canEdit === "true") {
                const activate = actionButton("فعال‌سازی و ویرایش", "fa-toggle-on", "btn btn-sm btn-outline-success");
                activate.addEventListener("click", () => void openForm(page, item, config).catch(error => ui.notify(error.message || "بازکردن فرم ناموفق بود.", "danger")));
                actions.append(activate);
            }
            if (item.isActive === false && page.dataset.definitionSection === "variants" && page.dataset.canEdit === "true") {
                const activate = actionButton("فعال‌سازی", "fa-toggle-on", "btn btn-sm btn-outline-success");
                activate.title = `فعال‌سازی دوبارهٔ تنوع «${item.name}» برای کالای «${item.productName}».`;
                activate.addEventListener("click", async () => {
                    activate.disabled = true;
                    try { const result = await request(page, `${page.dataset.api}/variants/${item.id}/activate`, "POST", {}); ui.notify(result.message, "success"); await load(page); }
                    catch (error) { ui.notify(error.message, "danger"); }
                    finally { activate.disabled = false; }
                });
                actions.append(activate);
            }
            if (item.isActive !== false || page.dataset.definitionSection === "voucher-types") {
                if (page.dataset.canEdit === "true") {
                    const edit = actionButton("ویرایش", "fa-pen-to-square", "btn btn-sm btn-default me-1", page.dataset.definitionSection === "variants");
                    if (page.dataset.definitionSection === "variants") edit.title = `ویرایش مشخصات تنوع «${item.name}» برای کالای «${item.productName}».`;
                    edit.addEventListener("click", () => void openForm(page, item, config).catch(error => ui.notify(error.message || "بازکردن فرم ناموفق بود.", "danger")));
                    actions.append(edit);
                }
                if (page.dataset.canDeactivate === "true" && !["stock-owners", "voucher-types"].includes(page.dataset.definitionSection)) {
                const deactivate = actionButton("غیرفعال‌سازی", "fa-toggle-off", "btn btn-sm btn-outline-danger");
                if (page.dataset.definitionSection === "variants" && item.canDeactivate !== true) {
                    deactivate.disabled = true;
                    deactivate.title = item.deactivateBlockReason || "این تنوع قابل غیرفعال‌سازی نیست.";
                    deactivate.setAttribute("aria-label", deactivate.title);
                } else if (page.dataset.definitionSection === "variants") {
                    deactivate.title = `غیرفعال‌سازی تنوع «${item.name}». سوابق آن حفظ می‌شود.`;
                    deactivate.dataset.adminConfirm = `تنوع «${item.name}» از کالای «${item.productName}» غیرفعال شود؟ سابقه حفظ می‌شود.`;
                }
                deactivate.addEventListener("click", async () => {
                    if (deactivate.disabled) return;
                    deactivate.disabled = true;
                    try { const result = await request(page, `${page.dataset.api}/${page.dataset.definitionSection}/${item.id}/deactivate`, "POST", {}); ui.notify(result.message, "success"); await load(page); }
                    catch (error) { ui.notify(error.message, "danger"); }
                    finally { deactivate.disabled = false; }
                });
                if (page.dataset.definitionSection === "variants") appendAction(actions, deactivate);
                else actions.append(deactivate);
                }
            }
            if (page.dataset.definitionSection === "stock-owners" && item.idStockOwnerType === 2 && page.dataset.canDelete === "true") {
                const remove = actionButton("حذف", "fa-trash", "btn btn-sm btn-outline-danger ms-1", true);
                remove.disabled = item.canDelete !== true;
                if (remove.disabled) {
                    remove.title = item.deleteBlockReason || "این مالک قابل حذف نیست.";
                    remove.setAttribute("aria-label", remove.title);
                } else {
                    remove.dataset.adminConfirm = `مالک «${item.displayName}» برای همیشه حذف شود؟`;
                    remove.addEventListener("click", async () => {
                        if (remove.disabled) return;
                        remove.disabled = true;
                        try { const result = await request(page, `${page.dataset.api}/stock-owners/${item.id}`, "DELETE"); ui.notify(result.message, "success"); await load(page); }
                        catch (error) { ui.notify(error.message, "danger"); }
                        finally { if (remove.isConnected) remove.disabled = false; }
                    });
                }
                appendAction(actions, remove);
            }
            if (page.dataset.definitionSection === "voucher-types" && page.dataset.canDelete === "true") {
                const remove = actionButton("حذف", "fa-trash", "btn btn-sm btn-outline-danger ms-1");
                remove.disabled = item.canDelete !== true;
                if (remove.disabled) {
                    remove.title = item.deleteBlockReason || "این نوع سند قابل حذف نیست.";
                    remove.setAttribute("aria-label", remove.title);
                } else {
                    remove.dataset.adminConfirm = `نوع سند «${item.name}» برای همیشه حذف شود؟`;
                    remove.addEventListener("click", async () => {
                        if (remove.disabled) return;
                        remove.disabled = true;
                        try { const result = await request(page, `${page.dataset.api}/voucher-types/${item.id}`, "DELETE"); ui.notify(result.message, "success"); await load(page); }
                        catch (error) { ui.notify(error.message, "danger"); }
                        finally { if (remove.isConnected) remove.disabled = false; }
                    });
                }
                appendAction(actions, remove);
            }
            if (page.dataset.definitionSection === "warehouses" && page.dataset.canDelete === "true") {
                const remove = actionButton("حذف", "fa-trash", "btn btn-sm btn-outline-danger ms-1", true);
                remove.disabled = item.canDelete !== true;
                if (!item.canDelete) {
                    remove.title = item.deleteBlockReason || "این انبار استفاده شده و قابل حذف نیست.";
                    remove.setAttribute("aria-label", remove.title);
                } else {
                    remove.title = `حذف دائمی انبار «${item.name}» از شرکت «${item.companyName}».`;
                    remove.dataset.adminConfirm = `انبار «${item.name}» از شرکت «${item.companyName}» برای همیشه حذف شود؟`;
                    remove.addEventListener("click", async () => {
                        if (remove.disabled) return;
                        remove.disabled = true;
                        try {
                            const result = await request(page, `${page.dataset.api}/warehouses/${item.id}`, "DELETE");
                            ui.notify(result.message, "success");
                            await load(page);
                        } catch (error) { ui.notify(error.message, "danger"); }
                        finally { if (remove.isConnected) remove.disabled = false; }
                    });
                }
                appendAction(actions, remove);
            }
            if (page.dataset.definitionSection === "variants" && page.dataset.canDelete === "true") {
                const remove = actionButton("حذف", "fa-trash", "btn btn-sm btn-outline-danger ms-1", true);
                remove.disabled = item.canDelete !== true;
                if (!item.canDelete) {
                    remove.title = item.deleteBlockReason || "این تنوع استفاده شده و قابل حذف نیست.";
                    remove.setAttribute("aria-label", remove.title);
                } else {
                    remove.title = `حذف دائمی تنوع «${item.name}» از کالای «${item.productName}».`;
                    remove.dataset.adminConfirm = `تنوع «${item.name}» از کالای «${item.productName}» همراه قیمت‌ها، طرح‌ها و اقلام سبد مرتبط برای همیشه حذف شود؟`;
                    remove.addEventListener("click", async () => {
                        if (remove.disabled) return;
                        remove.disabled = true;
                        try {
                            const result = await request(page, `${page.dataset.api}/variants/${item.id}`, "DELETE");
                            ui.notify(result.message, "success");
                            await load(page);
                        } catch (error) { ui.notify(error.message, "danger"); }
                        finally { if (remove.isConnected) remove.disabled = false; }
                    });
                }
                appendAction(actions, remove);
            }
            row.prepend(actions); body.append(row);
        }
        const table = page.querySelector("[data-admin-datatable]");
        if (page.dataset.definitionSection === "voucher-types") { table.dataset.adminGroupColumn = "2"; table.dataset.adminOrderColumn = "3"; }
        if (page.dataset.definitionSection === "variants") { table.dataset.adminGroupColumn = "1"; table.dataset.adminGroupsCollapsed = "true"; }
        ui.refreshDataTable(table);
        setStatus(page, visibleRows.length ? "" : (referenceType ? "مرجعی با این نوع پیدا نشد." : (productFilter.size || statusFilter) ? "تنوعی با این فیلترها پیدا نشد." : "موردی ثبت نشده است."));
    }
    function renderProductUnitTree(page, rows, config) {
        const tree = page.querySelector("[data-product-unit-tree]");
        ui.destroyDataTable(page.querySelector("[data-admin-datatable]"));
        tree.replaceChildren();
        const products = new Map();
        for (const row of rows) {
            if (!products.has(row.idProduct)) products.set(row.idProduct, { name: row.productName, units: [] });
            products.get(row.idProduct).units.push(row);
        }
        for (const [productId, product] of products) {
            const branch = element("details", null, "list-group-item p-0 mb-2 border rounded");
            const summary = element("summary", null, "d-flex align-items-center justify-content-between gap-2 px-3 py-2 fw-semibold");
            summary.append(element("span", product.name || `کالا ${fmt.format(productId)}`));
            summary.append(element("span", `${fmt.format(product.units.length)} واحد`, "badge bg-light text-dark"));
            branch.append(summary);
            const children = element("ul", null, "list-group list-group-flush px-4 pb-2");
            for (const item of product.units) {
                const node = element("li", null, "list-group-item d-flex flex-wrap align-items-center justify-content-between gap-2");
                const description = element("div", null, "d-flex flex-column");
                description.append(element("span", item.unitName || "واحد نامشخص", "fw-semibold"));
                description.append(element("small", `مسیر: ${product.name || `کالا ${fmt.format(productId)}`} / ${item.unitName || "واحد نامشخص"}`, "small text-muted"));
                description.append(element("span", item.isBaseUnit
                    ? "واحد پایه · ضریب ۱"
                    : `ضریب ثبت‌شده: ${conversionFmt.format(Number(item.conversionFactor))}`, "small text-muted"));
                if (item.isActive === false) description.append(element("span", "غیرفعال", "small text-danger"));
                node.append(description);
                const actions = element("div", null, "d-flex flex-wrap gap-1");
                if (item.isActive !== false && page.dataset.canEdit === "true") {
                    const edit = actionButton("ویرایش", "fa-pen-to-square", "btn btn-sm btn-default");
                    edit.addEventListener("click", () => void openForm(page, item, config).catch(error => ui.notify(error.message || "بازکردن فرم ناموفق بود.", "danger")));
                    actions.append(edit);
                }
                if (item.isActive !== false && !item.isBaseUnit && page.dataset.canDeactivate === "true") {
                    const deactivate = actionButton("غیرفعال‌سازی", "fa-toggle-off", "btn btn-sm btn-outline-danger");
                    deactivate.dataset.adminConfirm = "این واحد تبدیل غیرفعال شود؟ سابقه حفظ می‌شود.";
                    deactivate.addEventListener("click", async () => {
                        if (deactivate.disabled) return;
                        deactivate.disabled = true;
                        try {
                            const result = await request(page, `${page.dataset.api}/product-units/${item.id}/deactivate`, "POST", {});
                            ui.notify(result.message, "success");
                            await load(page);
                        } catch (error) { ui.notify(error.message, "danger"); }
                        finally { deactivate.disabled = false; }
                    });
                    actions.append(deactivate);
                }
                if (actions.childElementCount) node.append(actions);
                children.append(node);
            }
            branch.append(children);
            tree.append(branch);
        }
        setStatus(page, rows.length ? "" : "واحد غیرفعالی در تاریخچه ثبت نشده است.");
    }
    function renderUnitTree(page, groups, units) {
        const tree = page.querySelector("[data-unit-tree]");
        tree.replaceChildren();
        tree.setAttribute("role", "tree");
        const groupsByParent = new Map();
        const unitsByParent = new Map();
        for (const group of groups) {
            const key = group.idParent == null ? "root" : String(group.idParent);
            if (!groupsByParent.has(key)) groupsByParent.set(key, []);
            groupsByParent.get(key).push(group);
        }
        for (const unit of units) {
            const key = unit.idParent == null ? "root" : String(unit.idParent);
            if (!unitsByParent.has(key)) unitsByParent.set(key, []);
            unitsByParent.get(key).push(unit);
        }
        const groupById = new Map(groups.map(group => [String(group.id), group]));
        const updateGroupAvailability = group => {
            const node = [...tree.querySelectorAll("[data-unit-group-id]")].find(item => item.dataset.unitGroupId === String(group.id));
            if (!node) return;
            const activeMemberCount = (unitsByParent.get(String(group.id)) || []).filter(unit => unit.isActive).length;
            const status = node.querySelector(":scope > .admin-permission-row [data-unit-group-status]");
            const warning = node.querySelector(":scope > .admin-permission-row [data-group-blocked]");
            const label = node.querySelector(":scope > .admin-permission-row [data-unit-group-label]");
            const reason = activeMemberCount ? `برای غیرفعال‌کردن گروه، ${fmt.format(activeMemberCount)} واحد فعال را به گروه دیگری منتقل یا غیرفعال کنید.` : "";
            const canToggle = group.isActive
                ? page.dataset.canDeactivate === "true" && activeMemberCount === 0
                : page.dataset.canEdit === "true";
            status.disabled = !canToggle;
            status.dataset.blocked = String(Boolean(group.isActive && activeMemberCount));
            status.title = reason;
            status.setAttribute("aria-label", `${group.isActive ? "غیرفعال‌کردن" : "فعال‌کردن"} ${group.name}`);
            label.textContent = `${group.name}${group.isActive ? "" : " · غیرفعال"} (${fmt.format((groupsByParent.get(String(group.id)) || []).length)} زیرگروه · ${fmt.format((unitsByParent.get(String(group.id)) || []).length)} واحد)`;
            if (group.isActive) status.dataset.adminConfirm = "گروه واحد غیرفعال شود؟ گروه دارای واحد فعال قابل غیرفعال‌سازی نیست.";
            else delete status.dataset.adminConfirm;
            if (warning) { warning.textContent = reason; warning.hidden = !reason; }
        };
        const makeRow = (parent, label, active, toggleLabel, toggleUrl, toggleBody, canToggle, editHandler = null, disabledReason = "", displayLabel = () => label, onStatusChange = null, statusDataAttribute = "", deleteOptions = null) => {
            const row = element("div", null, "admin-permission-row");
            const children = parent.querySelector(":scope > ul[role=group]");
            if (children) {
                const expand = element("button", null, "admin-permission-toggle");
                expand.type = "button"; expand.setAttribute("aria-expanded", "false"); expand.setAttribute("aria-label", `بازکردن ${label}`);
                expand.append(element("span", "›", "admin-permission-chevron"));
                expand.addEventListener("click", () => {
                    const open = expand.getAttribute("aria-expanded") !== "true";
                    expand.setAttribute("aria-expanded", String(open));
                    expand.setAttribute("aria-label", `${open ? "بستن" : "بازکردن"} ${label}`);
                    parent.setAttribute("aria-expanded", String(open));
                    children.hidden = !open;
                });
                row.append(expand);
            } else row.append(element("span", null, "admin-permission-toggle-spacer"));
            const status = element("button", null, "admin-unit-tree-status");
            status.type = "button"; status.setAttribute("role", "checkbox"); status.setAttribute("aria-checked", String(Boolean(active)));
            let isActive = Boolean(active);
            const toggleAllowed = () => typeof canToggle === "function" ? canToggle(isActive) : canToggle;
            if (statusDataAttribute) status.setAttribute(statusDataAttribute, "");
            status.setAttribute("aria-label", `${active ? "غیرفعال‌کردن" : "فعال‌کردن"} ${label}`);
            status.disabled = !toggleAllowed();
            if (disabledReason) status.title = disabledReason;
            if (isActive) status.dataset.adminConfirm = toggleLabel;
            status.addEventListener("click", async () => {
                if (!toggleAllowed()) return;
                status.disabled = true;
                try {
                    const url = typeof toggleUrl === "function" ? toggleUrl(isActive) : toggleUrl;
                    const result = await request(page, url, isActive ? "POST" : "PUT", isActive ? {} : toggleBody);
                    isActive = !isActive;
                    onStatusChange?.(isActive);
                    status.setAttribute("aria-checked", String(isActive));
                    status.setAttribute("aria-label", `${isActive ? "غیرفعال‌کردن" : "فعال‌کردن"} ${displayLabel()}`);
                    if (isActive) status.dataset.adminConfirm = toggleLabel;
                    else delete status.dataset.adminConfirm;
                    choice.textContent = displayLabel();
                    ui.notify(result.message, "success");
                } catch (error) { ui.notify(error.message, "danger"); }
                finally { if (status.isConnected) status.disabled = !toggleAllowed(); }
            });
            const choice = element("span", displayLabel(), "admin-permission-name flex-grow-1");
            if (statusDataAttribute) choice.dataset.unitGroupLabel = "";
            row.append(status, choice);
            if (disabledReason) {
                const note = element("small", disabledReason, "text-warning-emphasis");
                note.dataset.groupBlocked = "";
                row.append(note);
            }
            if (editHandler) {
                const edit = actionButton("ویرایش", "fa-pen-to-square", "btn btn-sm btn-default");
                edit.addEventListener("click", editHandler);
                row.append(edit);
            }
            if (deleteOptions?.canDelete && page.dataset.canDelete === "true") {
                const remove = actionButton("حذف", "fa-trash", "btn btn-sm btn-outline-danger");
                remove.dataset.adminConfirm = deleteOptions.confirmMessage;
                remove.addEventListener("click", async () => {
                    if (remove.disabled) return;
                    remove.disabled = true;
                    try {
                        const result = await request(page, deleteOptions.url, "DELETE");
                        deleteOptions.onDelete?.();
                        parent.remove();
                        ui.notify(result.message, "success");
                    } catch (error) { ui.notify(error.message, "danger"); }
                    finally { remove.disabled = false; }
                });
                row.append(remove);
            }
            const childList = parent.querySelector(":scope > ul[role=group]");
            if (childList) parent.insertBefore(row, childList);
            else parent.append(row);
        };
        const appendGroup = (group, container) => {
            const childGroups = groupsByParent.get(String(group.id)) || [];
            const members = unitsByParent.get(String(group.id)) || [];
            const activeMemberCount = members.filter(unit => unit.isActive).length;
            const blockedMessage = activeMemberCount
                ? `برای غیرفعال‌کردن گروه، ${fmt.format(activeMemberCount)} واحد فعال را به گروه دیگری منتقل یا غیرفعال کنید.`
                : "";
            const node = element("li", null, "admin-permission-node"); node.setAttribute("role", "treeitem"); node.setAttribute("aria-expanded", "false");
            const children = element("ul", null, "admin-permission-list"); children.setAttribute("role", "group"); children.hidden = true;
            node.append(children);
            node.dataset.unitGroupId = String(group.id);
            const groupLabel = () => `${group.name}${group.isActive ? "" : " · غیرفعال"} (${fmt.format(childGroups.length)} زیرگروه · ${fmt.format(members.length)} واحد)`;
            makeRow(node, group.name, group.isActive,
                "گروه واحد غیرفعال شود؟ گروه دارای واحد فعال قابل غیرفعال‌سازی نیست.", isActive => `${page.dataset.api}/unit-groups/${group.id}${isActive ? "/deactivate" : ""}`,
                { name: group.name, nameEn: group.nameEn, sortOrder: group.sortOrder, isActive: true },
                active => active
                    ? page.dataset.canDeactivate === "true" && members.filter(unit => unit.isActive).length === 0
                    : page.dataset.canEdit === "true",
                page.dataset.canEdit === "true" ? () => {
                    const form = document.querySelector("[data-unit-group-form]");
                    form.elements.id.value = group.id; form.elements.name.value = group.name; form.elements.nameEn.value = group.nameEn || "";
                    form.elements.sortOrder.value = group.sortOrder;
                    document.getElementById("unit-group-modal-title").textContent = "ویرایش گروه واحد";
                    window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("unit-group-modal")).show();
                    document.getElementById("unit-group-modal").addEventListener("shown.bs.modal", () => form.elements.name.focus(), { once: true });
                } : null, blockedMessage, groupLabel,
                isActive => { group.isActive = isActive; updateGroupAvailability(group); }, "data-unit-group-status",
                { canDelete: group.canDelete, url: `${page.dataset.api}/unit-groups/${group.id}`, confirmMessage: `گروه «${group.name}» برای همیشه حذف شود؟`, onDelete: () => { const index = groups.indexOf(group); if (index >= 0) groups.splice(index, 1); } });
            updateGroupAvailability(group);
            for (const childGroup of childGroups) appendGroup(childGroup, children);
            for (const unit of members) appendUnit(unit, children);
            if (!childGroups.length && !members.length) children.append(element("li", "زیرگروه یا واحدی ثبت نشده است.", "admin-permission-node text-muted"));
            node.append(children); container.append(node);
        };
        const appendUnit = (unit, container) => {
            const node = element("li", null, "admin-permission-node"); node.setAttribute("role", "treeitem");
            const unitLabel = () => `${unit.nameFa}${unit.nameEn ? ` / ${unit.nameEn}` : ""}${unit.isActive ? "" : " · غیرفعال"}`;
            makeRow(node, unit.nameFa, unit.isActive,
                "این واحد غیرفعال شود؟ واحد مورد استفادهٔ کالا غیرفعال نمی‌شود.", isActive => `${page.dataset.api}/units/${unit.id}${isActive ? "/deactivate" : ""}`,
                { nameFa: unit.nameFa, nameEn: unit.nameEn, parentId: unit.idParent, isActive: true },
                active => active ? page.dataset.canDeactivate === "true" : page.dataset.canEdit === "true",
                page.dataset.canEdit === "true" ? () => void openForm(page, unit, configs.units).catch(error => ui.notify(error.message || "بازکردن فرم ناموفق بود.", "danger")) : null,
                "", unitLabel, isActive => {
                    unit.isActive = isActive;
                    const parentGroup = groupById.get(String(unit.idParent));
                    if (parentGroup) updateGroupAvailability(parentGroup);
                }, "", { canDelete: unit.canDelete, url: `${page.dataset.api}/units/${unit.id}`, confirmMessage: `واحد «${unit.nameFa}» برای همیشه حذف شود؟`, onDelete: () => {
                    const members = unitsByParent.get(String(unit.idParent)) || [];
                    const index = members.indexOf(unit); if (index >= 0) members.splice(index, 1);
                    const allIndex = units.indexOf(unit); if (allIndex >= 0) units.splice(allIndex, 1);
                    const parentGroup = groupById.get(String(unit.idParent));
                    if (parentGroup) updateGroupAvailability(parentGroup);
                } });
            container.append(node);
        };
        const roots = element("ul", null, "admin-permission-list"); roots.setAttribute("role", "group");
        for (const group of groupsByParent.get("root") || []) appendGroup(group, roots);
        const ungrouped = units.filter(unit => unit.idParent == null);
        if (ungrouped.length) {
            const section = element("li", null, "admin-permission-node"); section.setAttribute("role", "treeitem");
            const children = element("ul", null, "admin-permission-list"); children.setAttribute("role", "group");
            section.append(children);
            makeRow(section, "واحدهای بدون گروه والد", true, "", "", {}, false);
            for (const unit of ungrouped) appendUnit(unit, children);
            roots.append(section);
        }
        tree.append(roots);
        setStatus(page, groups.length || units.length ? "" : "گروهی تعریف نشده است.");
    }
    function addField(host, field, data, lookups, variantTree = [], page = null) {
        const [key, label, type = "text", required = false, choices = []] = field;
        const wrap = element("div", null, "mb-3");
        if (type === "variant-name-tree") {
            const caption = element("div", "نام‌های تنوع", "form-label");
            const hint = element("div", "با انتخاب هر گروه، خود گروه و همهٔ زیرمجموعه‌های آن انتخاب می‌شوند؛ ویژگی‌ها برای همه یکسان ثبت می‌شوند.", "form-text mb-2");
            const tree = element("div", null, "admin-permission-tree border rounded p-2 overflow-auto");
            tree.style.maxHeight = "240px";
            tree.setAttribute("role", "tree"); tree.setAttribute("aria-label", "نام‌های تنوع");
            const nodes = (lookups.variantNames || []).filter(node => node.isActive);
            const appendNodes = parentId => {
                const list = element("ul", null, "admin-permission-list"); list.setAttribute("role", "group");
                for (const node of nodes.filter(item => String(item.idParent ?? "") === String(parentId ?? ""))) {
                    const item = element("li", null, "admin-permission-node"); item.setAttribute("role", "treeitem");
                    const row = element("div", null, "admin-permission-row");
                    const children = appendNodes(node.id);
                    if (children.childElementCount) {
                        const toggle = element("button", null, "admin-permission-toggle"); toggle.type = "button";
                        toggle.setAttribute("aria-expanded", "false"); toggle.setAttribute("aria-label", `بازکردن ${node.name}`);
                        item.setAttribute("aria-expanded", "false"); children.hidden = true;
                        toggle.append(element("span", "›", "admin-permission-chevron"));
                        toggle.addEventListener("click", () => {
                            const open = toggle.getAttribute("aria-expanded") !== "true";
                            toggle.setAttribute("aria-expanded", String(open)); toggle.setAttribute("aria-label", `${open ? "بستن" : "بازکردن"} ${node.name}`);
                            item.setAttribute("aria-expanded", String(open)); children.hidden = !open;
                        });
                        row.append(toggle);
                    } else row.append(element("span", null, "admin-permission-toggle-spacer"));
                    const choice = element("label", null, "admin-permission-choice");
                    const checkbox = element("input", null, "admin-permission-checkbox");
                    checkbox.type = "checkbox"; checkbox.value = String(node.id); checkbox.id = `variant-name-choice-${node.id}`; checkbox.dataset.variantNameChoice = "";
                    checkbox.addEventListener("change", () => {
                        checkbox.indeterminate = false;
                        for (const descendant of children.querySelectorAll("[data-variant-name-choice]")) { descendant.checked = checkbox.checked; descendant.indeterminate = false; }
                        let parent = item.parentElement?.closest(".admin-permission-node");
                        while (parent) {
                            const parentCheckbox = parent.querySelector(":scope > .admin-permission-row [data-variant-name-choice]");
                            const childCheckboxes = [...parent.querySelectorAll(":scope > .admin-permission-list > .admin-permission-node > .admin-permission-row [data-variant-name-choice]")];
                            if (!checkbox.checked) parentCheckbox.checked = false;
                            parentCheckbox.indeterminate = !parentCheckbox.checked && childCheckboxes.some(child => child.checked || child.indeterminate);
                            parent = parent.parentElement?.closest(".admin-permission-node");
                        }
                    });
                    choice.append(checkbox, element("span", node.name, "admin-permission-name")); row.append(choice); item.append(row);
                    if (children.childElementCount) item.append(children);
                    list.append(item);
                }
                return list;
            };
            const roots = appendNodes(null);
            if (roots.childElementCount) tree.append(roots);
            else tree.append(element("div", "نام تنوع فعالی تعریف نشده است.", "text-muted"));
            wrap.append(caption, hint, tree); host.append(wrap); return;
        }
        if (type === "attributes") {
            const caption = element("label", label, "form-label");
            caption.id = "definition-attributes-label";
            const list = element("div", null, "d-grid gap-2");
            list.dataset.variantAttributes = "";
            list.setAttribute("aria-labelledby", caption.id);
            for (const attribute of Array.isArray(data[key]) ? data[key] : []) addVariantAttributeRow(list, variantTree, attribute);
            const add = actionButton("افزودن ویژگی", "fa-plus", "btn btn-sm btn-outline-primary mt-2");
            add.disabled = variantTree.length === 0;
            add.onclick = () => addVariantAttributeRow(list, variantTree);
            wrap.append(caption, list, add);
            host.append(wrap);
            return;
        }
        if (type === "variant-names") {
            const control = element("select", null, "form-select");
            control.name = key; control.id = `definition-${key}`; control.required = required;
            control.append(new Option("انتخاب نام تنوع", ""));
            for (const item of lookups.variantNames || []) if (item.isActive || String(item.id) === String(data[key] ?? ""))
                control.add(new Option(variantNamePath(lookups.variantNames, item.id), String(item.id)));
            control.value = data[key] == null ? "" : String(data[key]);
            const caption = element("label", label, "form-label"); caption.htmlFor = control.id;
            if (key === "ownerSalesPlanId" && page?.dataset.stockOwnersUrl) {
                const captionRow = element("div", null, "d-flex align-items-center justify-content-between gap-2");
                const link = element("a", "تعریف مالک‌ها", "small");
                link.href = page.dataset.stockOwnersUrl;
                link.target = "_blank";
                link.rel = "noopener noreferrer";
                captionRow.append(caption, link);
                wrap.append(captionRow, control);
            } else {
                wrap.append(caption, control);
            }
            host.append(wrap); return;
        }
        if (type === "checkbox") {
            const check = element("input", null, "form-check-input"); check.type = "checkbox"; ui.initStatusSwitch(check); check.name = key; check.checked = Boolean(data[key]); check.id = `definition-${key}`;
            const caption = element("label", label, "form-check-label"); caption.htmlFor = check.id; wrap.className = "form-check mb-3"; wrap.append(check, caption);
        } else {
            const control = ["select", "warehouses", "products", "units", "companies", "plans", "unit-groups"].includes(type) ? element("select", null, "form-select") : type === "textarea" ? element("textarea", null, "form-control") : element("input", null, "form-control");
            if (type === "product-fixed") {
                const product = (lookups.products || []).find(item => String(item.id) === String(data[key] ?? ""));
                control.id = `definition-${key}`;
                const caption = element("label", label, "form-label"); caption.htmlFor = control.id;
                control.removeAttribute("name"); control.type = "text"; control.readOnly = true; control.value = product?.name || data.productName || "کالای ثبت‌شده";
                const id = element("input"); id.type = "hidden"; id.name = key; id.value = data[key] ?? "";
                wrap.append(caption, control, id); host.append(wrap); return;
            }
            control.name = key; control.id = `definition-${key}`; control.required = required;
            if (type === "select") {
                const empty = element("option", "انتخاب کنید"); empty.value = ""; control.append(empty);
                for (const [value, name] of (key === "partyType" ? (lookups.partyTypes || []).map(item => [item.code, item.name]) : key === "idStockOwnerType" ? (lookups.stockOwnerTypes || []).map(item => [item.id, item.name]) : key === "direction" ? (lookups.voucherDirections || []).map(item => [item.code, item.name]) : choices)) { const option = element("option", name); option.value = value; control.append(option); }
            }
            if (["warehouses", "products", "units", "companies", "plans", "unit-groups"].includes(type)) {
                const choices = type === "warehouses" ? lookups.warehouses : (lookups[type] || []);
                const empty = element("option", type === "warehouses" ? "بدون انبار مرتبط" : "انتخاب کنید"); empty.value = ""; control.append(empty);
                for (const row of choices.filter(row => row.isActive !== false || String(row.id) === String(data[key] ?? ""))) { const option = element("option", `${row.name || row.displayName}${row.isActive === false ? " (غیرفعال)" : ""}`); option.value = row.id; control.append(option); }
            }
            if (type === "text") control.type = "text";
            if (type === "textarea") control.rows = 4;
            if (type === "number") { control.type = "number"; control.min = key === "conversionFactor" ? "0.000000001" : "1"; control.step = key === "conversionFactor" ? "any" : "1"; if (key === "conversionFactor") control.max = "999999999.999999999"; }
            if (type === "select" || ["warehouses", "products", "units", "companies", "plans", "unit-groups"].includes(type)) control.value = data[key] == null ? "" : String(data[key]);
            else control.value = data[key] ?? (key === "conversionFactor" ? "1" : "");
            const caption = element("label", label, "form-label"); caption.htmlFor = control.id; wrap.append(caption, control);
        }
        host.append(wrap);
    }
    function addVariantAttributeRow(list, tree, data = {}) {
        if (list.childElementCount >= 12) { ui.notify("برای هر تنوع حداکثر ۱۲ ویژگی ثبت می‌شود.", "danger"); return; }
        const row = element("div", null, "border rounded p-2");
        row.dataset.variantAttribute = "";
        const grid = element("div", null, "row g-2");
        const attributeSelect = element("select", null, "form-select form-select-sm");
        attributeSelect.dataset.attributeField = "attributeId"; attributeSelect.setAttribute("aria-label", "ویژگی تنوع");
        const valueSelect = element("select", null, "form-select form-select-sm");
        valueSelect.dataset.attributeField = "valueId"; valueSelect.setAttribute("aria-label", "مقدار ویژگی");
        const valueSwatch = element("span", null, "admin-variant-value-swatch");
        valueSwatch.setAttribute("aria-hidden", "true");
        valueSwatch.style.cssText = "display:inline-block;width:1rem;height:1rem;flex:0 0 1rem;border-radius:50%;border:1px solid #94a3b8;vertical-align:middle";
        const updateValueSwatch = () => {
            const selectedValue = tree.find(item => String(item.id) === String(attributeSelect.value))?.values
                ?.find(item => String(item.id) === String(valueSelect.value));
            const hexCode = selectedValue?.hexCode || "";
            valueSwatch.hidden = !/^#[0-9a-f]{6}$/i.test(hexCode);
            if (!valueSwatch.hidden) valueSwatch.style.backgroundColor = hexCode;
        };
        const fillValues = selectedId => {
            valueSelect.replaceChildren();
            const placeholder = element("option", tree.length ? "انتخاب مقدار" : "ابتدا کالایی با درخت تنوع انتخاب کنید"); placeholder.value = ""; valueSelect.append(placeholder);
            const attribute = tree.find(item => String(item.id) === String(attributeSelect.value));
            for (const item of attribute?.values || []) {
                const label = item.treePathIds && item.treePathNames ? `${item.treePathIds} · ${item.treePathNames}` : item.label || item.key;
                const option = element("option", label); option.value = item.id; valueSelect.append(option);
            }
            valueSelect.value = selectedId == null ? "" : String(selectedId);
            valueSelect.disabled = !attribute;
            updateValueSwatch();
        };
        const emptyAttribute = element("option", tree.length ? "انتخاب ویژگی" : "درخت تنوعی برای این کالا ثبت نشده است"); emptyAttribute.value = ""; attributeSelect.append(emptyAttribute);
        for (const item of tree) {
            const label = item.treePathIds && item.treePathNames ? `${item.treePathIds} · ${item.treePathNames}` : item.label;
            const option = element("option", label); option.value = item.id; attributeSelect.append(option);
        }
        attributeSelect.value = data.attributeId == null ? "" : String(data.attributeId);
        attributeSelect.addEventListener("change", () => fillValues(null));
        fillValues(data.valueId);
        for (const [control, label] of [[attributeSelect, "ویژگی"], [valueSelect, "مقدار"]]) {
            const column = element("div", null, "col-12 col-md-6");
            const caption = element("label", label, "form-label small"); caption.htmlFor = `variant-attribute-${label}-${Math.random().toString(36).slice(2)}`;
            control.id = caption.htmlFor; column.append(caption);
            if (control === valueSelect) {
                const valueControl = element("div", null, "d-flex align-items-center gap-2");
                valueControl.append(valueSelect, valueSwatch); column.append(valueControl);
            } else column.append(control);
            grid.append(column);
        }
        const remove = actionButton("حذف ویژگی", "fa-trash", "btn btn-sm btn-outline-danger mt-2");
        remove.addEventListener("click", () => row.remove());
        row.append(grid, remove); list.append(row);
    }
    async function openForm(page, data, config) {
        const sequence = (formRequests.get(page) || 0) + 1;
        formRequests.set(page, sequence);
        const form = document.querySelector("[data-definition-form]"), host = form.querySelector("[data-definition-fields]");
        if (data && page.dataset.definitionSection === "warehouses") data = { ...data, companyId: data.idCompany, ownerSalesPlanId: data.ownerSalesPlanId ?? data.defaultOwnerSalesPlanId };
        if (data && page.dataset.definitionSection === "references") data = { ...data, warehouseId: data.idWarehouse };
        if (data && page.dataset.definitionSection === "product-units") data = { ...data, productId: data.idProduct, unitId: data.idUnit };
        if (data && page.dataset.definitionSection === "units") data = { ...data, parentId: data.idParent };
        if (data && page.dataset.definitionSection === "variants") data = { ...data, productId: data.idProduct, variantNameId: data.idVariantName };
        let lookups = { warehouses: [] };
        if (["references", "product-units", "variants", "warehouses", "stock-owners", "voucher-types"].includes(page.dataset.definitionSection)) lookups = await request(page, `${page.dataset.api}/lookups`);
        if (page.dataset.definitionSection === "references") {
            const currentWarehouseId = data?.warehouseId == null ? "" : String(data.warehouseId);
            const linkedWarehouseIds = new Set((page.__definitionRows || [])
                .filter(item => item.idWarehouse != null && String(item.idWarehouse) !== currentWarehouseId)
                .map(item => String(item.idWarehouse)));
            lookups.warehouses = (lookups.warehouses || []).filter(item => !linkedWarehouseIds.has(String(item.id)));
        }
        if (page.dataset.definitionSection === "variants") { lookups.products = lookups.variantProducts || []; lookups.variantNames = variantNames.get(page) || []; }
        let variantTree = [];
        if (page.dataset.definitionSection === "variants" && data?.productId)
            variantTree = await request(page, `${page.dataset.api}/variant-options/${encodeURIComponent(data.productId)}${data.id ? `?variantId=${encodeURIComponent(data.id)}` : ""}`);
        if (page.dataset.definitionSection === "units") lookups["unit-groups"] = await request(page, page.dataset.api + "/unit-groups");
        if (!page.isConnected || formRequests.get(page) !== sequence) return;
        host.replaceChildren(); form.reset(); form.elements.id.value = data?.id || "";
        if (page.dataset.definitionSection === "voucher-types") form.dataset.voucherTypeActive = data?.isActive === false ? "false" : "true";
        for (const originalField of config.fields) {
            let field = originalField;
            if (page.dataset.definitionSection === "variants" && data?.id && originalField[0] === "productId") field = [originalField[0], originalField[1], "product-fixed", false];
            if (page.dataset.definitionSection === "variants" && !data?.id && originalField[0] === "variantNameId") field = [originalField[0], originalField[1], "variant-name-tree", true];
            addField(host, field, data || (page.dataset.definitionSection === "units" ? { isActive: true } : {}), lookups, variantTree, page);
        }
        if (page.dataset.definitionSection === "variants" && !data?.id)
            host.append(element("div", "در صورت انتخاب پیش‌فرض، نخستین نام انتخاب‌شده در ترتیب درخت پیش‌فرض می‌شود.", "form-text mb-3"));
        if (page.dataset.definitionSection === "stock-owners" && data?.id) form.elements.namedItem("storeSalesPlanKey").readOnly = true;
        if (page.dataset.definitionSection === "references") {
            const partyType = form.elements.namedItem("partyType");
            const warehouse = form.elements.namedItem("warehouseId");
            const syncWarehouseRequirement = () => {
                const isWarehouse = partyType.value === "Warehouse";
                warehouse.required = isWarehouse;
                warehouse.disabled = !isWarehouse;
                if (!isWarehouse) warehouse.value = "";
            };
            partyType.addEventListener("change", syncWarehouseRequirement);
            syncWarehouseRequirement();
        }
        if (page.dataset.definitionSection === "variants" && !data?.id) {
            const product = form.elements.namedItem("productId"), list = host.querySelector("[data-variant-attributes]"), add = list?.parentElement?.querySelector("button");
            let treeRequest = 0;
            product?.addEventListener("change", async () => {
                const requestId = ++treeRequest;
                list?.replaceChildren(); variantTree = [];
                if (add) add.disabled = true;
                try {
                    if (product.value) {
                        const result = await request(page, `${page.dataset.api}/variant-options/${encodeURIComponent(product.value)}`);
                        if (requestId === treeRequest && String(product.value) === String(form.elements.namedItem("productId")?.value)) variantTree = result;
                    }
                }
                catch (error) { ui.notify(error.message || "دریافت درخت تنوع ناموفق بود.", "danger"); }
                if (requestId !== treeRequest) return;
                if (add) add.disabled = variantTree.length === 0;
                if (list && add) add.onclick = () => addVariantAttributeRow(list, variantTree);
            });
        }
        if (data?.isActive && page.dataset.definitionSection === "units" && page.dataset.canDeactivate !== "true")
            form.elements.isActive.disabled = true;
        if (page.dataset.definitionSection === "warehouses") {
            const sales = form.querySelector('[name="isSalesWarehouse"]'), plan = form.querySelector('[name="ownerSalesPlanId"]');
            const updatePlan = () => { plan.required = true; plan.disabled = false; };
            sales.addEventListener("change", updatePlan); updatePlan();
        }
        document.getElementById("admin-definition-title").textContent = data ? "ویرایش تعریف" : "افزودن تعریف";
        const modalElement = document.getElementById("admin-definition-modal");
        modalElement.addEventListener("shown.bs.modal", () => window.AdminSelects?.initialize(form), { once: true });
        window.bootstrap?.Modal?.getOrCreateInstance(modalElement).show();
    }
    async function loadMapping(page) {
        const data = await request(page, `${page.dataset.api}/sales-plan-mapping`), form = page.querySelector("[data-mapping-form]");
        const fill = (select, rows, label) => { select.replaceChildren(); for (const row of rows) { const option = element("option", label(row)); option.value = row.id; select.append(option); } };
        fill(form.elements.companyId, data.companies, item => item.name);
        const company = form.elements.companyId, warehouse = form.elements.warehouseId;
        const fillWarehouses = () => fill(warehouse, data.warehouses.filter(item => item.idCompany === Number(company.value)), item => `${item.companyName || data.companies.find(companyItem => companyItem.id === item.idCompany)?.name || "—"} / ${item.name}`);
        company.onchange = fillWarehouses; fillWarehouses();
        fill(form.elements.salesPlanId, data.plans, item => item.displayName);
        const rows = page.querySelector("[data-mapping-rows]"), warehouseFilter = page.querySelector("[data-mapping-warehouse-filter]");
        const selectedWarehouse = warehouseFilter.value;
        warehouseFilter.replaceChildren(element("option", "همهٔ انبارها"));
        warehouseFilter.options[0].value = "";
        for (const item of data.warehouses) {
            const companyName = item.companyName || data.companies.find(companyItem => companyItem.id === item.idCompany)?.name || "—";
            const option = element("option", `${companyName} / ${item.name}`);
            option.value = item.id;
            warehouseFilter.append(option);
        }
        warehouseFilter.value = data.warehouses.some(item => String(item.id) === selectedWarehouse) ? selectedWarehouse : "";
        const renderRows = () => {
            const table = rows.closest("table"); ui.destroyDataTable?.(table);
            rows.replaceChildren();
            for (const link of [...data.links].sort((first, second) => first.idWarehouse - second.idWarehouse)) {
                if (warehouseFilter.value && String(link.idWarehouse) !== warehouseFilter.value) continue;
                const warehouseRow = data.warehouses.find(item => item.id === link.idWarehouse);
                const planRow = data.plans.find(item => item.id === link.idSalesPlan);
                if (!warehouseRow || !planRow) continue;
                const companyRow = data.companies.find(item => item.id === warehouseRow.idCompany);
                const row = element("tr"); row.dataset.adminGroupKey = String(link.idWarehouse);
                row.append(element("td", `${companyRow?.name || "—"} / ${warehouseRow.name}`), element("td", planRow.displayName), element("td", link.isDefault ? "پیش‌فرض" : ""));
                const actions = element("td"), remove = actionButton("حذف اتصال", "fa-link-slash", "btn btn-sm btn-outline-danger");
                remove.dataset.adminConfirm = "اتصال این مالک به انبار حذف شود؟";
                remove.addEventListener("click", async () => {
                    if (remove.disabled) return;
                    remove.disabled = true;
                    try { const result = await request(page, `${page.dataset.api}/sales-plan-mapping/${link.idWarehouse}/${link.idSalesPlan}`, "DELETE", {}); ui.notify(result.message, "success"); await loadMapping(page); }
                    catch (error) { ui.notify(error.message, "danger"); }
                    finally { remove.disabled = false; }
                });
                if (!link.isDefault) { const makeDefault = actionButton("پیش‌فرض‌کردن", "fa-star", "btn btn-sm btn-outline-primary me-2"); makeDefault.addEventListener("click", async () => { try { const result = await request(page, `${page.dataset.api}/sales-plan-mapping/${link.idWarehouse}/${link.idSalesPlan}/default`, "PUT", {}); ui.notify(result.message, "success"); await loadMapping(page); } catch (error) { ui.notify(error.message, "danger"); } }); actions.append(makeDefault); }
                actions.append(remove); row.prepend(actions);
                rows.append(row);
            }
            ui.refreshDataTable?.(table);
        };
        warehouseFilter.onchange = renderRows;
        renderRows();
        if (data.siteWarehouseId) { const selected = data.warehouses.find(item => item.id === data.siteWarehouseId); if (selected) { company.value = String(selected.idCompany); fillWarehouses(); warehouse.value = String(selected.id); } }
    }
    function variantNamePath(nodes, id) {
        const byId = new Map(nodes.map(node => [String(node.id), node]));
        const stored = byId.get(String(id))?.treePathNames;
        if (stored) return stored;
        const parts = [], seen = new Set();
        let node = byId.get(String(id));
        while (node && !seen.has(String(node.id))) {
            seen.add(String(node.id)); parts.unshift(node.name);
            node = node.idParent == null ? null : byId.get(String(node.idParent));
        }
        return parts.join(" / ");
    }
    async function loadVariantNames(page) {
        const showStatus = page.dataset.definitionSection === "variant-names";
        if (showStatus) setStatus(page, "در حال بارگذاری نام‌های تنوع…");
        const nodes = await request(page, `${page.dataset.api}/variant-names`);
        variantNames.set(page, nodes);
        const form = document.querySelector("[data-variant-name-form]"), tree = page.querySelector("[data-variant-name-tree]");
        if (!form || !tree) return;
        const parent = form.elements.idParent, selected = parent.value, editingId = form.elements.id.value;
        parent.replaceChildren(new Option("ریشه", ""));
        for (const node of nodes) if (node.isActive && node.idParent == null && String(node.id) !== String(editingId)) parent.add(new Option(node.name, node.id));
        parent.value = nodes.some(node => String(node.id) === selected && node.idParent == null) ? selected : "";
        window.jQuery?.(parent).trigger("change.select2");
        tree.replaceChildren();
        tree.setAttribute("role", "tree");
        tree.setAttribute("aria-label", "درخت تنوع محصول");
        const childrenByParent = new Map();
        for (const node of nodes) {
            const parentKey = node.idParent == null ? "" : String(node.idParent);
            if (!childrenByParent.has(parentKey)) childrenByParent.set(parentKey, []);
            childrenByParent.get(parentKey).push(node);
        }
        const roots = element("ul", null, "admin-permission-list");
        roots.setAttribute("role", "group");
        const appendBranch = (parentId, host) => {
            const parentKey = parentId == null ? "" : String(parentId);
            for (const node of childrenByParent.get(parentKey) || []) {
                const childNodes = childrenByParent.get(String(node.id)) || [];
                const li = element("li", null, "admin-permission-node");
                li.setAttribute("role", "treeitem");
                const row = element("div", null, "admin-permission-row");
                const expanded = false;
                if (childNodes.length) {
                    li.setAttribute("aria-expanded", String(expanded));
                    const toggle = element("button", null, "admin-permission-toggle");
                    toggle.type = "button";
                    toggle.setAttribute("aria-expanded", String(expanded));
                    toggle.setAttribute("aria-label", `${expanded ? "بستن" : "بازکردن"} ${node.name}`);
                    toggle.append(element("span", "›", "admin-permission-chevron"));
                    const childList = element("ul", null, "admin-permission-list");
                    childList.setAttribute("role", "group");
                    childList.hidden = !expanded;
                    toggle.addEventListener("click", () => {
                        const open = toggle.getAttribute("aria-expanded") !== "true";
                        toggle.setAttribute("aria-expanded", String(open));
                        toggle.setAttribute("aria-label", `${open ? "بستن" : "بازکردن"} ${node.name}`);
                        li.setAttribute("aria-expanded", String(open));
                        childList.hidden = !open;
                    });
                    row.append(toggle);
                    li.append(row, childList);
                    appendBranch(node.id, childList);
                } else {
                    row.append(element("span", null, "admin-permission-toggle-spacer"));
                    li.append(row);
                }
                row.append(element("span", node.name, "admin-permission-name"));
                if (!node.isActive) row.append(element("span", "غیرفعال", "badge text-bg-secondary ms-2"));
                if (node.isActive && page.dataset.canEdit === "true") {
                    const edit = actionButton("ویرایش", "fa-pen-to-square", "btn btn-sm btn-default");
                    edit.addEventListener("click", () => {
                        form.reset();
                        form.elements.id.value = node.id;
                        form.elements.name.value = node.name;
                        parent.value = node.idParent ?? "";
                        window.jQuery?.(parent).trigger("change.select2");
                        document.querySelector("[data-variant-name-modal-title]").textContent = "ویرایش نام تنوع";
                        window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("variant-name-modal")).show();
                        document.getElementById("variant-name-modal").addEventListener("shown.bs.modal", () => form.elements.name.focus(), { once: true });
                    });
                    row.append(edit);
                }
                if (!node.isActive && page.dataset.canEdit === "true") {
                    const activate = actionButton("فعال‌سازی", "fa-toggle-on", "btn btn-sm btn-outline-success");
                    activate.addEventListener("click", async () => {
                        activate.disabled = true;
                        try { const result = await request(page, `${page.dataset.api}/variant-names/${node.id}/activate`, "POST", {}); ui.notify(result.message, "success"); await loadVariantNames(page); }
                        catch (error) { ui.notify(error.message, "danger"); }
                        finally { activate.disabled = false; }
                    });
                    row.append(activate);
                }
                if (node.isActive && page.dataset.canDeactivate === "true") {
                    const deactivate = actionButton("غیرفعال‌سازی", "fa-toggle-off", "btn btn-sm btn-outline-danger");
                    deactivate.disabled = node.canDeactivate !== true;
                    if (deactivate.disabled) { deactivate.title = node.deactivateBlockReason || "این نام هنوز در استفاده است."; deactivate.setAttribute("aria-label", deactivate.title); }
                    else {
                        deactivate.dataset.adminConfirm = `نام «${node.name}» غیرفعال شود؟ سوابق حفظ می‌شوند.`;
                        deactivate.addEventListener("click", async () => {
                            deactivate.disabled = true;
                            try { const result = await request(page, `${page.dataset.api}/variant-names/${node.id}/deactivate`, "POST", {}); ui.notify(result.message, "success"); await loadVariantNames(page); }
                            catch (error) { ui.notify(error.message, "danger"); }
                            finally { deactivate.disabled = false; }
                        });
                    }
                    appendAction(row, deactivate);
                }
                if (page.dataset.canDelete === "true") {
                    const remove = actionButton("حذف", "fa-trash", "btn btn-sm btn-outline-danger");
                    remove.disabled = node.canDelete !== true;
                    if (remove.disabled) { remove.title = node.deleteBlockReason || "این نام هنوز در استفاده است."; remove.setAttribute("aria-label", remove.title); }
                    else {
                        remove.dataset.adminConfirm = `نام «${node.name}» برای همیشه حذف شود؟`;
                        remove.addEventListener("click", async () => {
                            remove.disabled = true;
                            try { const result = await request(page, `${page.dataset.api}/variant-names/${node.id}`, "DELETE"); ui.notify(result.message, "success"); await loadVariantNames(page); }
                            catch (error) { ui.notify(error.message, "danger"); }
                            finally { remove.disabled = false; }
                        });
                    }
                    appendAction(row, remove);
                }
                host.append(li);
            }
        };
        appendBranch(null, roots);
        if (roots.childElementCount) tree.append(roots);
        if (showStatus) setStatus(page, nodes.length ? "" : "نام تنوعی ثبت نشده است.");
    }
    async function load(page) {
        const section = page.dataset.definitionSection;
        if (section === "sales-plan-mapping") { await loadMapping(page); setStatus(page, ""); return; }
        if (section === "variant-names") { await loadVariantNames(page); return; }
        const config = configs[section];
        if (section === "units") {
            const [groups, units] = await Promise.all([
                request(page, `${page.dataset.api}/unit-groups`),
                request(page, `${page.dataset.api}/units`)
            ]);
            renderUnitTree(page, groups, units);
            return;
        }
        const rows = await request(page, `${page.dataset.api}/${section}`);
        page.__definitionRows = rows;
        if (section === "references") {
            const lookups = await request(page, `${page.dataset.api}/lookups`), filter = page.querySelector("[data-reference-type-filter]");
            if (filter) { const selected = filter.value; filter.replaceChildren(new Option("همهٔ مراجع", "")); for (const type of lookups.partyTypes || []) filter.add(new Option(type.name, type.code)); filter.value = selected; }
        }
        if (section === "stock-owners") {
            const lookups = await request(page, `${page.dataset.api}/lookups`), filter = page.querySelector("[data-stock-owner-type-filter]");
            if (filter) { const selected = filter.value; filter.replaceChildren(new Option("همهٔ انواع", "")); for (const type of lookups.stockOwnerTypes || []) filter.add(new Option(type.name, type.id)); filter.value = selected; }
        }
        if (section === "voucher-types") {
            const lookups = await request(page, `${page.dataset.api}/lookups`), host = page.querySelector("[data-voucher-directions]");
            const selected = new Map([...host.querySelectorAll("[data-voucher-direction-filter]")].map(input => [input.dataset.voucherDirectionFilter, input.checked]));
            host.querySelectorAll("label").forEach(label => label.remove());
            for (const direction of lookups.voucherDirections || []) { const label = element("label"), input = element("input", null, "form-check-input"); input.type = "checkbox"; input.dataset.voucherDirectionFilter = direction.code; input.checked = selected.get(direction.code) ?? true; input.addEventListener("change", () => renderTable(page, page.__definitionRows || [], config)); label.append(input, element("span", direction.name)); host.append(label); }
        }
        if (section === "variants") {
            variantRows.set(page, rows);
            const product = page.querySelector("[data-variant-product-filter]");
            if (product) {
                const selected = new Set([...product.selectedOptions].map(option => option.value));
                const products = new Map(rows.map(item => [String(item.idProduct), item.productName]));
                product.replaceChildren();
                for (const [id, name] of [...products].sort((a, b) => a[1].localeCompare(b[1], "fa"))) product.add(new Option(name, id, false, selected.has(id)));
                window.jQuery?.(product).trigger("change.select2");
            }
        }
        if (section === "product-units") renderProductUnitTree(page, rows.filter(item => item.isActive === false), config);
        else renderTable(page, rows, config);
    }
    async function initialize(root) {
        const page = root.querySelector?.("[data-admin-definitions]");
        if (!page || initialized.has(page)) return;
        initialized.add(page);
        const section = page.dataset.definitionSection, form = document.querySelector("[data-definition-form]");
        try {
            if (section === "sales-plan-mapping") {
                const mapping = page.querySelector("[data-mapping-form]");
                mapping.addEventListener("submit", async event => { event.preventDefault(); if (mapping.dataset.saving === "true") return; const submit = mapping.querySelector('[type="submit"]'); mapping.dataset.saving = "true"; submit.disabled = true; try { const result = await request(page, `${page.dataset.api}/sales-plan-mapping`, "PUT", { companyId: Number(mapping.elements.companyId.value), warehouseId: Number(mapping.elements.warehouseId.value), salesPlanId: Number(mapping.elements.salesPlanId.value), isDefault: mapping.elements.isDefault.checked }); ui.notify(result.message, "success"); await loadMapping(page); } catch (error) { ui.notify(error.message, "danger"); } finally { mapping.dataset.saving = "false"; submit.disabled = false; } });
            } else {
                if (section === "units") {
                    const groupForm = document.querySelector("[data-unit-group-form]");
                    const groupModalElement = document.getElementById("unit-group-modal");
                    const groupModal = window.bootstrap?.Modal?.getOrCreateInstance(groupModalElement);
                    const resetGroupForm = () => {
                        groupForm.reset(); groupForm.elements.id.value = ""; groupForm.elements.sortOrder.value = "0";
                        groupModalElement.querySelector(".modal-title").textContent = "افزودن گروه واحد";
                    };
                    page.querySelector("[data-unit-group-create]").hidden = page.dataset.canCreate !== "true";
                    groupModalElement.addEventListener("hidden.bs.modal", resetGroupForm);
                    page.querySelector("[data-unit-group-create]").addEventListener("click", () => {
                        resetGroupForm(); groupModal?.show();
                        groupModalElement.addEventListener("shown.bs.modal", () => groupForm.elements.name.focus(), { once: true });
                    });
                    groupForm.addEventListener("submit", async event => {
                        event.preventDefault(); if (groupForm.dataset.saving === "true") return;
                        const id = groupForm.elements.id.value, name = groupForm.elements.name.value.trim();
                        if (!name) { ui.notify("نام گروه را وارد کنید.", "danger"); groupForm.elements.name.focus(); return; }
                        if (page.dataset.canCreate !== "true" && !id || id && page.dataset.canEdit !== "true") return;
                        const button = groupForm.querySelector('[type="submit"]'); groupForm.dataset.saving = "true"; button.disabled = true;
                        try {
                            const result = await request(page, `${page.dataset.api}/unit-groups${id ? `/${id}` : ""}`, id ? "PUT" : "POST", { name, nameEn: groupForm.elements.nameEn.value.trim() || null, sortOrder: Number(groupForm.elements.sortOrder.value) || 0, isActive: true });
                            ui.notify(result.message, "success"); groupModal?.hide(); resetGroupForm(); await load(page);
                        } catch (error) { ui.notify(error.message, "danger"); }
                        finally { groupForm.dataset.saving = "false"; button.disabled = false; }
                    });
                }
                if (section === "variants") await loadVariantNames(page);
                if (section === "variant-names") {
                    const nameForm = document.querySelector("[data-variant-name-form]");
                    if (nameForm) {
                        const modalElement = document.getElementById("variant-name-modal");
                        const modal = window.bootstrap?.Modal?.getOrCreateInstance(modalElement);
                        const title = document.querySelector("[data-variant-name-modal-title]");
                        const reset = () => { nameForm.reset(); nameForm.elements.id.value = ""; title.textContent = "افزودن نام تنوع"; window.jQuery?.(nameForm.elements.idParent).trigger("change.select2"); };
                        modalElement.addEventListener("hidden.bs.modal", reset);
                        const createButton = page.querySelector("[data-variant-name-create]");
                        createButton.hidden = page.dataset.canCreate !== "true";
                        createButton.addEventListener("click", () => {
                            reset();
                            modal?.show();
                            modalElement.addEventListener("shown.bs.modal", () => nameForm.elements.name.focus(), { once: true });
                        });
                        nameForm.addEventListener("submit", async event => {
                            event.preventDefault();
                            const id = nameForm.elements.id.value, name = nameForm.elements.name.value.trim();
                            if (!name || (id ? page.dataset.canEdit !== "true" : page.dataset.canCreate !== "true")) return;
                            const button = nameForm.querySelector('[type="submit"]'); button.disabled = true;
                            try {
                                const result = await request(page, `${page.dataset.api}/variant-names${id ? `/${id}` : ""}`, id ? "PUT" : "POST", { name, idParent: Number(nameForm.elements.idParent.value) || null });
                                ui.notify(result.message, "success"); modal?.hide(); reset(); await load(page);
                            } catch (error) { ui.notify(error.message || "ذخیرهٔ نام تنوع ناموفق بود.", "danger"); }
                            finally { button.disabled = false; }
                        });
                    }
                }
                else {
                    const config = configs[section];
                    page.querySelector("[data-reference-type-filter]")?.addEventListener("change", () => void load(page));
                    page.querySelector("[data-stock-owner-type-filter]")?.addEventListener("change", () => renderTable(page, page.__definitionRows || [], config));
                    page.querySelectorAll("[data-voucher-direction-filter], [data-voucher-affects-filter]").forEach(filter =>
                        filter.addEventListener("change", () => renderTable(page, page.__definitionRows || [], config)));
                    for (const filter of page.querySelectorAll("[data-variant-product-filter], [data-variant-status-filter]"))
                        filter.addEventListener("change", () => renderTable(page, variantRows.get(page) || [], config));
                    const createButton = page.querySelector("[data-definition-create]");
                    if (createButton) {
                        createButton.hidden = page.dataset.canCreate !== "true";
                        createButton.addEventListener("click", () => void openForm(page, null, config).catch(error => ui.notify(error.message || "بازکردن فرم ناموفق بود.", "danger")));
                    }
                    form.addEventListener("submit", async event => {
                    event.preventDefault();
                    if (form.dataset.saving === "true") return;
                    for (const [key, label, type, required] of config.fields) {
                        if (type === "attributes") continue;
                        const control = form.elements.namedItem(key);
                        if (required && type === "text" && control && !control.value.trim()) {
                            ui.notify(`${label} را وارد کنید.`, "danger"); control.focus(); return;
                        }
                    }
                    const values = new FormData(form), id = values.get("id"); const body = {};
                    for (const [key, , type] of config.fields) {
                        if (type === "attributes") continue;
                        body[key] = type === "checkbox" ? Boolean(form.elements.namedItem(key)?.checked) : (key === "idStockOwnerType" || ["number", "products", "product-fixed", "units", "companies", "plans", "unit-groups", "variant-names"].includes(type) ? Number(values.get(key)) || null : values.get(key));
                    }
                    if (section === "variants") {
                        if (!id) {
                            body.variantNameIds = [...form.querySelectorAll("[data-variant-name-choice]:checked")].map(input => Number(input.value));
                            if (!body.variantNameIds.length) { ui.notify("دست‌کم یک نام تنوع انتخاب کنید.", "danger"); return; }
                            if (body.variantNameIds.length > 100) { ui.notify("حداکثر ۱۰۰ نام تنوع انتخاب کنید.", "danger"); return; }
                            delete body.variantNameId;
                        }
                        const rows = [...form.querySelectorAll("[data-variant-attribute]")];
                        const incomplete = rows.find(row => !row.querySelector('[data-attribute-field="attributeId"]')?.value || !row.querySelector('[data-attribute-field="valueId"]')?.value);
                        if (incomplete) { ui.notify("برای هر ردیف، ویژگی و مقدار آن را از درخت تنوع انتخاب کنید.", "danger"); incomplete.querySelector("select")?.focus(); return; }
                        body.attributes = rows.map(row => Object.fromEntries([...row.querySelectorAll("[data-attribute-field]")].map(input => [input.dataset.attributeField, Number(input.value) || null])));
                    }
                    if (section !== "units") body.isActive = section === "voucher-types" ? form.dataset.voucherTypeActive !== "false" : true;
                    const submit = form.querySelector('[type="submit"]');
                    form.dataset.saving = "true"; submit.disabled = true;
                    try { const result = await request(page, `${page.dataset.api}/${section}${id ? `/${id}` : ""}`, id ? "PUT" : "POST", body); ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("admin-definition-modal"))?.hide(); await load(page); }
                    catch (error) { ui.notify(error.message, "danger"); }
                    finally { form.dataset.saving = "false"; submit.disabled = false; }
                    });
                }
            }
            await load(page);
        } catch (error) { setStatus(page, error.message || "بارگذاری ناموفق بود.", true); }
    }
    window.AdminDefinitions = Object.freeze({ initialize });
})();
