// Живые акценты: подсветка карточек под курсором и лёгкий параллакс главной.
// Слушатели делегированы, поэтому работают и для страниц, отрисованных позже.
(function () {
    "use strict";

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const content = document.querySelector(".content");
    if (!content) return;

    let cardFrame = 0;
    let cardEvent = null;

    function updateCard() {
        cardFrame = 0;
        if (!cardEvent) return;

        const card = cardEvent.target.closest?.(".wiki-card, .home-portal, .races-tile");
        if (!card) return;

        const rect = card.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        card.style.setProperty("--mx", `${Math.round(cardEvent.clientX - rect.left)}px`);
        card.style.setProperty("--my", `${Math.round(cardEvent.clientY - rect.top)}px`);
    }

    content.addEventListener("pointermove", function (event) {
        if (event.pointerType === "touch") return;
        if (!event.target.closest?.(".wiki-card, .home-portal, .races-tile")) return;

        cardEvent = event;
        if (!cardFrame) cardFrame = window.requestAnimationFrame(updateCard);
    }, { passive: true });

    const home = document.getElementById("home");
    if (!home) return;

    let homeFrame = 0;
    let homeEvent = null;

    function updateHome() {
        homeFrame = 0;
        if (!homeEvent) return;

        const rect = home.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        const px = (homeEvent.clientX - rect.left) / rect.width - 0.5;
        const py = (homeEvent.clientY - rect.top) / rect.height - 0.5;

        home.style.setProperty("--home-px", `${(px * -22).toFixed(1)}px`);
        home.style.setProperty("--home-py", `${(py * -16).toFixed(1)}px`);
    }

    home.addEventListener("pointermove", function (event) {
        if (event.pointerType === "touch") return;

        homeEvent = event;
        if (!homeFrame) homeFrame = window.requestAnimationFrame(updateHome);
    }, { passive: true });

    home.addEventListener("pointerleave", function () {
        home.style.setProperty("--home-px", "0px");
        home.style.setProperty("--home-py", "0px");
    });
})();
