#!/usr/bin/env node
// Проверка инвариантов CarteliaWiki: связи между данными, файлы статей и подключения в index.html.
// Запуск из корня проекта:  node tools/check.js
// Зависимостей нет; данные выполняются в изолированном контексте, как в браузере.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.resolve(__dirname, "..");
const errors = [];
const warnings = [];
const fail = message => errors.push(message);
const warn = message => warnings.push(message);

const exists = relative => fs.existsSync(path.join(root, relative));
const keys = value => (value && typeof value === "object" ? Object.keys(value) : []);

const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const scriptSrcs = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(match => match[1]);
const sectionIds = [...html.matchAll(/<section id="([^"]+)"/g)].map(match => match[1]);
const navTokens = new Set();
for (const match of html.matchAll(/data-nav-section="([^"]+)"/g)) {
    match[1].split(",").forEach(token => navTokens.add(token.trim()));
}
const elementIds = new Set([...html.matchAll(/id="([^"]+)"/g)].map(match => match[1]));

// --- данные -----------------------------------------------------------------

const context = vm.createContext({ console });
const dataFiles = scriptSrcs.filter(src => src.startsWith("data/"));
for (const relative of dataFiles) {
    if (!exists(relative)) {
        fail(`index.html подключает отсутствующий файл: ${relative}`);
        continue;
    }
    try {
        vm.runInContext(fs.readFileSync(path.join(root, relative), "utf8"), context, { filename: relative });
    } catch (error) {
        fail(`не удалось выполнить ${relative}: ${error.message}`);
    }
}

let data;
try {
    data = vm.runInContext(`({
        races, raceBelongings, peoples, church, orders, magic, worlds, dimensions,
        gods, godPantheons, worldBubble, churchHierarchy
    })`, context);
} catch (error) {
    fail(`данные не загрузились полностью (нет глобальной переменной?): ${error.message}`);
}

if (data) {
    // Расы: принадлежность, категория, народы, магия.
    const placed = new Map();
    for (const [belongingId, belonging] of Object.entries(data.raceBelongings)) {
        if (!belonging.name) fail(`data/races.js: принадлежность "${belongingId}" без name`);
        for (const [categoryId, category] of Object.entries(belonging.categories || {})) {
            if (!category.name) fail(`data/races.js: ${belongingId}.${categoryId} без name`);
            for (const raceId of category.races || []) {
                if (!data.races[raceId]) fail(`data/races.js: ${belongingId}.${categoryId} содержит расу "${raceId}", которой нет`);
                if (placed.has(raceId)) warn(`раса "${raceId}" указана в двух категориях: ${placed.get(raceId)} и ${belongingId}.${categoryId}`);
                else placed.set(raceId, `${belongingId}.${categoryId}`);
            }
        }
    }

    for (const [raceId, race] of Object.entries(data.races)) {
        if (!race.name) fail(`data/races.js: races.${raceId} без name`);
        if (!data.raceBelongings[race.belonging]) fail(`data/races.js: races.${raceId}.belonging = "${race.belonging}" — такой принадлежности нет`);
        if (race.peoples && !data.peoples[race.peoples]) fail(`data/races.js: races.${raceId}.peoples = "${race.peoples}" — такой группы народов нет`);
        if (race.magic && !data.magic.types[race.magic]) fail(`data/races.js: races.${raceId}.magic = "${race.magic}" — такой школы магии нет`);
        if (!placed.has(raceId)) warn(`раса "${raceId}" не указана ни в одной категории принадлежности`);
    }

    for (const [groupId, group] of Object.entries(data.peoples)) {
        if (!group.name) fail(`data/peoples.js: группа "${groupId}" без name`);
        for (const [categoryId, category] of Object.entries(group.categories || {})) {
            for (const [peopleId, people] of Object.entries(category.entries || {})) {
                if (!people.name) fail(`data/peoples.js: ${groupId}.${categoryId}.${peopleId} без name`);
            }
        }
    }

    // Церковь: ветви, палаты, темы и файлы статей.
    for (const [branchId, branch] of Object.entries(data.church.branches)) {
        if (!branch.name) fail(`data/church.js: ветвь "${branchId}" без name`);
        for (const [chamberId, chamber] of Object.entries(branch.chambers || {})) {
            if (!chamber.name) fail(`data/church.js: ${branchId}.${chamberId} без name`);
            const topics = chamber.topics || [];
            const seen = new Set();
            topics.forEach((topic, index) => {
                if (!topic.name) fail(`data/church.js: ${branchId}.${chamberId}.topics[${index}] без name`);
                if (topic.name && seen.has(topic.name)) warn(`data/church.js: ${branchId}.${chamberId} содержит тему «${topic.name}» дважды`);
                if (topic.name) seen.add(topic.name);
                if (topic.contentFile && !exists(topic.contentFile)) {
                    fail(`data/church.js: ${branchId}.${chamberId}, тема «${topic.name}» — нет файла ${topic.contentFile}`);
                }
            });
        }
    }

    for (const [orderId, order] of Object.entries(data.orders)) {
        if (!order.name) fail(`data/orders.js: орден "${orderId}" без name`);
        if (!data.church.branches[order.branch]) fail(`data/orders.js: орден "${orderId}" ссылается на ветвь "${order.branch}", которой нет`);
    }

    const nodes = data.churchHierarchy.nodes || {};
    if (!nodes[data.churchHierarchy.rootId]) fail(`data/churchHierarchy.js: rootId "${data.churchHierarchy.rootId}" отсутствует в nodes`);
    for (const [nodeId, node] of Object.entries(nodes)) {
        for (const childId of node.children || []) {
            if (!nodes[childId]) fail(`data/churchHierarchy.js: ${nodeId}.children → "${childId}" не существует`);
        }
        if (node.branchId && !data.church.branches[node.branchId]) fail(`data/churchHierarchy.js: ${nodeId}.branchId = "${node.branchId}" — такой ветви нет`);
        if (node.chamberId) {
            const chambers = data.church.branches[node.branchId]?.chambers || {};
            if (!chambers[node.chamberId]) fail(`data/churchHierarchy.js: ${nodeId}.chamberId = "${node.chamberId}" — такой палаты нет в ветви "${node.branchId}"`);
        }
        if (node.orderId && !data.orders[node.orderId]) fail(`data/churchHierarchy.js: ${nodeId}.orderId = "${node.orderId}" — такого ордена нет`);
        if (!node.title && !node.orderId && !node.chamberId) warn(`data/churchHierarchy.js: у узла "${nodeId}" нет title и нечего вывести в заголовок`);
    }

    // Магия: цепочка основ и файлы статей.
    const foundationIds = new Set();
    for (const foundation of data.magic.foundations || []) {
        if (!foundation.id) fail("data/magic.js: основа без id");
        else if (foundationIds.has(foundation.id)) fail(`data/magic.js: дубль id основы "${foundation.id}"`);
        else foundationIds.add(foundation.id);
    }
    for (const foundation of data.magic.foundations || []) {
        if (foundation.parent && !foundationIds.has(foundation.parent)) {
            fail(`data/magic.js: основа "${foundation.id}" ссылается на parent "${foundation.parent}", которого нет`);
        }
        if (foundation.contentFile && !exists(foundation.contentFile)) fail(`data/magic.js: основа "${foundation.id}" — нет файла ${foundation.contentFile}`);
    }
    for (const [typeId, type] of Object.entries(data.magic.types || {})) {
        if (!type.name) fail(`data/magic.js: школа "${typeId}" без name`);
        if (type.contentFile && !exists(type.contentFile)) fail(`data/magic.js: школа "${typeId}" — нет файла ${type.contentFile}`);
    }

    // Миры и измерения.
    for (const [worldId, world] of Object.entries(data.worlds)) {
        if (!world.name) fail(`data/worlds.js: мир "${worldId}" без name`);
        if (world.map && !exists(world.map)) fail(`data/worlds.js: мир "${worldId}" — нет карты ${world.map}`);
    }
    for (const [dimensionId, dimension] of Object.entries(data.dimensions)) {
        if (!dimension.name) fail(`data/dimensions.js: измерение "${dimensionId}" без name`);
    }

    // Боги: пантеон и категория.
    for (const [godId, god] of Object.entries(data.gods)) {
        if (!god.name) fail(`data/gods.js: бог "${godId}" без name`);
        const pantheonId = god.pantheon || "indigenous";
        const pantheon = data.godPantheons[pantheonId];
        if (!pantheon) {
            fail(`data/gods.js: бог "${godId}" — пантеон "${pantheonId}" не найден`);
        } else if (god.category && !(pantheon.categories || {})[god.category]) {
            fail(`data/gods.js: бог "${godId}" — категория "${god.category}" не найдена в пантеоне "${pantheonId}"`);
        }
    }
}

// --- подключения в index.html -------------------------------------------------

for (const relative of scriptSrcs) {
    if (!exists(relative)) fail(`index.html: скрипт ${relative} не существует`);
}
for (const token of navTokens) {
    if (!sectionIds.includes(token)) fail(`навигация ссылается на секцию "${token}", которой нет в index.html`);
}
for (const sectionId of sectionIds) {
    if (sectionId !== "home" && !navTokens.has(sectionId)) warn(`секция #${sectionId} не упомянута в навигации`);
}

const searchSource = fs.readFileSync(path.join(root, "scripts/search.js"), "utf8");
const dynamicBlock = searchSource.match(/const dynamicContent = \[([\s\S]*?)\]/);
if (dynamicBlock) {
    for (const match of dynamicBlock[1].matchAll(/"#([\w-]+)"/g)) {
        if (!elementIds.has(match[1])) warn(`scripts/search.js: динамический контейнер #${match[1]} не найден в index.html`);
    }
}

// --- отчёт --------------------------------------------------------------------

if (warnings.length) {
    console.log(`Предупреждения (${warnings.length}):`);
    warnings.forEach(message => console.log(`  · ${message}`));
}
if (errors.length) {
    console.log(`Ошибки (${errors.length}):`);
    errors.forEach(message => console.log(`  ✗ ${message}`));
    process.exit(1);
}
console.log(`Проверки пройдены: ошибок нет${warnings.length ? `, предупреждений ${warnings.length}` : ""}.`);
