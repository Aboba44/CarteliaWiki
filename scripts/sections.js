// Реестр секций: подписи для навигации, хлебных крошек и поиска,
// плюс хуки, которые выполняются при показе раздела.
// Новая секция добавляется здесь одной записью, а не правками в трёх файлах.

const WIKI_SECTIONS = {
    home: { label: "Главная" },
    church: { label: "Церковь" },
    belonging: {
        label: "Расы",
        breadcrumbs: () => [
            { label: "Расы", route: ROUTES.section("races") },
            { label: "Принадлежность" }
        ]
    },
    gods: { label: "Боги", onShow: () => renderGods() },
    worlds: { label: "Миры" },
    magic: { label: "Магия" },
    orders: { label: "Святые ордена" },
    theocracy: { label: "Теократия" },
    hegemony: { label: "Гегемония" },
    confederation: { label: "Конфедерация" },
    map: { label: "Карта" },
    author: { label: "От автора" },
    reading: { label: "Чтиво" }
};
