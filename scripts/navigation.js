// Общая навигация: переключение секций, меню и восстановление страниц по URL-хешу.
let currentSection = "home";

/* =========================
   МОБИЛЬНОЕ МЕНЮ
   ========================= */

const MOBILE_NAV_QUERY = "(max-width: 700px)";

function isMobileNavLayout() {
    return window.matchMedia(MOBILE_NAV_QUERY).matches;
}

function isNavOpen() {
    return Boolean(document.querySelector(".app")?.classList.contains("is-nav-open"));
}

function setNavOpen(isOpen, restoreFocus = false) {
    // На широких экранах меню живёт в колонке, поэтому состояние сбрасывается.
    const app = document.querySelector(".app");
    const toggle = document.getElementById("nav-toggle");
    if (!app) return;

    const shouldOpen = Boolean(isOpen) && isMobileNavLayout();

    app.classList.toggle("is-nav-open", shouldOpen);
    document.body.classList.toggle("is-nav-open", shouldOpen);
    toggle?.setAttribute("aria-expanded", String(shouldOpen));

    if (shouldOpen) {
        const firstItem = document.querySelector("#site-nav button, #site-nav a");
        window.requestAnimationFrame(function () {
            firstItem?.focus();
        });
    } else if (restoreFocus && isMobileNavLayout()) {
        toggle?.focus();
    }
}

function toggleNav() {
    setNavOpen(!isNavOpen());
}

function closeNav(restoreFocus = false) {
    setNavOpen(false, restoreFocus);
}

function updateActiveNav(section) {
    document.querySelectorAll(".sidebar nav [data-nav-section]").forEach(function (element) {
        const isActive = element.dataset.navSection
            .split(",")
            .map(function (item) { return item.trim(); })
            .includes(section);

        element.classList.toggle("is-active", isActive);
        if (isActive) {
            element.setAttribute("aria-current", "true");
        } else {
            element.removeAttribute("aria-current");
        }
    });
}

function showSection(section, setRootRoute = false, syncGodRoute = true, syncRoute = true) {
    // Показывает одну секцию и синхронизирует активный пункт меню и основной маршрут.
    const sections = document.querySelectorAll(".content section");
    const selected = document.getElementById(section);

    if (!selected) return;

    const sectionChanged = currentSection !== section;

    document.querySelector(".app")?.classList.toggle("is-home", section === "home");
    if (section === "home" || sectionChanged) window.scrollTo(0, 0);

    if (
        syncGodRoute &&
        currentSection === "gods" &&
        section !== "gods" &&
        /^#gods(?:\/|$)/.test(window.location.hash)
    ) {
        window.history.replaceState({ route: section }, "", `#${section}`);
    }

    currentSection = section;
    if (setRootRoute || sectionChanged) {
        const definition = WIKI_SECTIONS[section];
        setBreadcrumbs(definition?.breadcrumbs ? definition.breadcrumbs() : [{ label: getSectionLabel(section) }]);
    }

    if (setRootRoute && syncRoute) {
        setWikiRoute(ROUTES.section(section));
    }

    sections.forEach(function (item) {
        item.style.display = "none";
    });

    selected.style.display = section === "home" ? "flex" : "block";
    if (sectionChanged) {
        selected.classList.remove("section-enter");
        void selected.offsetWidth;
        selected.classList.add("section-enter");
    }
    updateActiveNav(section);
    WIKI_SECTIONS[section]?.onShow?.();
}

function closeFactionMenu() {
    document.querySelectorAll(".menu-dropdown").forEach(function (menu) {
        const toggle = menu.querySelector(":scope > button");

        menu.classList.remove("is-open");

        if (toggle) {
            toggle.setAttribute("aria-expanded", "false");
        }
    });
}

function toggleFactionMenu(event) {
    const menu = event.currentTarget.closest(".menu-dropdown");

    if (!menu) return;

    const isOpen = menu.classList.contains("is-open");
    if (isOpen) {
        closeFactionMenu();
        return;
    }

    closeFactionMenu();
    menu.classList.add("is-open");
    event.currentTarget.setAttribute("aria-expanded", "true");
    event.stopPropagation();
}

document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
        if (isNavOpen()) closeNav(true);
        closeFactionMenu();
    }
});

document.addEventListener("pointerdown", function (event) {
    if (!event.target.closest?.(".menu-dropdown")) {
        closeFactionMenu();
    }
});

document.addEventListener("click", function (event) {
    if (event.target.closest?.(".dropdown-content button")) {
        closeFactionMenu();
    }
});

document.getElementById("site-nav")?.addEventListener("click", function (event) {
    if (!isMobileNavLayout()) return;

    const button = event.target.closest("button");
    if (!button) return;

    // Переключатели выпадающих подменю оставляют панель открытой.
    if (button.matches(".menu-dropdown > button")) return;

    closeNav(true);
});

window.matchMedia(MOBILE_NAV_QUERY).addEventListener("change", function (event) {
    if (!event.matches) setNavOpen(false);
});


/* =========================
   СТАРТОВАЯ СТРАНИЦА
   ========================= */


function handleWikiRoute(force = false) {
    // Разбирает адрес вида #church/... и вызывает нужный рендерер раздела или статьи.
    const hash = window.location.hash;
    if (!force && hash === lastResolvedHash) return;
    lastResolvedHash = hash;

    const { section, parts } = parseRoute(hash);
    if (section === "church" && parts[1] === "hierarchy") {
        showChurchHierarchy(false);
        return;
    }

    hideChurchHierarchyScreen();
    const selected = document.getElementById(section);

    if (!selected) {
        showSection("home", true, false, false);
        return;
    }

    if (section === "gods") {
        handleGodRoute();
        return;
    }

    showSection(section, true, false, false);

    if (section === "church") {
        const [, branchId, chamberId, type, topicId, detailType, detailId] = parts;
        if (branchId && church.branches[branchId]) {
            if (chamberId === "about") {
                showChurchBranchPage(branchId, false);
            } else {
                showChurchBranch(branchId, false);
                if (chamberId && church.branches[branchId].chambers[chamberId]) {
                    showChurchChamber(branchId, chamberId, false);
                    if (type === "topic" && /^\d+$/.test(topicId || "")) {
                        openChurchTopic(branchId, chamberId, Number(topicId), false);
                        if (detailType === "order" && detailId) {
                            showOrder(detailId, true, false);
                        }
                    }
                }
            }
        } else {
            renderChurchContent();
        }
    } else if (section === "belonging") {
        renderBelongingRoot();
        const [, belongingId, categoryId, raceId, peopleView, peopleCategoryId, peopleId] = parts;
        if (belongingId && raceBelongings[belongingId]) {
            showBelonging(belongingId, false);
            if (categoryId && raceBelongings[belongingId].categories[categoryId]) {
                showCreatureCategory(belongingId, categoryId, false);
                if (raceId && races[raceId]) {
                    const peopleGroup = races[raceId].peoples ? peoples[races[raceId].peoples] : null;
                    const peopleCategory = peopleGroup && peopleGroup.categories[peopleCategoryId];
                    const people = peopleCategory && peopleCategory.entries && peopleCategory.entries[peopleId];

                    if (peopleView === "peoples" && people) {
                        showPeople(raceId, categoryId, peopleCategoryId, peopleId, false);
                    } else {
                        showRace(raceId, categoryId, false);
                        if (peopleView === "peoples" && peopleCategory) {
                            scrollToRacePeopleGroup(peopleCategoryId);
                        }
                    }
                }
            }
        }
    } else if (section === "orders") {
        renderOrders();
        if (parts[1] && orders[parts[1]]) {
            showOrder(parts[1], false, false);
        }
    } else if (section === "worlds") {
        const [, detailType, detailId] = parts;
        const decodedDetailId = detailId ? decodeRoutePart(detailId) : null;

        if (detailType === "world" && worlds[decodedDetailId]) {
            showWorld(decodedDetailId, false);
        } else {
            renderWorlds();
        }
    } else if (section === "magic") {
        const [, detailType, detailId] = parts;
        const decodedDetailId = detailId ? decodeRoutePart(detailId) : null;
        const hasFoundation = detailType === "foundation" &&
            magic.foundations.some(topic => topic.id === decodedDetailId);
        const hasType = detailType === "type" && Boolean(magic.types[decodedDetailId]);

        if (hasFoundation) {
            showMagicFoundation(decodedDetailId, false);
        } else if (hasType) {
            showMagicType(decodedDetailId, false);
        } else {
            renderMagic();
        }
    }

}
