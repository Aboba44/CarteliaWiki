// Собирает поисковый индекс из текста страниц и данных мира, оценивает совпадения и открывает результат.
let searchIndex = [];

function normalizeSearchText(value) {
    return String(value || "")
        .normalize("NFKC")
        .toLocaleLowerCase("ru-RU")
        .replace(/ё/g, "е")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim();
}

function getSearchableText(values) {
    const candidates = Array.isArray(values) ? values.flat(Infinity) : [values];

    return candidates
        .filter(value => typeof value === "string")
        .map(value => value.trim())
        .filter(value => {
            if (!value) return false;

            const normalized = normalizeSearchText(value);
            return !/^(?:описание пока не добавлено|определение еще не добавлено|категория пока не проработана|здесь будет (?:подробное )?описание(?: .*)?|description not added)$/.test(normalized);
        })
        .join(" ");
}

function getSearchSectionLabel(sectionId) {
    const translationKey = `sections.${sectionId}`;
    const translated = t(translationKey);

    if (translated !== translationKey) return translated;
    if (sectionId === "home") return currentLanguage === "en" ? "Home" : "Главная";

    return getSectionLabel(sectionId);
}

function addSearchEntry(entries, title, section, contentValues, route, open, hierarchy = []) {
    const cleanTitle = String(title || "").trim();
    if (!cleanTitle) return;

    const cleanHierarchy = (Array.isArray(hierarchy) ? hierarchy : [hierarchy])
        .map(value => getSearchableText(value))
        .filter(Boolean)
        .join(" · ");
    const content = getSearchableText(contentValues);
    const titleKey = normalizeSearchText(cleanTitle);
    const context = [section, ...cleanHierarchy.split(" · ")]
        .filter(Boolean)
        .filter((value, index, values) => {
            const normalized = normalizeSearchText(value);
            return normalized !== titleKey
                && values.findIndex(candidate => normalizeSearchText(candidate) === normalized) === index;
        })
        .join(" · ");

    entries.push({
        title: cleanTitle,
        section,
        context,
        content,
        searchable: normalizeSearchText([cleanTitle, context, content].join(" ")),
        route,
        open
    });
}

function buildSearchIndex() {
    // Индекс собирается из статических секций страницы и из коллекторов каждой системы:
    // система сама описывает, что из её данных попадает в поиск.
    const entries = [];

    const add = item => addSearchEntry(
        entries,
        item.title,
        getSearchSectionLabel(item.section),
        item.content || [],
        item.route,
        item.open || null,
        item.hierarchy || []
    );

    const dynamicContent = [
        "#church-content",
        "#races-content",
        "#gods-content",
        "#worlds-content",
        "#magic-content",
        "#orders-content"
    ].join(",");

    document.querySelectorAll(".content > section").forEach(section => {
        const staticSection = section.cloneNode(true);
        staticSection.querySelectorAll(dynamicContent).forEach(element => element.remove());

        const heading = staticSection.querySelector("h1, h2, h3");
        const title = heading?.textContent.trim() || getSearchSectionLabel(section.id);
        heading?.remove();
        const content = getSearchableText(staticSection.textContent);
        if (!title && !content) return;

        add({
            title,
            section: section.id,
            content: [content],
            route: ROUTES.section(section.id)
        });
    });

    [
        godsSearchEntries,
        racesSearchEntries,
        peoplesSearchEntries,
        churchSearchEntries,
        ordersSearchEntries,
        magicSearchEntries,
        worldsSearchEntries
    ].forEach(collect => collect(add));

    return entries;
}

function getSearchMatches(query) {
    const normalizedQuery = normalizeSearchText(query);
    const terms = normalizedQuery.split(/\s+/).filter(Boolean);
    if (terms.length === 0) return [];

    return searchIndex
        .map(entry => {
            if (!terms.every(term => entry.searchable.includes(term))) return null;

            const normalizedTitle = normalizeSearchText(entry.title);
            const normalizedContext = normalizeSearchText(entry.context);
            let score = 0;

            if (normalizedTitle === normalizedQuery) score += 100;
            else if (normalizedTitle.startsWith(normalizedQuery)) score += 60;
            else if (normalizedTitle.includes(normalizedQuery)) score += 35;
            if (normalizedContext.includes(normalizedQuery)) score += 15;

            return { entry, score };
        })
        .filter(Boolean)
        .sort((left, right) => right.score - left.score || left.entry.title.localeCompare(right.entry.title, currentLanguage));
}

function renderSearchResults(query) {
    const results = document.getElementById("search-results");
    const status = document.getElementById("search-status");
    if (!results || !status) return;

    results.replaceChildren();
    if (!normalizeSearchText(query)) {
        status.textContent = t("search.hint");
        status.hidden = false;
        return;
    }

    const matches = getSearchMatches(query).slice(0, 10);
    status.hidden = false;
    status.textContent = matches.length
        ? t("search.resultCount").replace("{count}", String(matches.length))
        : t("search.noResults");

    matches.forEach(({ entry }) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "search-result";
        button.setAttribute("role", "option");
        button.addEventListener("click", () => openSearchResult(entry));

        const title = document.createElement("span");
        title.className = "search-result-title";
        title.textContent = entry.title;
        button.appendChild(title);

        if (entry.context) {
            const context = document.createElement("span");
            context.className = "search-result-context";
            context.textContent = entry.context;
            button.appendChild(context);
        }

        if (entry.content) {
            const snippet = document.createElement("span");
            snippet.className = "search-result-snippet";
            snippet.textContent = entry.content.length > 170
                ? `${entry.content.slice(0, 167).trimEnd()}...`
                : entry.content;
            button.appendChild(snippet);
        }

        results.appendChild(button);
    });
}

function closeSearch(restoreFocus = false) {
    const panel = document.getElementById("search-panel");
    const toggle = document.getElementById("search-toggle");
    if (!panel || !toggle) return;

    panel.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    if (restoreFocus) toggle.focus();
}

function toggleSearch() {
    const panel = document.getElementById("search-panel");
    const input = document.getElementById("site-search-input");
    const toggle = document.getElementById("search-toggle");
    if (!panel || !input || !toggle) return;

    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) {
        renderSearchResults(input.value);
        input.focus();
    }
}

function openSearchResult(entry) {
    closeSearch();

    if (entry.open) {
        entry.open();
        return;
    }

    if (entry.route) {
        setWikiRoute(entry.route);
        handleWikiRoute(true);
    }
}

function openRandomArticle() {
    const candidates = searchIndex.filter(entry =>
        entry.route &&
        entry.content &&
        entry.route.slice(1).includes("/")
    );

    if (candidates.length === 0) {
        console.error("Could not open a random article: no published article is available.");
        return;
    }

    const currentRoute = window.location.hash;
    const otherCandidates = candidates.filter(entry => entry.route !== currentRoute);
    const pool = otherCandidates.length > 0 ? otherCandidates : candidates;
    const entry = pool[Math.floor(Math.random() * pool.length)];
    openSearchResult(entry);
}

async function loadMagicArticleSearchTexts() {
    // Догружает тексты статей в поисковый индекс после старта, не блокируя интерфейс.
    const sources = [];

    magic.foundations.forEach(topic => {
        if (topic.contentFile) {
            sources.push({
                route: ROUTES.magicFoundation(topic.id),
                file: topic.contentFile
            });
        }
    });

    Object.entries(magic.types).forEach(([typeId, type]) => {
        if (type.contentFile) {
            sources.push({
                route: ROUTES.magicType(typeId),
                file: type.contentFile
            });
        }
    });

    await Promise.all(sources.map(async source => {
        try {
            const url = new URL(source.file, document.baseURI);
            const response = await fetch(url);
            if (!response.ok) return;

            const text = markdownToPlainText(await response.text());
            if (!text) return;

            const entry = searchIndex.find(item => item.route === source.route);
            if (!entry) return;

            entry.content = [entry.content, text].filter(Boolean).join(" ");
            entry.searchable = normalizeSearchText([entry.title, entry.context, entry.content].join(" "));
        } catch (error) {
            // Статья недоступна — поиск продолжает работать по описанию.
        }
    }));
}

function initializeSearch() {
    const input = document.getElementById("site-search-input");
    const panel = document.getElementById("search-panel");
    const toggle = document.getElementById("search-toggle");
    if (!input || !panel || !toggle) return;

    searchIndex = buildSearchIndex();
    loadMagicArticleSearchTexts().then(() => {
        if (input.value.trim()) renderSearchResults(input.value);
    });
    input.addEventListener("input", () => renderSearchResults(input.value));
    input.addEventListener("keydown", event => {
        if (event.key === "Enter") {
            const firstResult = document.querySelector("#search-results .search-result");
            if (firstResult) {
                event.preventDefault();
                firstResult.click();
            }
        } else if (event.key === "ArrowDown") {
            const firstResult = document.querySelector("#search-results .search-result");
            if (firstResult) {
                event.preventDefault();
                firstResult.focus();
            }
        }
    });

    document.addEventListener("pointerdown", event => {
        if (!panel.contains(event.target) && !toggle.contains(event.target)) closeSearch();
    });

    document.addEventListener("keydown", event => {
        if (event.key === "Escape" && !panel.hidden) {
            closeSearch(true);
        } else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            if (panel.hidden) toggleSearch();
            else input.focus();
        }
    });
}
