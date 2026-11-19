// Единое место для маршрутов сайта: формат адреса задаётся здесь, а не в каждом рендере.
// Рендеры и поиск строят ссылки через ROUTES, навигация разбирает адрес через parseRoute.

function encodeRoutePart(value) {
    return encodeURIComponent(String(value ?? ""));
}

function decodeRoutePart(value) {
    try {
        return decodeURIComponent(value);
    } catch (error) {
        return String(value ?? "");
    }
}

function parseRoute(hash = window.location.hash) {
    // "#church/silver/valor/topic/1" → { section: "church", parts: [...] }.
    // "races" оставлен синонимом "belonging": старые ссылки продолжают работать.
    const parts = String(hash || "")
        .replace(/^#/, "")
        .split("/")
        .filter(Boolean)
        .map(decodeRoutePart);
    const root = parts[0] || "home";

    return {
        section: root === "races" ? "belonging" : root,
        parts
    };
}

const ROUTES = {
    section: sectionId => `#${sectionId}`,

    church: () => "#church",
    churchHierarchy: () => "#church/hierarchy",
    churchBranch: branchId => `#church/${encodeRoutePart(branchId)}`,
    churchBranchAbout: branchId => `#church/${encodeRoutePart(branchId)}/about`,
    churchChamber: (branchId, chamberId) =>
        `#church/${encodeRoutePart(branchId)}/${encodeRoutePart(chamberId)}`,
    churchTopic: (branchId, chamberId, topicIndex) =>
        `${ROUTES.churchChamber(branchId, chamberId)}/topic/${topicIndex}`,
    churchTopicOrder: (branchId, chamberId, topicIndex, orderId) =>
        `${ROUTES.churchTopic(branchId, chamberId, topicIndex)}/order/${encodeRoutePart(orderId)}`,

    orders: () => "#orders",
    order: orderId => `#orders/${encodeRoutePart(orderId)}`,

    belonging: belongingId => `#belonging/${encodeRoutePart(belongingId)}`,
    belongingCategory: (belongingId, categoryId) =>
        `#belonging/${encodeRoutePart(belongingId)}/${encodeRoutePart(categoryId)}`,
    race: (belongingId, categoryId, raceId) =>
        `${ROUTES.belongingCategory(belongingId, categoryId)}/${encodeRoutePart(raceId)}`,
    racePeoples: (belongingId, categoryId, raceId) =>
        `${ROUTES.race(belongingId, categoryId, raceId)}/peoples`,
    peopleCategory: (belongingId, categoryId, raceId, peopleCategoryId) =>
        `${ROUTES.racePeoples(belongingId, categoryId, raceId)}/${encodeRoutePart(peopleCategoryId)}`,
    people: (belongingId, categoryId, raceId, peopleCategoryId, peopleId) =>
        `${ROUTES.peopleCategory(belongingId, categoryId, raceId, peopleCategoryId)}/${encodeRoutePart(peopleId)}`,

    gods: () => "#gods",
    godPantheon: pantheonId => `#gods/${encodeRoutePart(pantheonId)}`,
    godCategory: (pantheonId, categoryId) =>
        `#gods/${encodeRoutePart(pantheonId)}/category/${encodeRoutePart(categoryId)}`,
    god: (pantheonId, godId) => `#gods/${encodeRoutePart(pantheonId)}/god/${encodeRoutePart(godId)}`,

    magic: () => "#magic",
    magicFoundation: foundationId => `#magic/foundation/${encodeRoutePart(foundationId)}`,
    magicType: typeId => `#magic/type/${encodeRoutePart(typeId)}`,

    worlds: () => "#worlds",
    world: worldId => `#worlds/world/${encodeRoutePart(worldId)}`,
    dimension: dimensionId => `#worlds/dimension/${encodeRoutePart(dimensionId)}`
};

function getChurchOrdersTopicRoute() {
    // Маршрут темы, внутри которой показываются святые ордена (тема с type: "orders").
    for (const [branchId, branch] of Object.entries(church.branches)) {
        for (const [chamberId, chamber] of Object.entries(branch.chambers || {})) {
            const topicIndex = (chamber.topics || []).findIndex(topic => topic.type === "orders");
            if (topicIndex >= 0) return ROUTES.churchTopic(branchId, chamberId, topicIndex);
        }
    }

    return null;
}
