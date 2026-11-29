(() => {
    "use strict";

    if (window.App && typeof window.App.settings === "function") {
        window.App.settings({ disableLocalStorage: true, disableSidebarScrollMemory: true });
    }

    const content = document.getElementById("content");
    const sidebar = document.getElementById("sidebar");
    if (!content) return;

    if (sidebar) {
        const syncSubmenu = item => {
            item.querySelector(":scope > .menu-link[aria-expanded]")
                ?.setAttribute("aria-expanded", String(item.classList.contains("expand")));
        };
        sidebar.querySelectorAll(".menu-item.has-sub").forEach(syncSubmenu);
        sidebar.addEventListener("click", event => {
            const link = event.target.closest(".admin-sidebar-group .menu-item.has-sub > .menu-link");
            if (!link || !sidebar.contains(link)) return;
            event.preventDefault();
            const item = link.parentElement;
            item.classList.toggle("expand");
            syncSubmenu(item);
        });
        new MutationObserver(records => {
            records.forEach(record => {
                if (record.target.matches(".menu-item.has-sub")) syncSubmenu(record.target);
            });
        }).observe(sidebar, { subtree: true, attributes: true, attributeFilter: ["class"] });
    }

    let navigationRequest;

    function setActiveNavigation(target) {
        if (!sidebar) return;
        sidebar.querySelectorAll(".menu-item.active").forEach(item => item.classList.remove("active", "expand"));
        sidebar.querySelectorAll(".menu-link[aria-expanded='true']").forEach(link => link.setAttribute("aria-expanded", "false"));
        const targetUrl = new URL(target.href);
        const link = [...sidebar.querySelectorAll("a[data-admin-nav]")].find(item => {
            const itemUrl = new URL(item.href);
            return itemUrl.pathname.toLowerCase() === targetUrl.pathname.toLowerCase() && itemUrl.search === targetUrl.search;
        });
        const item = link?.closest(".menu-item");
        item?.classList.add("active");
        const section = item?.closest("details.admin-sidebar-group");
        if (section) section.open = true;
        const group = item?.parentElement?.closest(".menu-item.has-sub");
        if (group) {
            group.classList.add("active", "expand");
            group.querySelector(":scope > .menu-link")?.setAttribute("aria-expanded", "true");
        }
    }

    function placeTableStats(root) {
        const selector = "[data-admin-count], [data-contact-count], [data-newsletter-status], [data-account-message-count], [data-badge-status], [data-plan-count], [data-offer-count], [data-price-count]";
        root.querySelectorAll(selector).forEach(count => {
            const panel = count.closest(".panel-body");
            if (!panel) return;
            const anchors = [...panel.querySelectorAll(".table-responsive, .admin-table-wrap, .admin-category-tree-wrap, .admin-pagination")];
            const anchor = anchors.at(-1);
            if (!anchor) return;
            count.classList.remove("ms-auto");
            count.classList.add("d-block", "text-end", "mt-2");
            anchor.after(count);
        });
    }

    async function navigate(href, pushState = true) {
        const target = new URL(href, window.location.href);
        if (target.origin !== window.location.origin) return;
        navigationRequest?.abort();
        navigationRequest = new AbortController();
        const controller = navigationRequest;
        content.setAttribute("aria-busy", "true");
        try {
            const response = await fetch(target, {
                method: "GET", cache: "no-store", signal: controller.signal,
                headers: { Accept: "text/html", "X-Requested-With": "XMLHttpRequest", "X-Admin-Navigation": "true" }
            });
            if (response.redirected && new URL(response.url).pathname.toLowerCase() === "/auth/login") {
                window.location.assign(response.url);
                return;
            }
            const html = await response.text();
            if (!response.ok) throw new Error(`بارگذاری صفحه با خطای ${response.status} روبه‌رو شد.`);
            const nextDocument = new DOMParser().parseFromString(html, "text/html");
            const nextContent = nextDocument.getElementById("content");
            if (!nextContent) throw new Error("ساختار صفحهٔ دریافت‌شده معتبر نیست.");
            content.innerHTML = nextContent.innerHTML;
            document.title = nextDocument.title;
            for (const selector of [".admin-header-context__label", ".admin-header-context__title"]) {
                const current = document.querySelector(selector), next = nextDocument.querySelector(selector);
                if (current && next) current.textContent = next.textContent;
            }
            if (pushState) history.pushState({ admin: true }, "", target.href);
            setActiveNavigation(target);
            window.AdminPages?.initialize(content);
            window.AdminProductBadges?.initialize(content);
            window.AdminPaidOrdersDispatch?.initialize(content);
            window.AdminUsers?.initialize(content);
            window.AdminVouchers?.initialize(content);
            window.AdminDefinitions?.initialize(content);
            window.AdminMovements?.initialize(content);
            window.AdminFeedback?.initialize(content);
            window.AdminHomeTestimonials?.initialize(content);
            window.AdminContactMessages?.initialize(content);
            window.AdminNewsletterSubscribers?.initialize(content);
            window.AdminStoreReports?.initialize(content);
            window.AdminAccountMessages?.initialize(content);
            window.AdminVariantPrices?.initialize(content);
            window.AdminGeography?.initialize(content);
            window.AdminCoupons?.initialize(content);
            content.querySelectorAll("[data-admin-datatable]").forEach(table => window.AdminUI?.refreshDataTable(table));
            placeTableStats(content);
                content.querySelectorAll("[data-admin-datatable]").forEach(table => window.AdminUI?.refreshDataTable(table));
            const heading = content.querySelector("h1");
            if (heading) {
                heading.tabIndex = -1;
                heading.focus({ preventScroll: true });
            } else content.focus({ preventScroll: true });
        } catch (error) {
            if (error.name === "AbortError") return;
            const alert = document.createElement("div");
            alert.className = "alert alert-danger";
            alert.setAttribute("role", "alert");
            alert.textContent = error.message || "بارگذاری صفحه ناموفق بود.";
            content.replaceChildren(alert);
            window.AdminUI?.notify(alert.textContent, "danger");
        } finally {
            if (navigationRequest === controller) {
                content.removeAttribute("aria-busy");
                navigationRequest = null;
            }
        }
    }

    content.addEventListener("submit", event => {
        const form = event.target;
        if (event.defaultPrevented || !form.matches("[data-system-problems-refresh]")) return;
        const page = form.closest("[data-system-problems]");
        page.querySelectorAll("[data-system-problems-results]").forEach(result => result.remove());
        page.querySelector("[data-system-problems-time]").remove();
        page.querySelector("[data-system-problems-status]").textContent = "در حال بررسی مجدد همهٔ موارد…";
        form.querySelector('button[type="submit"]').disabled = true;
    });

    document.addEventListener("click", event => {
        const link = event.target.closest("a[data-admin-nav]");
        if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || link.target === "_blank") return;
        event.preventDefault();
        void navigate(link.href);
    });

    window.addEventListener("popstate", () => void navigate(location.href, false));
    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", () => {
            window.AdminPages?.initialize(content);
            window.AdminProductBadges?.initialize(content);
            window.AdminPaidOrdersDispatch?.initialize(content);
            window.AdminUsers?.initialize(content);
            window.AdminVouchers?.initialize(content);
            window.AdminDefinitions?.initialize(content);
            window.AdminMovements?.initialize(content);
            window.AdminFeedback?.initialize(content);
            window.AdminHomeTestimonials?.initialize(content);
            window.AdminContactMessages?.initialize(content);
            window.AdminNewsletterSubscribers?.initialize(content);
            window.AdminStoreReports?.initialize(content);
            window.AdminAccountMessages?.initialize(content);
            window.AdminVariantPrices?.initialize(content);
            window.AdminGeography?.initialize(content);
            window.AdminCoupons?.initialize(content);
            content.querySelectorAll("[data-admin-datatable]").forEach(table => window.AdminUI?.refreshDataTable(table));
            placeTableStats(content);
                content.querySelectorAll("[data-admin-datatable]").forEach(table => window.AdminUI?.refreshDataTable(table));
        placeTableStats(content);
        }, { once: true });
    } else {
        window.AdminPages?.initialize(content);
        window.AdminProductBadges?.initialize(content);
        window.AdminPaidOrdersDispatch?.initialize(content);
        window.AdminUsers?.initialize(content);
        window.AdminVouchers?.initialize(content);
        window.AdminDefinitions?.initialize(content);
        window.AdminMovements?.initialize(content);
        window.AdminFeedback?.initialize(content);
        window.AdminHomeTestimonials?.initialize(content);
        window.AdminContactMessages?.initialize(content);
            window.AdminNewsletterSubscribers?.initialize(content);
            window.AdminStoreReports?.initialize(content);
        window.AdminAccountMessages?.initialize(content);
        window.AdminVariantPrices?.initialize(content);
        window.AdminGeography?.initialize(content);
        window.AdminCoupons?.initialize(content);
            content.querySelectorAll("[data-admin-datatable]").forEach(table => window.AdminUI?.refreshDataTable(table));
    }
})();
