// Список орденов и их описание; функции поддерживают показ как отдельно, так и внутри Церкви.
// Внутри Церкви разметка остаётся прежней, отдельная страница использует общий каркас wiki-page.

function renderOrders(targetId = "orders-content") {
    const content = document.getElementById(targetId);

    if (!content) return;

    if (targetId === "church-content") {
        content.innerHTML = renderWikiPage(
            "Церковь · Святые ордена",
            "Святые ордена",
            "Выберите орден, чтобы открыть его описание.",
            renderWikiCards(Object.entries(orders), ([id, order]) => `
                <button class="wiki-card"
                        onclick="showOrder('${id}', '${targetId === 'church-content'}')">
                    <h2>${escapeHtml(order.name)}</h2>
                    <p>${escapeHtml(order.description)}</p>
                </button>
            `)
        );
        return;
    }

    setBreadcrumbs([{ label: "Святые ордена" }]);

    const cards = renderWikiCards(Object.entries(orders), ([id, order]) => `
        <button class="wiki-card" type="button" onclick="showOrder('${id}', false)">
            <span class="wiki-card-meta">${escapeHtml(church.branches[order.branch]?.name || "Орден")}</span>
            <h2>${escapeHtml(order.name)}</h2>
            ${order.description && !isPlaceholderText(order.description)
                ? `<p>${escapeHtml(order.description)}</p>`
                : ""}
        </button>
    `);

    content.innerHTML = renderWikiPage(
        "Церковь",
        "Святые ордена",
        "Выберите орден, чтобы открыть его описание.",
        cards
    );
}

function showOrders(fromChurchContext = false) {
    if (fromChurchContext) {
        showSection("church");
        renderOrders("church-content");
        return;
    }

    showSection("orders", true);
    renderOrders();
}

function showOrder(orderId, fromChurchContext = false, syncRoute = true) {
    const order = orders[orderId];
    const isChurchContext = fromChurchContext === true || fromChurchContext === "true";
    const targetId = isChurchContext ? "church-content" : "orders-content";
    const content = document.getElementById(targetId);

    if (!order || !content) return;

    if (isChurchContext) {
        const { section, parts } = parseRoute();
        const topicIndex = Number(parts[4]);
        const topic = section === "church" && parts[3] === "topic" && Number.isInteger(topicIndex)
            ? church.branches[parts[1]]?.chambers[parts[2]]?.topics[topicIndex]
            : null;

        if (topic) {
            const [, branchId, chamberId] = parts;
            if (syncRoute) setWikiRoute(ROUTES.churchTopicOrder(branchId, chamberId, topicIndex, orderId));
            setChurchBreadcrumbs(branchId, chamberId, topic.name, order.name, topicIndex);
        }

        const hasDescription = order.description && !isPlaceholderText(order.description);

        content.innerHTML = renderWikiPage(
            "Церковь · Святые ордена",
            order.name,
            hasDescription ? order.description : "",
            hasDescription ? "" : `<p class="page-empty">${PLACEHOLDER_TEXT}</p>`
        );
        return;
    }

    if (syncRoute) setWikiRoute(ROUTES.order(orderId));
    setBreadcrumbs([
        { label: "Святые ордена", route: ROUTES.orders() },
        { label: order.name }
    ]);

    const hasDescription = order.description && !isPlaceholderText(order.description);

    content.innerHTML = renderWikiPage(
        "Церковь · Святые ордена",
        order.name,
        hasDescription ? order.description : "",
        hasDescription ? "" : `<p class="page-empty">${PLACEHOLDER_TEXT}</p>`
    );
}

// Поисковый индекс: святые ордена.
function ordersSearchEntries(add) {
    const churchOrdersRoute = getChurchOrdersTopicRoute();

    Object.entries(orders).forEach(([orderId, order]) => {
        add({
            title: order.name,
            section: "church",
            content: [order.description],
            route: churchOrdersRoute
                ? `${churchOrdersRoute}/order/${encodeRoutePart(orderId)}`
                : ROUTES.order(orderId),
            hierarchy: [church.branches[order.branch]?.name || order.branch, getSearchSectionLabel("orders")]
        });
    });
}
