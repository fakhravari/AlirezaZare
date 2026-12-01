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
})();
