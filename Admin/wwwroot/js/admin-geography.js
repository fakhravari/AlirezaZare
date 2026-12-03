(() => {
    "use strict";
    const initialized = new WeakSet(), ui = window.AdminUI, api = "/api/admin/store/geography";
    function initialize(root) {
        const page = root.querySelector("[data-geography]");
        if (!page || initialized.has(page)) return;
        initialized.add(page);
        const form = page.querySelector("[data-geo-form]"), status = page.querySelector("[data-geo-status]"), rows = page.querySelector("[data-geo-rows]"), search = page.querySelector("[data-geo-search]");
        const modal = page.querySelector("[data-geo-modal]");
        const modalTitle = page.querySelector("[data-geo-modal-title]");
        const flagStatus = page.querySelector("[data-geo-upload-status]");
        const existingFlag = page.querySelector("[data-geo-existing-flag]");
        const modalInstance = window.bootstrap?.Modal?.getOrCreateInstance(modal);
        let data = { countries: [], provinces: [], cities: [] }, kind = "countries", provinceCountryFilter = "", cityProvinceFilter = "", busy = true, available = false, countryLengthHome = null, countryButtonsHome = null, hasLoadedDefaults = false;
        const tabs = [...page.querySelectorAll("[data-geo-tab]")], submit = form.querySelector('[type="submit"]'), retry = page.querySelector("[data-geo-retry]");
        submit.disabled = true;
        const request = (url, method = "GET", body) => ui.getJson(url, { method, headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(method !== "GET" ? { RequestVerificationToken: form.querySelector('[name="__RequestVerificationToken"]').value } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
        const countryFilter = page.querySelector("[data-geo-filter-country]"), provinceFilter = page.querySelector("[data-geo-filter-province]"), centerFilter = page.querySelector("[data-geo-filter-center]");
        const normalize = value => value.toLocaleLowerCase().replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[\s‌]+/g, " ").trim();
        function validateProvinceCenter() {
            const checkbox = form.elements.isProvinceCenter;
            const provinceId = form.elements.provinceId.value;
            const currentId = form.elements.id.value;
            const duplicate = kind === "cities" && checkbox.checked && provinceId && data.cities.some(city =>
                String(city.provinceId) === provinceId && String(city.id) !== currentId && city.isProvinceCenter === true);
            checkbox.setCustomValidity(duplicate ? "برای این استان، شهر دیگری به‌عنوان مرکز ثبت شده است. ابتدا مرکز فعلی را بردارید." : "");
            return !duplicate;
        }
        function provinces(selected = "") {
            const country = form.elements.countryId.value;
            form.elements.provinceId.replaceChildren(new Option("استان را انتخاب کنید", ""), ...data.provinces.filter(p => String(p.countryId) === country).map(p => new Option(p.nameFa, p.id)));
            form.elements.provinceId.value = String(selected || "");
            form.elements.provinceId.setCustomValidity("");
            validateProvinceCenter();
        }
        function updateFilters() {
            page.querySelector("[data-geo-filter-country-container]").hidden = kind === "countries";
            page.querySelector("[data-geo-filter-province-container]").hidden = kind !== "cities";
            page.querySelector("[data-geo-filter-center-container]").hidden = kind !== "cities";
            countryFilter.replaceChildren(new Option("همهٔ کشورها", ""), ...data.countries.map(country => new Option(country.nameFa, country.id)));
            countryFilter.value = provinceCountryFilter;
            if (countryFilter.value !== provinceCountryFilter) provinceCountryFilter = "";
            provinceFilter.replaceChildren(new Option("همهٔ استان‌ها", ""), ...data.provinces.filter(province => !provinceCountryFilter || String(province.countryId) === provinceCountryFilter).map(province => new Option(province.nameFa, province.id)));
            provinceFilter.value = cityProvinceFilter;
            if (provinceFilter.value !== cityProvinceFilter) cityProvinceFilter = "";
            if (kind !== "cities") centerFilter.value = "";
        }
        function reset() {
            form.reset(); form.elements.id.value = "";
            [...form.elements].forEach(element => { if (typeof element.setCustomValidity === "function") element.setCustomValidity(""); });
            form.elements.countryId.replaceChildren(new Option("کشور را انتخاب کنید", ""), ...data.countries.map(c => new Option(c.nameFa, c.id)));
            if (kind !== "countries") {
                const iranId = data.countries.find(country => country.code === "IR")?.id;
                const selectedProvince = kind === "cities" ? data.provinces.find(province => String(province.id) === cityProvinceFilter) : null;
                form.elements.countryId.value = provinceCountryFilter || String(selectedProvince?.countryId || iranId || "");
            }
            provinces(kind === "cities" ? cityProvinceFilter : "");
            const country = kind !== "countries", province = kind === "cities";
            form.elements.nameFa.maxLength = form.elements.nameEn.maxLength = province ? 200 : 150;
            page.querySelector("[data-geo-country]").hidden = !country; page.querySelector("[data-geo-province]").hidden = !province; page.querySelector("[data-geo-code]").hidden = country;
            form.elements.countryId.disabled = !country; form.elements.countryId.required = country;
            form.elements.provinceId.disabled = !province; form.elements.provinceId.required = province;
            form.elements.code.disabled = country; form.elements.code.required = !country;
            page.querySelector("[data-geo-flag]").hidden = country;
            page.querySelectorAll("[data-geo-coordinates]").forEach(element => { element.hidden = !country; });
            page.querySelector("[data-geo-center]").hidden = !province;
            form.elements.flagPath.disabled = country;
            form.elements.flagFile.disabled = country;
            existingFlag.hidden = true;
            flagStatus.textContent = "";
            form.elements.latitude.disabled = form.elements.longitude.disabled = !country;
            form.elements.isProvinceCenter.disabled = !province;
        }
        function render() {
            const table = page.querySelector("[data-admin-datatable]");
            const toolbar = page.querySelector("[data-geo-table-toolbar]");
            const pageLengthSlot = page.querySelector("[data-geo-page-length]");
            const exportSlot = page.querySelector("[data-geo-export]");
            const movedButtons = exportSlot.querySelector(".dt-buttons");
            if (movedButtons && countryButtonsHome?.isConnected) countryButtonsHome.append(movedButtons);
            countryButtonsHome = null;
            const movedLength = pageLengthSlot.querySelector(".dt-length");
            if (movedLength && countryLengthHome?.isConnected) {
                const homeRow = countryLengthHome.closest(".dt-layout-row");
                if (homeRow) homeRow.hidden = false;
                countryLengthHome.hidden = false;
                countryLengthHome.append(movedLength);
            }
            countryLengthHome = null;
            toolbar.classList.toggle("geo-table-toolbar--countries", kind === "countries");
            ui.destroyDataTable(table);
            table.classList.toggle("admin-geography-countries", kind === "countries");
            table.dataset.adminPageLength = kind === "provinces" || kind === "cities"
                ? String(Math.max(data[kind].length, 1))
                : kind === "countries" ? "20" : "25";
            const columns = {
                countries: [["شناسه", "id"], ["پرچم", "flagUrl"], ["نام فارسی", "nameFa"], ["نام انگلیسی", "nameEn"], ["کد کشور", "code"]],
                provinces: [["شناسه", "id"], ["نام فارسی", "nameFa"], ["نام انگلیسی", "nameEn"], ["کشور", "parentName"], ["شناسه کشور", "countryId"], ["عرض جغرافیایی", "latitude"], ["طول جغرافیایی", "longitude"]],
                cities: [["شناسه", "id"], ["نام فارسی", "nameFa"], ["نام انگلیسی", "nameEn"], ["کشور / استان", "parentName"], ["شناسه کشور", "countryId"], ["شناسه استان", "provinceId"], ["عرض جغرافیایی", "latitude"], ["طول جغرافیایی", "longitude"], ["مرکز استان", "isProvinceCenter"]]
            }[kind];
            const headings = page.querySelector("thead tr");
            headings.replaceChildren(...[...columns.map(column => column[0]), "عملیات"].map(title => {
                const th = document.createElement("th"); th.scope = "col"; th.textContent = title; return th;
            }));
            rows.replaceChildren(); const query = normalize(search.value);
            const display = (item, key) => key === "isProvinceCenter" ? (item[key] == null ? "—" : item[key] ? "بله" : "خیر") : (item[key] == null || item[key] === "" ? "—" : String(item[key]));
            const items = data[kind].filter(x => (kind === "countries" || !provinceCountryFilter || String(x.countryId) === provinceCountryFilter) && (kind !== "cities" || !cityProvinceFilter || String(x.provinceId) === cityProvinceFilter) && (kind !== "cities" || !centerFilter.value || String(!!x.isProvinceCenter) === centerFilter.value) && columns.some(([, key]) => normalize(display(x, key)).includes(query)));
            for (const item of items) {
                const tr = document.createElement("tr");
                for (const [, key] of columns) {
                    const td = document.createElement("td");
                    if (kind === "countries" && key === "flagUrl" && item.flagUrl) {
                        const image = document.createElement("img");
                        image.className = "geo-country-flag";
                        image.src = item.flagUrl;
                        image.alt = `پرچم ${item.nameFa}`;
                        image.loading = "lazy";
                        image.decoding = "async";
                        image.addEventListener("error", () => { td.textContent = "پرچم در دسترس نیست"; }, { once: true });
                        td.append(image);
                    } else {
                        td.textContent = display(item, key);
                    }
                    tr.append(td);
                }
                const td = document.createElement("td"), edit = document.createElement("button"), del = document.createElement("button");
                edit.type = del.type = "button"; edit.className = "btn btn-sm btn-default me-1"; del.className = "btn btn-sm btn-danger"; edit.textContent = "ویرایش"; del.textContent = "حذف";
                del.dataset.adminConfirm = `آیا ${item.nameFa} حذف شود؟`;
                edit.setAttribute("aria-label", `ویرایش ${item.nameFa}`); del.setAttribute("aria-label", `حذف ${item.nameFa}`);
                edit.addEventListener("click", () => {
                    if (busy || !available) return;
                    reset();
                    form.elements.id.value = item.id;
                    form.elements.nameFa.value = item.nameFa;
                    form.elements.nameEn.value = item.nameEn;
                    form.elements.code.value = item.code || "";
                    form.elements.flagPath.value = item.flagPath || "";
                    existingFlag.hidden = !item.flagPath;
                    form.elements.latitude.value = item.latitude ?? "";
                    form.elements.longitude.value = item.longitude ?? "";
                    form.elements.isProvinceCenter.checked = !!item.isProvinceCenter;
                    if (item.countryId) {
                        form.elements.countryId.value = item.countryId;
                        provinces(item.provinceId);
                    }
                    modalTitle.textContent = `ویرایش ${item.nameFa}`;
                    modalInstance?.show();
                    window.setTimeout(() => form.elements.nameFa.focus(), 150);
                });
                del.addEventListener("click", async () => { if (busy || !available) return; busy = true; try { const result = await request(`${api}/${kind}/${item.id}`, "DELETE"); ui.notify(result.message, "success"); reset(); await refresh(); } catch (error) { await handleMutationError(error); } finally { busy = false; } });
                td.append(edit, del); tr.append(td); rows.append(tr);
            }
            ui.refreshDataTable(page.querySelector("[data-admin-datatable]"));
            if (kind === "countries") {
                const buttons = table.closest(".dt-container")?.querySelector(".dt-buttons");
                if (buttons) { countryButtonsHome = buttons.parentElement; exportSlot.append(buttons); }
                const lengthControl = table.closest(".dt-container")?.querySelector(".dt-length");
                if (lengthControl) {
                    countryLengthHome = lengthControl.parentElement;
                    pageLengthSlot.append(lengthControl);
                    const homeRow = countryLengthHome.closest(".dt-layout-row");
                    if (homeRow && [...homeRow.children].every(cell => cell === countryLengthHome || !cell.textContent.trim())) homeRow.hidden = true;
                    if (countryLengthHome && !countryLengthHome.textContent.trim() && countryLengthHome.children.length === 0) countryLengthHome.hidden = true;
                }
            }
            status.classList.add("visually-hidden");
            status.textContent = `${new Intl.NumberFormat("fa-IR").format(items.length)} مورد`;
        }
        async function handleMutationError(error) {
            if (error instanceof TypeError || error?.name === "AbortError") {
                ui.notify("نتیجهٔ عملیات نامشخص است؛ پیش از تلاش دوباره فهرست را بررسی کنید.", "danger");
                reset();
                await refresh();
                return;
            }
            ui.notify(error.message, "danger");
        }
        async function refresh(defaultIranBushehr = false) {
            available = false; submit.disabled = true; retry.hidden = true; status.classList.remove("visually-hidden"); status.textContent = "در حال دریافت اطلاعات…";
            const query = new URLSearchParams();
            if (defaultIranBushehr) query.set("defaults", "true");
            else {
                if (provinceCountryFilter) query.set("countryId", provinceCountryFilter);
                if (cityProvinceFilter) query.set("provinceId", cityProvinceFilter);
            }
            const url = query.size ? `${api}?${query}` : api;
            try {
                data = await request(url);
                if (defaultIranBushehr) {
                    provinceCountryFilter = String(data.countries.find(country => country.code === "IR")?.id || "");
                    cityProvinceFilter = String(data.provinces.find(province => province.nameFa === "بوشهر")?.id || "");
                    hasLoadedDefaults = true;
                }
                available = true; updateFilters(); reset(); render(); submit.disabled = false;
            }
            catch (error) { rows.replaceChildren(); status.textContent = `دریافت فهرست ناموفق بود: ${error.message}`; retry.hidden = false; }
        }
        tabs.forEach((tab, index) => {
            tab.addEventListener("click", () => { if (busy || !available) return; kind = tab.dataset.geoTab; tabs.forEach(t => { const active = t === tab; t.classList.toggle("active", active); t.setAttribute("aria-selected", String(active)); t.tabIndex = active ? 0 : -1; }); page.querySelector("[data-geo-panel]").setAttribute("aria-labelledby", tab.id); search.value = ""; updateFilters(); reset(); render(); });
            tab.addEventListener("keydown", event => { let next; if (event.key === "ArrowRight") next = (index + tabs.length - 1) % tabs.length; else if (event.key === "ArrowLeft") next = (index + 1) % tabs.length; else if (event.key === "Home") next = 0; else if (event.key === "End") next = tabs.length - 1; else return; if (busy || !available) return; event.preventDefault(); tabs[next].focus(); tabs[next].click(); });
        });
        countryFilter.addEventListener("change", async () => {
            if (busy || !available) return;
            provinceCountryFilter = countryFilter.value; cityProvinceFilter = ""; updateFilters();
            busy = true; await refresh(); busy = false;
        });
        provinceFilter.addEventListener("change", async () => {
            if (busy || !available) return;
            cityProvinceFilter = provinceFilter.value;
            busy = true; await refresh(); busy = false;
        });
        centerFilter.addEventListener("change", () => { if (!busy && available) render(); });
        form.elements.countryId.addEventListener("change", () => provinces());
        form.elements.provinceId.addEventListener("change", validateProvinceCenter);
        form.elements.isProvinceCenter.addEventListener("change", validateProvinceCenter);
        page.querySelector("[data-geo-create]").addEventListener("click", () => {
            if (busy || !available) return;
            reset();
            const labels = { countries: "کشور", provinces: "استان", cities: "شهر" };
            modalTitle.textContent = `افزودن ${labels[kind]}`;
            modalInstance?.show();
        });
        search.addEventListener("input", () => { if (!busy && available) render(); });
        form.addEventListener("submit", async event => { event.preventDefault(); if (busy || !available) return; validateProvinceCenter(); if (!form.reportValidity()) return; busy = true; const button = form.querySelector('[type="submit"]'); button.disabled = true;
            const id = form.elements.id.value, flagFile = kind === "countries" ? form.elements.flagFile.files[0] : null;
            if (flagFile && (flagFile.size === 0 || flagFile.size > 10_000_000)) {
                flagStatus.textContent = "حجم تصویر باید بیشتر از صفر و حداکثر ۱۰ مگابایت باشد.";
                busy = false; button.disabled = false; return;
            }
            const body = { nameFa: form.elements.nameFa.value, nameEn: form.elements.nameEn.value, code: form.elements.code.value, countryId: Number(form.elements.countryId.value) || null, provinceId: Number(form.elements.provinceId.value) || null, flagPath: form.elements.flagPath.value, latitude: form.elements.latitude.value === "" ? null : Number(form.elements.latitude.value), longitude: form.elements.longitude.value === "" ? null : Number(form.elements.longitude.value), isProvinceCenter: form.elements.isProvinceCenter.checked, updateDetails: !flagFile };
            try {
                const result = await request(`${api}/${kind}${id ? `/${id}` : ""}`, id ? "PUT" : "POST", body);
                if (flagFile) {
                    if (!id && !result.id) throw new Error("کشور ذخیره شد، اما شناسهٔ آن دریافت نشد؛ فهرست را بررسی کنید.");
                    if (!id) form.elements.id.value = result.id;
                    const upload = new FormData();
                    upload.set("kind", "country");
                    upload.set("countryCode", body.code.trim().toUpperCase());
                    upload.set("file", flagFile);
                    const token = form.querySelector('[name="__RequestVerificationToken"]').value;
                    flagStatus.textContent = "در حال بارگذاری پرچم…";
                    try {
                        const media = await ui.getJson("/api/admin/store/media", { method: "POST", headers: { RequestVerificationToken: token }, body: upload });
                        form.elements.flagPath.value = media.path;
                    } catch (error) {
                        modalTitle.textContent = `ویرایش ${body.nameFa}`;
                        flagStatus.textContent = `کشور ذخیره شد، اما پرچم بارگذاری نشد: ${error.message || "خطای ارتباط"}. برای تلاش دوباره ذخیره را بزنید.`;
                        ui.notify(flagStatus.textContent, "danger");
                        try { data = await request(api); render(); } catch { status.classList.remove("visually-hidden"); status.textContent = "فهرست به‌روز نشد؛ دوباره دریافت کنید."; }
                        return;
                    }
                }
                ui.notify(result.message, "success");
                modalInstance?.hide();
                reset();
                await refresh();
            } catch (error) {
                if (error.message === "برای این استان، شهر دیگری به‌عنوان مرکز ثبت شده است. ابتدا مرکز فعلی را بردارید.") {
                    form.elements.isProvinceCenter.setCustomValidity(error.message);
                    form.elements.isProvinceCenter.reportValidity();
                } else await handleMutationError(error);
            } finally {
                busy = false;
                button.disabled = !available;
            }
        });
        retry.addEventListener("click", async () => { if (busy) return; busy = true; await refresh(!hasLoadedDefaults); busy = false; });
        reset(); refresh(true).finally(() => { busy = false; });
    }
    window.AdminGeography = Object.freeze({ initialize });
})();
