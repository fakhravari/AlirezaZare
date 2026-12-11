(() => {
    "use strict";
    const ui = window.AdminUI, initialized = new WeakSet(), number = new Intl.NumberFormat("fa-IR");
    if (!ui) return;
    let pageNumber = 1, requestSerial = 0;
    const el = ui.createElement;
    function setStatus(page, message, error = false) { ui.setStatus(page.querySelector("[data-feedback-status]"), message, error, { compact: true, hideEmpty: true }); }
    function token() { return document.querySelector('[data-feedback-form] [name="__RequestVerificationToken"]')?.value || ""; }
    async function request(url, method = "GET", body) { return ui.getJson(url, { method, headers: body ? { "Content-Type": "application/json", RequestVerificationToken: token() } : {}, ...(body ? { body: JSON.stringify(body) } : {}) }); }
    function openModal(item, page) {
        const form = document.querySelector("[data-feedback-form]"); form.elements.id.value = item.id;
        form.elements.statusId.value = String(item.idStatus); window.AdminRichEditor?.setValue(form.elements.adminReply, item.adminReply || "");
        document.querySelector("[data-feedback-text]").textContent = `${item.displayName} · ${item.productName} (${item.storeProductKey})\n${item.feedbackText}`;
        form.elements.statusId.disabled = page.dataset.canModerate !== "true";
        form.elements.adminReply.disabled = page.dataset.canModerate !== "true";
        form.querySelector("[data-feedback-save]").hidden = page.dataset.canModerate !== "true";
        window.bootstrap?.Modal?.getOrCreateInstance(document.getElementById("admin-feedback-modal")).show();
    }
    function render(page, items, pageSize) {
        const body = page.querySelector("[data-feedback-rows]"); ui.destroyDataTable(page.querySelector("[data-admin-datatable]")); body.replaceChildren();
        for (const [index, item] of items.entries()) {
            const row = document.createElement("tr");
            row.append(el("td", number.format((pageNumber - 1) * pageSize + index + 1)));
            [window.AdminUI.formatDateTime(item.createdAtUtc), `${item.productName} (${item.storeProductKey})`, item.displayName, item.feedbackText,
                item.rating == null ? "—" : number.format(item.rating), item.statusName].forEach(value => row.append(el("td", value)));
            const reply = el("td");
            reply.innerHTML = item.adminReply || "—";
            row.append(reply);
            const action = el("td"); const button = el("button", "بررسی", "btn btn-sm btn-default"); button.type = "button"; button.addEventListener("click", () => openModal(item, page)); action.append(button); row.prepend(action); body.append(row);
        }
        ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
    }
    async function load(page) {
        const serial = ++requestSerial;
        const query = new URLSearchParams(new FormData(page.querySelector("[data-feedback-filter]"))); query.set("page", String(pageNumber));
        setStatus(page, "در حال دریافت بازخوردها…");
        try {
            const result = await request(`${page.dataset.api}?${query}`); if (serial !== requestSerial) return;
            for (const select of [page.querySelector('[name="statusId"]'), document.querySelector('[data-feedback-form] [name="statusId"]')]) {
                const selected = select.value;
                select.replaceChildren();
                const isFilter = !!select.closest("[data-feedback-filter]");
                const pendingDefault = isFilter && page.dataset.feedbackType === "questions" ? select.dataset.pendingStatus : null;
                if (isFilter && !pendingDefault) select.add(new Option("همهٔ وضعیت‌ها", ""));
                for (const item of result.statuses || []) select.add(new Option(item.name, String(item.id), String(item.id) === pendingDefault));
                select.value = selected;
            }
            render(page, result.items || [], result.pageSize || 50);
            setStatus(page, result.items?.length ? "" : "موردی با این فیلتر پیدا نشد.");
            ui.renderNumberedPagination(page.querySelector("[data-feedback-pagination]"), pageNumber,
                Math.ceil((result.total || 0) / (result.pageSize || 50)), target => { pageNumber = target; void load(page); }, "صفحه‌بندی بازخوردها");
        } catch (error) { if (serial === requestSerial) setStatus(page, error.message || "دریافت بازخوردها ناموفق بود.", true); }
    }
    function initialize(root) {
        const page = root.querySelector?.("[data-admin-feedback]"); if (!page || initialized.has(page)) return; initialized.add(page); pageNumber = 1;
        page.querySelector("[data-feedback-filter]").addEventListener("submit", event => { event.preventDefault(); pageNumber = 1; void load(page); });
        page.querySelector("[data-feedback-filter]").addEventListener("reset", () => { pageNumber = 1; setTimeout(() => void load(page), 0); });
        document.querySelector("[data-feedback-form]").addEventListener("submit", async event => {
            event.preventDefault(); const form = event.currentTarget, id = form.elements.id.value;
            if (form.dataset.saving === "true") return;
            const submit = form.querySelector('[type="submit"]');
            form.dataset.saving = "true"; submit.disabled = true;
            try {
                const adminReply = window.AdminRichEditor?.getValue(form.elements.adminReply) ?? form.elements.adminReply.value;
                const result = await request(`${page.dataset.api}/${id}`, "PUT", { statusId: Number(form.elements.statusId.value), adminReply: adminReply || null });
                ui.notify(result.message, "success"); window.bootstrap?.Modal?.getInstance(document.getElementById("admin-feedback-modal"))?.hide(); await load(page);
            } catch (error) { ui.notify(error.message || "ذخیرهٔ بررسی ناموفق بود.", "danger"); }
            finally { form.dataset.saving = "false"; submit.disabled = false; }
        });
        void load(page);
    }
    window.AdminFeedback = Object.freeze({ initialize });
})();
