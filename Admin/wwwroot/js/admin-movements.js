(() => {
    "use strict";
    const ui = window.AdminUI, initialized = new WeakSet(), requests = new WeakMap(), number = new Intl.NumberFormat("fa-IR"), factor = new Intl.NumberFormat("fa-IR", { maximumFractionDigits: 9 });
    if (!ui) return;
    const auditLabels = { Created: "ایجاد", Updated: "ویرایش", Deleted: "حذف" };
    const snapshotLabels = {
        Id: "شناسهٔ سند", VoucherNumber: "شمارهٔ قدیمی سند", IdWarehouse: "انبار", IdVoucherType: "نوع سند",
        IdParty: "طرف حساب", IdSalesPlanReference: "طرح فروش", VoucherDate: "تاریخ سند", Status: "وضعیت",
        CustomerOrderKey: "سفارش مرتبط", ExternalReference: "شمارهٔ مرجع", Reason: "دلیل",
        CreatedByUserKey: "ایجادکننده", CreatedAtUtc: "زمان ایجاد", UpdatedByUserKey: "آخرین ویرایشگر",
        UpdatedAtUtc: "زمان آخرین ویرایش", Lines: "اقلام", IdInventoryItem: "شناسهٔ کالا",
        IdUnit: "واحد", Quantity: "مقدار", ConversionFactor: "ضریب تبدیل",
        BaseQuantity: "مقدار به واحد اصلی", ProductNameSnapshot: "نام کالا", VariantNameSnapshot: "تنوع",
        UnitNameSnapshot: "نام واحد", orderIds: "سفارش‌های مرتبط"
    };
    const snapshotMetadata = new Set(["CreatedByUserKey", "CreatedAtUtc", "UpdatedByUserKey", "UpdatedAtUtc"]);
    const el = (tag, text) => { const item = document.createElement(tag); if (text != null) item.textContent = text; return item; };
    async function get(url) { return ui.getJson(url, { cache: "no-store" }); }
    function status(page, message, error = false) { const node = page.querySelector("[data-movement-status]"); node.textContent = message; node.classList.toggle("text-danger", error); node.classList.toggle("text-muted", !error); node.classList.add("small"); node.classList.toggle("d-none", !message); }
    function parseSnapshot(json) {
        if (!json) return {};
        try { return JSON.parse(json); } catch { return { "محتوای ثبت‌شده": json }; }
    }
    function displaySnapshotValue(value, path) {
        if (value === null || value === undefined || value === "") return "—";
        if (typeof value === "boolean") return value ? "بله" : "خیر";
        if (typeof value === "number") return factor.format(value);
        if (typeof value === "object") return JSON.stringify(value);
        if (path.endsWith("وضعیت") && value === "D") return "موقت";
        if (path.endsWith("وضعیت") && value === "F") return "قطعی";
        if (path.endsWith("تاریخ سند") && /^\d{4}-\d{2}-\d{2}$/.test(value)) return ui.formatDateTime(value);
        return String(value);
    }
    function collectChanges(before, after, path = "", changes = []) {
        if (before === after) return changes;
        const beforeObject = before !== null && typeof before === "object", afterObject = after !== null && typeof after === "object";
        if ((beforeObject || before == null) && (afterObject || after == null) && (beforeObject || afterObject)) {
            const beforeArray = Array.isArray(before), afterArray = Array.isArray(after);
            if (beforeObject && afterObject && beforeArray !== afterArray) {
                changes.push({ path, before, after });
                return changes;
            }
            const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
            for (const key of keys) {
                if (snapshotMetadata.has(key)) continue;
                const label = snapshotLabels[key] || key;
                const childPath = beforeArray || afterArray ? `${path} / ردیف ${number.format(Number(key) + 1)}` : path ? `${path} / ${label}` : label;
                collectChanges(before?.[key], after?.[key], childPath, changes);
            }
            return changes;
        }
        changes.push({ path, before, after });
        return changes;
    }
    function showAuditChanges(item) {
        const before = parseSnapshot(item.beforeJson), after = parseSnapshot(item.afterJson);
        const changes = collectChanges(before, after);
        const record = {
            "شمارهٔ سند": number.format(item.voucherNumber), "نوع تغییر": auditLabels[item.action] || item.action,
            "زمان": ui.formatDateTime(item.occurredAtUtc), "انبار": item.warehouse, "کاربر سیستم": item.actorUserKey,
            "دلیل": item.reason || "—", "تعداد تغییرات": number.format(changes.length),
            "جزئیات تغییرات": changes.length ? changes.map(change => ({ "فیلد": change.path || "مقدار", "قبل": displaySnapshotValue(change.before, change.path), "بعد": displaySnapshotValue(change.after, change.path) })) : "در این رویداد، فیلد قابل‌نمایشی تغییر نکرده است."
        };
        ui.showRecord(`تاریخچهٔ سند ${number.format(item.voucherNumber)}`, record, { layout: "order", groups: [{ title: "اطلاعات رویداد", keys: ["شمارهٔ سند", "نوع تغییر", "زمان", "انبار", "کاربر سیستم", "دلیل", "تعداد تغییرات"] }, { title: "مقایسهٔ قبل و بعد", keys: ["جزئیات تغییرات"] }] });
    }
    function render(page, rows) {
        const body = page.querySelector("[data-movement-rows]"); ui.destroyDataTable(page.querySelector("[data-admin-datatable]")); body.replaceChildren();
        for (const [index, item] of rows.entries()) {
            const row = document.createElement("tr");
            row.append(el("td", number.format((Number(page.dataset.page || 1) - 1) * 50 + index + 1)));
            const product = item.variantNameSnapshot ? `${item.productNameSnapshot} — ${item.variantNameSnapshot}` : item.productNameSnapshot;
            const quantity = `${number.format(item.quantity)} ${item.unitNameSnapshot} × ${factor.format(item.conversionFactor)} = ${number.format(item.baseQuantity)}`;
            const delta = item.affectsStock ? number.format(item.quantityDelta) : "بدون اثر بر موجودی";
            [ui.formatDateTime(item.voucherDate), number.format(item.voucherNumber), item.voucherType, item.warehouse, item.salesPlan, product, quantity, delta, number.format(item.balanceAfter), item.statusName || item.status, item.reason].forEach(value => row.append(el("td", value || "—")));
            body.append(row);
        }
        ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
    }
    function renderAudit(page, rows) {
        const body = page.querySelector("[data-movement-rows]"); ui.destroyDataTable(page.querySelector("[data-admin-datatable]")); body.replaceChildren();
        for (const [index, item] of rows.entries()) {
            const row = document.createElement("tr");
            row.append(el("td", number.format((Number(page.dataset.page || 1) - 1) * 50 + index + 1)));
            [ui.formatDateTime(item.occurredAtUtc), number.format(item.voucherNumber),
                auditLabels[item.action] || item.action, item.warehouse, item.actorUserKey, item.reason || "—"].forEach(value => row.append(el("td", value)));
            const detailsCell = el("td"), button = el("button", "نمایش تغییرات");
            button.type = "button"; button.className = "btn btn-sm btn-default text-nowrap";
            button.addEventListener("click", () => showAuditChanges(item));
            detailsCell.append(button); row.prepend(detailsCell); body.append(row);
        }
        ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
    }
    function renderSummary(page, rows) {
        const body = page.querySelector("[data-movement-rows]"); ui.destroyDataTable(page.querySelector("[data-admin-datatable]")); body.replaceChildren();
        for (const [index, item] of rows.entries()) {
            const row = document.createElement("tr");
            row.append(el("td", number.format((Number(page.dataset.page || 1) - 1) * 50 + index + 1)));
            const product = item.variant ? `${item.product} — ${item.variant}` : item.product;
            [item.warehouse, item.productKey, product, item.salesPlan, item.unit,
                number.format(item.opening), number.format(item.incoming), number.format(item.outgoing), number.format(item.closing)]
                .forEach(value => row.append(el("td", value ?? "—")));
            body.append(row);
        }
        ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
    }
    async function load(page) {
        const serial = (requests.get(page) || 0) + 1; requests.set(page, serial);
        const mode = page.dataset.mode;
        const query = new URLSearchParams();
        for (const [key, value] of new FormData(page.querySelector("[data-movement-filter]")))
            if (String(value).trim()) query.append(key, String(value));
        const current = Number(page.dataset.page || 1); query.set("page", current); query.set("pageSize", "50");
        if (mode === "audit") query.set("audit", "true");
        if (mode === "summary") query.set("summary", "true");
        page.querySelector("[data-movement-rows]").replaceChildren();
        const info = page.querySelector("[data-movement-info]"); if (info) info.textContent = "";
        status(page, "در حال دریافت اطلاعات…");
        try {
            const result = await get(`${page.dataset.api}?${query}`);
            if (requests.get(page) !== serial) return;
            const rows = result.items || [];
            if (mode === "audit") renderAudit(page, rows); else if (mode === "summary") renderSummary(page, rows); else render(page, rows);
            status(page, rows.length ? "" : mode === "audit" ? "تغییری برای این فیلتر ثبت نشده است." : "گردشی برای این فیلتر پیدا نشد.");
            if (info) {
                const total = Number(result.total) || 0, pageSize = Number(result.pageSize) || 50;
                const first = total ? (current - 1) * pageSize + 1 : 0, last = Math.min(current * pageSize, total);
                info.textContent = `نمایش ${number.format(first)} تا ${number.format(last)} از ${number.format(total)} ردیف`;
            }
            const hasNext = result.hasNext === true;
            const totalPages = Number.isFinite(result.total) ? Math.ceil(result.total / (result.pageSize || 50)) : current + (hasNext ? 1 : 0);
            ui.renderNumberedPagination(page.querySelector("[data-movement-pagination]"), current, totalPages,
                target => { page.dataset.page = String(target); void load(page); }, "صفحه‌بندی گردش انبار");
        } catch (error) { if (requests.get(page) === serial) { if (info) info.textContent = ""; status(page, error.message || "دریافت گردش‌ها ناموفق بود.", true); } }
    }
    async function initialize(root) {
        const page = root.querySelector?.("[data-admin-movements]"); if (!page || initialized.has(page)) return; initialized.add(page);
        page.dataset.page = "1";
        page.querySelector("[data-movement-filter]").addEventListener("submit", event => { event.preventDefault(); page.dataset.page = "1"; void load(page); });
        page.querySelector("[data-movement-filter]").addEventListener("reset", () => { page.dataset.page = "1"; setTimeout(() => void load(page), 0); });
        try {
            const [warehouses, plans] = await Promise.all([
                get("/api/admin/warehouse/warehouses"),
                get("/api/admin/warehouse/movements/plans")
            ]);
            const select = page.querySelector("[name=warehouseId]");
            const salesWarehouse = warehouses.find(warehouse => warehouse.isSalesWarehouse && warehouse.isActive);
            for (const warehouse of warehouses) { const option = el("option", `${warehouse.companyName} / ${warehouse.name}`); option.value = warehouse.id; option.defaultSelected = warehouse.id === salesWarehouse?.id; select.append(option); }
            const salesPlan = page.querySelector("[name=salesPlan]");
            for (const plan of plans) { const option = el("option", `${plan.name} (${plan.id})${plan.isActive === false ? " — غیرفعال" : ""}`); option.value = plan.id; option.defaultSelected = plan.isRegular && plan.isActive; salesPlan.append(option); }
            if (salesWarehouse) select.value = String(salesWarehouse.id);
            const regular = plans.find(plan => plan.isRegular && plan.isActive);
            if (regular) salesPlan.value = regular.id;
            select.dispatchEvent(new Event("change", { bubbles: true }));
            salesPlan.dispatchEvent(new Event("change", { bubbles: true }));
            if (!["stock", "summary", "audit"].includes(page.dataset.mode)) page.dataset.mode = "stock";
            page.querySelector("[name=productId]").disabled = false;
            if (salesPlan) salesPlan.disabled = false;
            page.querySelector("[data-movement-head]").innerHTML = page.dataset.mode === "audit"
                ? "<tr><th>عملیات</th><th>ردیف</th><th>زمان</th><th>شمارهٔ سند</th><th>نوع تغییر</th><th>انبار</th><th>کاربر سیستم</th><th>دلیل</th></tr>"
                : page.dataset.mode === "summary"
                    ? "<tr><th>ردیف</th><th>انبار</th><th>کد کالا</th><th>کالا / تنوع</th><th>طرح</th><th>واحد اصلی</th><th>اول دوره</th><th>ورودی</th><th>خروجی</th><th>پایان دوره</th></tr>"
                : "<tr><th>ردیف</th><th>تاریخ</th><th>شماره</th><th>نوع سند</th><th>انبار</th><th>طرح</th><th>کالا / تنوع</th><th>مقدار سند</th><th>مقدار گردش</th><th>مانده به واحد اصلی</th><th>وضعیت</th><th>دلیل</th></tr>";

            await load(page);
        } catch (error) { status(page, error.message || "بارگذاری فیلترها ناموفق بود.", true); }
    }
    window.AdminMovements = Object.freeze({ initialize });
})();
