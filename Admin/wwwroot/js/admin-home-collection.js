(() => {
    "use strict";

    let busy = false;

    function showMessage(root, message, isError = false) {
        const box = root?.querySelector("[data-home-collection-message]");
        if (!box) return;
        box.textContent = message;
        box.hidden = false;
        box.classList.toggle("alert-danger", isError);
        box.classList.toggle("alert-success", !isError);
        box.setAttribute("role", isError ? "alert" : "status");
    }

    function releaseWidgets(root) {
        root.querySelectorAll("[data-admin-datatable]").forEach(table => window.AdminUI?.destroyDataTable(table));
        root.querySelectorAll("select").forEach(select => {
            if (window.jQuery?.fn?.select2 && window.jQuery(select).hasClass("select2-hidden-accessible")) window.jQuery(select).select2("destroy");
        });
    }

    async function refresh(root, message) {
        const response = await fetch(window.location.href, {
            credentials: "same-origin",
            headers: { Accept: "text/html", "X-Requested-With": "XMLHttpRequest" }
        });
        if (!response.ok) throw new Error("ذخیره انجام شد، اما تازه‌سازی فهرست ناموفق بود.");
        const nextDocument = new DOMParser().parseFromString(await response.text(), "text/html");
        const nextRoot = nextDocument.querySelector("[data-home-collection]");
        if (!nextRoot) throw new Error("ذخیره انجام شد، اما پاسخ تازه‌سازی معتبر نیست.");
        releaseWidgets(root);
        root.replaceWith(nextRoot);
        nextRoot.querySelectorAll("[data-admin-datatable]").forEach(table => window.AdminUI?.refreshDataTable(table));
        showMessage(nextRoot, message);
    }

    document.addEventListener("submit", async event => {
        const form = event.target;
        if (!(form instanceof HTMLFormElement) || !form.matches("[data-home-collection-form]")) return;
        event.preventDefault();
        if (busy || !form.reportValidity()) return;
        const root = form.closest("[data-home-collection]");
        if (!root) return;
        busy = true;
        root.setAttribute("aria-busy", "true");
        const buttons = [...root.querySelectorAll("button[type='submit'], input[type='submit']")];
        const disabledBeforeRequest = new Map(buttons.map(button => [button, button.disabled]));
        buttons.forEach(button => { button.disabled = true; });
        try {
            const body = new FormData(form);
            if (form.id === "home-collection-product-order") {
                body.delete("itemIds"); body.delete("sortOrders");
                root.querySelectorAll("tbody tr").forEach(row => {
                    const id = row.querySelector('input[name="itemIds"][form="home-collection-product-order"]');
                    const order = row.querySelector('input[name="sortOrders"][form="home-collection-product-order"]');
                    if (id && order) { body.append("itemIds", id.value); body.append("sortOrders", order.value); }
                });
            }
            if (event.submitter?.name) body.set(event.submitter.name, event.submitter.value);
            const response = await fetch(form.action, {
                method: (form.method || "post").toUpperCase(),
                body,
                credentials: "same-origin",
                headers: { Accept: "application/json", "X-Requested-With": "XMLHttpRequest" }
            });
            const responseText = await response.text();
            let result = null;
            if (responseText.trim()) {
                try { result = JSON.parse(responseText); }
                catch { throw new Error("پاسخ سرور قابل‌خواندن نیست؛ تغییر ذخیره نشد."); }
            }
            if (response.redirected && /\/login(?:\/|$)/i.test(new URL(response.url).pathname)) throw new Error("نشست شما منقضی شده است؛ دوباره وارد شوید.");
            if (!response.ok) throw new Error(result?.message || `ذخیرهٔ تغییر انجام نشد (کد ${response.status}، مسیر ${new URL(response.url).pathname}).`);
            if (result && result.success !== true) throw new Error(result.message || "پاسخ سرور برای ذخیره معتبر نیست؛ وضعیت تغییر مشخص نیست.");
            await refresh(root, result?.message || "تغییر ذخیره شد.");
        } catch (error) {
            showMessage(root.isConnected ? root : document.querySelector("[data-home-collection]"), error.message || "ارتباط با سرور برقرار نشد.", true);
        } finally {
            busy = false;
            root.removeAttribute("aria-busy");
            if (root.isConnected) buttons.forEach(button => { button.disabled = disabledBeforeRequest.get(button); });
        }
    });

    document.addEventListener("change", event => {
        const filter = event.target;
        if (filter instanceof HTMLInputElement && filter.matches("[data-select-all-products]")) {
            const root = filter.closest("[data-home-collection]");
            const select = root?.querySelector("[data-product-filter][data-product-candidates-url]");
            if (!root || !select || busy) { filter.checked = false; return; }
            if (!filter.checked) {
                [...select.options].forEach(option => { option.selected = false; });
                window.jQuery?.(select).trigger("change.select2");
                return;
            }
            filter.disabled = true;
            void selectAllProducts(root, select, filter);
            return;
        }
        if (!(filter instanceof HTMLSelectElement) || !filter.matches("[data-home-collection-category-filter]")) return;
        const root = filter.closest("[data-home-collection]");
        root?.querySelectorAll("[data-home-collection-product-row]").forEach(row => { row.hidden = Boolean(filter.value) && row.dataset.category !== filter.value; });
    });

    async function selectAllProducts(root, select, checkbox) {
        const wasDisabled = select.disabled;
        select.disabled = true;
        window.jQuery?.(select).trigger("change.select2");
        try {
            const selected = new Set([...select.selectedOptions].map(option => option.value));
            if (selected.size > 100) throw new Error("حداکثر ۱۰۰ کالا را می‌توان هم‌زمان افزود.");
            let page = 1;
            let more = true;
            while (more && selected.size < 100) {
                const url = new URL(select.dataset.productCandidatesUrl, window.location.href);
                url.searchParams.set("page", String(page));
                const response = await fetch(url, { credentials: "same-origin", headers: { Accept: "application/json" } });
                if (!response.ok) throw new Error("دریافت کالاهای قابل افزودن ناموفق بود.");
                const result = await response.json();
                if (!Array.isArray(result.items)) throw new Error("فهرست کالاهای دریافتی معتبر نیست.");
                for (const item of result.items) {
                    const id = String(item.id);
                    if (selected.has(id) || selected.size >= 100) continue;
                    let option = [...select.options].find(candidate => candidate.value === id);
                    if (!option) { option = new Option(`${item.name} (${item.code})`, id); select.add(option); }
                    option.selected = true;
                    selected.add(id);
                }
                more = result.more === true && result.items.length > 0;
                page++;
            }
            window.jQuery?.(select).trigger("change.select2");
            if (selected.size === 0) { checkbox.checked = false; showMessage(root, "کالای قابل افزودن پیدا نشد."); }
            else showMessage(root, more ? "۱۰۰ کالا انتخاب شد؛ برای افزودن بقیه، انتخاب را محدودتر کنید." : `${selected.size} کالا انتخاب شد.`);
        } catch (error) {
            checkbox.checked = false;
            showMessage(root, error.message || "دریافت کالاها ناموفق بود.", true);
        } finally {
            select.disabled = wasDisabled;
            window.jQuery?.(select).trigger("change.select2");
            checkbox.disabled = false;
        }
    }

    window.jQuery?.(document).on("select2:select select2:unselect", "[data-product-filter]", function () {
        const checkbox = this.closest("[data-home-collection]")?.querySelector("[data-select-all-products]");
        if (checkbox) checkbox.checked = false;
    });
})();
