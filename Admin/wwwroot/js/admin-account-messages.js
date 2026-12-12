(() => {
    "use strict";
    const ui = window.AdminUI, initialized = new WeakSet(), number = new Intl.NumberFormat("fa-IR");
    if (!ui) return;
    let pageNumber = 1, serial = 0, customers = [];
    let categoryLabels = {};
    const el = ui.createElement;
    const token = page => page.querySelector('input[name="__RequestVerificationToken"]')?.value || "";
    function status(page, value, error = false) { ui.setStatus(page.querySelector("[data-account-message-load-status]"), value, error); }
    async function load(page) {
        const id = ++serial, params = new URLSearchParams(new FormData(page.querySelector("[data-account-message-filter]"))); params.set("page", String(pageNumber)); status(page, "در حال دریافت پیام‌ها…");
        try {
            const data = await ui.getJson(`${page.dataset.api}?${params}`); if (id !== serial) return;
            const rows = page.querySelector("[data-account-message-rows]"); ui.destroyDataTable?.(rows.closest("table")); rows.replaceChildren();
            for (const [index, item] of (data.items || []).entries()) {
                const row = document.createElement("tr");
                row.append(el("td", number.format((pageNumber - 1) * (data.pageSize || 50) + index + 1)));
                [window.AdminUI.formatDateTime(item.createdAtUtc), `${item.firstName} ${item.lastName}`, item.email, item.title, categoryLabels[item.category] || item.category, item.isRead ? "خوانده‌شده" : "خوانده‌نشده"].forEach(value => row.append(el("td", value)));
                const body = document.createElement("td");
                body.innerHTML = item.body || "";
                row.append(body);
                rows.append(row);
            }
            ui.refreshDataTable?.(page.querySelector("[data-admin-datatable]"));
            page.querySelector("[data-account-message-count]").textContent = `${number.format(data.total || 0)} پیام`;
            status(page, data.items?.length ? "" : "پیامی ثبت نشده است.");
            ui.renderNumberedPagination(page.querySelector("[data-account-message-pagination]"), pageNumber,
                Math.ceil((data.total || 0) / (data.pageSize || 50)), target => { pageNumber = target; void load(page); }, "صفحه‌بندی پیام‌های حساب");
        } catch (error) { if (id === serial) status(page, error.message || "دریافت پیام‌ها ناموفق بود.", true); }
    }
    async function searchCustomers(page, query) {
        const list = page.querySelector("#account-message-customers");
        if (query.trim().length < 2) { list.replaceChildren(); customers = []; return; }
        try {
            customers = await ui.getJson(`${page.dataset.api}/customers?q=${encodeURIComponent(query.trim())}`);
            list.replaceChildren(...customers.map(customer => { const option = document.createElement("option"); option.value = `${customer.firstName} ${customer.lastName} · ${customer.email}`; return option; }));
        } catch { customers = []; }
    }
    function initialize(root) {
        const page = root.querySelector?.("[data-admin-account-messages]"); if (!page || initialized.has(page)) return; initialized.add(page);
        const filter = page.querySelector("[data-account-message-filter]");
        filter.addEventListener("submit", event => { event.preventDefault(); pageNumber = 1; void load(page); });
        page.querySelector("[data-account-message-reset]").addEventListener("click", () => {
            filter.reset();
            pageNumber = 1;
            void load(page);
        });
        page.querySelector("[data-account-message-refresh]").addEventListener("click", () => void load(page));
        const form = page.querySelector("[data-account-message-form]"), customerInput = page.querySelector("#account-message-customer");
        void ui.getJson(`${page.dataset.api}/categories`).then(categories => { categoryLabels = Object.fromEntries(categories.map(category => [category.code, category.name])); form.elements.category.replaceChildren(new Option("انتخاب کنید", ""), ...categories.map(category => new Option(category.name, category.code))); void load(page); }).catch(() => { form.elements.category.replaceChildren(new Option("دریافت دسته‌ها ناموفق بود", "")); ui.notify("دریافت دسته‌های پیام ناموفق بود.", "danger"); });
        let timer; customerInput.addEventListener("input", () => { form.elements.profileId.value = ""; clearTimeout(timer); timer = setTimeout(() => void searchCustomers(page, customerInput.value), 250); });
        customerInput.addEventListener("change", () => { const match = customers.find(item => `${item.firstName} ${item.lastName} · ${item.email}` === customerInput.value); form.elements.profileId.value = match?.id || ""; });
        form.addEventListener("submit", async event => {
            event.preventDefault();
            if (!form.elements.profileId.value) { ui.notify("ابتدا مشتری را از پیشنهادهای جست‌وجو انتخاب کنید.", "danger"); return; }
            const submit = form.querySelector('[type="submit"]'); submit.disabled = true;
            try {
                const messageBody = window.AdminRichEditor?.getValue(form.elements.body) ?? form.elements.body.value;
                const result = await ui.getJson(page.dataset.api, { method: "POST", headers: { "Content-Type": "application/json", RequestVerificationToken: token(page) }, body: JSON.stringify({ profileId: Number(form.elements.profileId.value), title: form.elements.title.value, category: form.elements.category.value, body: messageBody }) });
                ui.notify(result.message, "success"); form.reset(); window.AdminRichEditor?.setValue(form.elements.body, ""); form.elements.profileId.value = ""; pageNumber = 1; await load(page);
            } catch (error) { ui.notify(error.message || "ثبت پیام ناموفق بود.", "danger"); }
            finally { submit.disabled = false; }
        });
        void load(page);
    }
    window.AdminAccountMessages = Object.freeze({ initialize });
})();
