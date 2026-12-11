(() => {
    "use strict";
    const ui = window.AdminUI, initialized = new WeakSet(), number = new Intl.NumberFormat("fa-IR");
    if (!ui) return;
    let pageNumber = 1, serial = 0;
    const labels = { order: "پیگیری سفارش", consultation: "مشاوره پیش از خرید", "after-sales": "خدمات پس از فروش", business: "همکاری سازمانی", other: "سایر درخواست‌ها" };
    const el = ui.createElement;
    function message(page, value, error = false) { ui.setStatus(page.querySelector("[data-contact-status]"), value, error); }
    function token() { return document.querySelector('[data-admin-contact-messages] input[name="__RequestVerificationToken"]')?.value || ""; }
    async function load(page) {
        const requestId = ++serial, query = new URLSearchParams(new FormData(page.querySelector("[data-contact-filter]"))); query.set("page", String(pageNumber));
        message(page, "در حال دریافت پیام‌ها…");
        try {
            const [result, statuses] = await Promise.all([ui.getJson(`${page.dataset.api}?${query}`), ui.getJson(`${page.dataset.api}/statuses`)]); if (requestId !== serial) return;
            const filter = page.querySelector('[data-contact-filter] select[name="status"]');
            const selected = filter.value;
            filter.replaceChildren(...statuses.map(item => new Option(item.nameFa, item.code, item.code === "new")));
            filter.value = selected;
            ui.destroyDataTable?.(page.querySelector("[data-admin-datatable]"));
            const body = page.querySelector("[data-contact-rows]"); body.replaceChildren();
            for (const [index, item] of (result.items || []).entries()) {
                const row = document.createElement("tr");
                row.append(el("td", number.format((pageNumber - 1) * (result.pageSize || 50) + index + 1)));
                [window.AdminUI.formatDateTime(item.createdAtUtc), item.name, item.phone, labels[item.subjectKey] || item.subjectKey, item.message.length > 100 ? `${item.message.slice(0, 100)}…` : item.message, item.statusName || item.status].forEach(value => row.append(el("td", value)));
                const actions = el("td"), detail = el("button", "نمایش", "btn btn-sm btn-default me-1"); detail.type = "button";
                detail.addEventListener("click", () => { const modal = document.getElementById("contact-message-modal"); page.dataset.contactId = item.id; modal.querySelector("[data-contact-sender]").textContent = `${item.name} · ${item.phone}${item.email ? ` · ${item.email}` : ""} · ${labels[item.subjectKey] || item.subjectKey}`; modal.querySelector("[data-contact-body]").textContent = item.message; modal.querySelector("[data-contact-reply]").value = item.adminReply || ""; modal.querySelector("[data-contact-reply-status]").textContent = item.replyEmailSentAtUtc ? "ایمیل پاسخ قبلاً ارسال شده است." : ""; window.bootstrap?.Modal?.getOrCreateInstance(modal).show(); });
                const next = item.status === "new" ? "read" : item.status === "read" ? "closed" : "new";
                const update = el("button", next === "read" ? "شروع بررسی" : next === "closed" ? "اتمام بررسی" : "بازگشایی", "btn btn-sm btn-primary"); update.type = "button"; update.dataset.adminConfirm = `وضعیت پیام ${item.name} تغییر کند؟`;
                update.addEventListener("click", async () => { update.disabled = true; try { const result = await ui.getJson(`${page.dataset.api}/${item.id}/status`, { method: "PUT", headers: { "Content-Type": "application/json", RequestVerificationToken: token() }, body: JSON.stringify({ status: next }) }); ui.notify(result.message, "success"); await load(page); } catch (error) { ui.notify(error.message || "ذخیرهٔ وضعیت ناموفق بود.", "danger"); update.disabled = false; } });
                actions.append(detail, update); row.prepend(actions); body.append(row);
            }
            ui.refreshDataTable?.(page.querySelector("[data-admin-datatable]"));
            page.querySelector("[data-contact-count]").textContent = `${number.format(result.total || 0)} پیام`;
            page.querySelector("[data-contact-empty]").classList.toggle("d-none", Boolean(result.items?.length));
            message(page, result.items?.length ? "" : "پیامی با این فیلتر پیدا نشد.");
            ui.renderNumberedPagination(page.querySelector("[data-contact-pagination]"), pageNumber,
                Math.ceil((result.total || 0) / (result.pageSize || 50)), target => { pageNumber = target; void load(page); }, "صفحه‌بندی پیام‌های تماس");
        } catch (error) { if (requestId === serial) message(page, error.message || "دریافت پیام‌ها ناموفق بود.", true); }
    }
    function initialize(root) {
        const page = root.querySelector?.("[data-admin-contact-messages]"); if (!page || initialized.has(page)) return; initialized.add(page);
        page.querySelector("[data-contact-filter]").addEventListener("submit", event => { event.preventDefault(); pageNumber = 1; void load(page); });
        const modal = document.getElementById("contact-message-modal"), replyButton = modal?.querySelector("[data-contact-send-reply]"); if (replyButton) { replyButton.dataset.adminConfirm = "پاسخ برای فرستندهٔ پیام ثبت و ارسال شود؟"; replyButton.addEventListener("click", async()=>{const b=replyButton;b.disabled=true;try{const r=await ui.getJson(`${page.dataset.api}/${page.dataset.contactId}/reply`,{method:"PUT",headers:{"Content-Type":"application/json",RequestVerificationToken:token()},body:JSON.stringify({reply:modal.querySelector("[data-contact-reply]").value})});modal.querySelector("[data-contact-reply-status]").textContent=r.message;ui.notify(r.message,r.emailSent?"success":"warning");await load(page)}catch(e){ui.notify(e.message||"ثبت پاسخ ناموفق بود.","danger")}finally{b.disabled=false}}); } page.querySelector("[data-contact-refresh]").addEventListener("click", () => void load(page)); void load(page);
    }
    window.AdminContactMessages = Object.freeze({ initialize });
})();
