// Анимация главной страницы и вывод журнала изменений из data/changelog.js.
/* =========================
   ГЛАВНАЯ — ЛЕТАЮЩИЕ ЗВЁЗДЫ
   ========================= */

(function () {
    "use strict";

    const home = document.getElementById("home");
    const canvas = document.getElementById("home-sky");

    if (!home || !canvas || !canvas.getContext) return;

    const context = canvas.getContext("2d");
    if (!context) return;

    const reducedMotion = window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const initialWorlds = [
        { radius: 15, color: [242, 234, 214] },
        { radius: 15, color: [242, 234, 214] },
        { radius: 15, color: [242, 234, 214] },
        { radius: 10, color: [143, 195, 238] },
        { radius: 10, color: [216, 225, 236] },
        { radius: 10, color: [233, 202, 136] }
    ];
    const decorativeStars = [
        { radius: 9, color: [190, 130, 255] },
        { radius: 12, color: [255, 115, 125] },
        { radius: 8, color: [255, 170, 110] },
        { radius: 11, color: [120, 230, 185] },
        { radius: 10, color: [255, 145, 205] },
        { radius: 8, color: [125, 220, 255] },
        { radius: 13, color: [198, 155, 255] },
        { radius: 9, color: [255, 125, 95] },
        { radius: 11, color: [245, 225, 120] },
        { radius: 8, color: [145, 245, 210] },
        { radius: 12, color: [255, 155, 155] },
        { radius: 9, color: [160, 180, 255] },
        { radius: 10, color: [255, 195, 120] },
        { radius: 8, color: [220, 145, 255] },
        { radius: 12, color: [140, 235, 255] },
        { radius: 9, color: [255, 130, 175] }
    ];

    const visibleDecorativeStars = window.matchMedia("(max-width: 700px)").matches
        ? decorativeStars.slice(0, 5)
        : decorativeStars;
    const worlds = initialWorlds.concat(visibleDecorativeStars).map(function (config) {
        return createStar(config, 12 + Math.random() * 14);
    });
    const backgroundStars = [];

    for (let i = 0; i < 180; i++) {
        backgroundStars.push(createStar({
            radius: 0.8 + Math.random() * 1.5,
            background: true
        }, 5 + Math.random() * 11));
    }

    let width = 0;
    let height = 0;
    let lastFrameTime = 0;
    let frameId = null;
    let isInView = false;
    let isPageVisible = !document.hidden;
    let backgroundColor = [140, 140, 140];
    const particles = [];
    const pointer = {
        x: 0,
        y: 0,
        active: false
    };
    const pointerGlowRadius = 170;

    // Этофир в кадр не входит целиком: за краем экрана лежит его туша,
    // а внутрь вползает только кромка — огромная, рваная, с редкими щупальцами.
    // Жатва идёт волнами: подкрался, дотянулся до мира, забрал, ушёл.
    const reaper = {
        phase: "dormant",       // dormant → approaching → reaching → withdrawing
        phaseStartedAt: 0,
        nextAt: 4,              // секунда, когда начинать следующую жатву
        entryY: 0,              // на какой высоте кромка входит справа
        focus: { x: 0, y: 0 },  // точка, к которой тянется кромка
        target: null,           // мир, который сейчас забирают
        reach: 0,               // 0 — кромка за кадром, 1 — кромка у края
        tendril: 0,             // 0..1 — насколько выдвинулись щупальца
        devour: 0,              // 0..1 — насколько мир уже втянут
        seed: Math.random() * 100
    };

    // Зазор между кромкой и миром: через него и тянутся щупальца,
    // поэтому мир сначала видно, а потом он уходит в темноту.
    const reaperGap = 150;

    function createStar(config, speed) {
        const angle = Math.random() * Math.PI * 2;

        return {
            config: config,
            radius: config.radius,
            state: "active",
            x: 0,
            y: 0,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            phase: Math.random() * Math.PI * 2,
            twinkleSpeed: 0.5 + Math.random() * 1.2
        };
    }

    function readBackgroundColor() {
        const value = getComputedStyle(document.body)
            .getPropertyValue("--text-placeholder")
            .trim()
            .replace("#", "");

        if (/^[0-9a-f]{6}$/i.test(value)) {
            backgroundColor = [
                parseInt(value.slice(0, 2), 16),
                parseInt(value.slice(2, 4), 16),
                parseInt(value.slice(4, 6), 16)
            ];
        }

    }

    function randomPosition(size, extent) {
        const margin = Math.min(size, extent / 2);
        return margin + Math.random() * Math.max(0, extent - margin * 2);
    }

    function resize() {
        const rect = home.getBoundingClientRect();
        const previousWidth = width;
        const previousHeight = height;

        width = rect.width;
        height = rect.height;

        const ratio = Math.min(window.devicePixelRatio || 1, 2);
        canvas.width = Math.max(1, Math.round(width * ratio));
        canvas.height = Math.max(1, Math.round(height * ratio));
        context.setTransform(ratio, 0, 0, ratio, 0, 0);

        worlds.concat(backgroundStars).forEach(function (star) {
            if (previousWidth > 0 && previousHeight > 0) {
                star.x *= width / previousWidth;
                star.y *= height / previousHeight;
            } else {
                star.x = randomPosition(star.radius, width);
                star.y = randomPosition(star.radius, height);
            }

            star.x = Math.max(star.radius, Math.min(width - star.radius, star.x));
            star.y = Math.max(star.radius, Math.min(height - star.radius, star.y));
        });

        if (previousWidth > 0 && previousHeight > 0) {
            reaper.focus.x *= width / previousWidth;
            reaper.focus.y *= height / previousHeight;
        } else {
            reaper.focus.x = width * 0.5;
            reaper.focus.y = height * 0.45;
        }

        if (reducedMotion && isInView) draw(performance.now());
    }

    function isWorldActive(world) {
        return world.state !== "absorbing" &&
            world.state !== "respawning" &&
            world.state !== "arriving";
    }

    function moveStar(star, dt) {
        const maxX = Math.max(star.radius, width - star.radius);
        const maxY = Math.max(star.radius, height - star.radius);

        star.x += star.vx * dt;
        star.y += star.vy * dt;

        if (star.x < star.radius) {
            star.x = star.radius;
            star.vx = Math.abs(star.vx);
        } else if (star.x > maxX) {
            star.x = maxX;
            star.vx = -Math.abs(star.vx);
        }

        if (star.y < star.radius) {
            star.y = star.radius;
            star.vy = Math.abs(star.vy);
        } else if (star.y > maxY) {
            star.y = maxY;
            star.vy = -Math.abs(star.vy);
        }
    }

    function resolveCollisions() {
        for (let i = 0; i < worlds.length; i++) {
            const left = worlds[i];
            if (!isWorldActive(left)) continue;

            for (let j = i + 1; j < worlds.length; j++) {
                const right = worlds[j];
                if (!isWorldActive(right)) continue;

                const dx = right.x - left.x;
                const dy = right.y - left.y;
                const distance = Math.hypot(dx, dy);
                const minDistance = left.radius + right.radius;

                if (distance >= minDistance) continue;

                const nx = distance ? dx / distance : 1;
                const ny = distance ? dy / distance : 0;
                const leftMass = left.radius * left.radius;
                const rightMass = right.radius * right.radius;
                const leftInverseMass = 1 / leftMass;
                const rightInverseMass = 1 / rightMass;
                const inverseMassSum = leftInverseMass + rightInverseMass;
                const overlap = minDistance - distance;

                left.x -= nx * overlap * leftInverseMass / inverseMassSum;
                left.y -= ny * overlap * leftInverseMass / inverseMassSum;
                right.x += nx * overlap * rightInverseMass / inverseMassSum;
                right.y += ny * overlap * rightInverseMass / inverseMassSum;

                const relativeSpeed = (right.vx - left.vx) * nx +
                    (right.vy - left.vy) * ny;

                if (relativeSpeed >= 0) continue;

                const impulse = -2 * relativeSpeed / inverseMassSum;
                left.vx -= impulse * leftInverseMass * nx;
                left.vy -= impulse * leftInverseMass * ny;
                right.vx += impulse * rightInverseMass * nx;
                right.vy += impulse * rightInverseMass * ny;
            }
        }
    }

    function scatterNearbyWorlds(target) {
        worlds.forEach(function (world) {
            if (world === target || !isWorldActive(world)) return;

            const dx = world.x - target.x;
            const dy = world.y - target.y;
            const distance = Math.hypot(dx, dy);
            const radius = 145;

            if (distance >= radius) return;

            const angle = distance ? Math.atan2(dy, dx) : Math.random() * Math.PI * 2;
            const strength = (1 - distance / radius) * (130 + Math.random() * 100);
            world.vx += Math.cos(angle) * strength;
            world.vy += Math.sin(angle) * strength;
        });
    }

    function findRespawnPosition(world) {
        const margin = world.radius + 4;
        let best = { x: randomPosition(margin, width), y: randomPosition(margin, height) };
        let bestDistance = -1;

        for (let attempt = 0; attempt < 60; attempt++) {
            const candidate = {
                x: randomPosition(margin, width),
                y: randomPosition(margin, height)
            };
            let nearestDistance = Math.hypot(
                candidate.x - reaper.focus.x,
                candidate.y - reaper.focus.y
            ) - world.radius - reaperGap;

            worlds.forEach(function (other) {
                if (other === world || !isWorldActive(other)) return;
                nearestDistance = Math.min(
                    nearestDistance,
                    Math.hypot(candidate.x - other.x, candidate.y - other.y) -
                        world.radius - other.radius
                );
            });

            if (nearestDistance > bestDistance) {
                best = candidate;
                bestDistance = nearestDistance;
            }

            if (bestDistance > world.radius + 20) break;
        }

        return best;
    }

    // Плавное ускорение и торможение: кромка не прыгает, а вползает и уползает.
    function reaperEase(value) {
        return value * value * (3 - 2 * value);
    }

    // Где сейчас кромка. Всё считается от текущих размеров кадра,
    // поэтому окно можно тянуть как угодно — сцена не разъезжается.
    // Масса входит справа узкой полосой: слева текст и плотная вуаль.
    function reaperLayout() {
        const focus = reaper.target && isWorldActive(reaper.target)
            ? { x: reaper.target.x, y: reaper.target.y }
            : reaper.focus;
        const radius = Math.max(width, height) * 0.58;
        const intrusion = Math.min(width * 0.18, 170);
        const rimX = width + 40 - (intrusion + 40) * reaper.reach;
        const rimY = reaper.entryY;

        return {
            radius: radius,
            focus: focus,
            outX: 1,
            outY: 0,
            rimX: rimX,
            rimY: rimY,
            centerX: rimX + radius,
            centerY: rimY
        };
    }

    function startReaping(now) {
        const available = worlds.filter(isWorldActive);
        if (!available.length) {
            reaper.nextAt = now + 3;
            return;
        }

        // Цель — мир не дальше вытянутой руки: щупальца на пол-экрана
        // выглядят как спагетти, а не как жатва. И обязательно левее кромки:
        // то, что уже за кромкой, зритель не увидит.
        const intrusion = Math.min(width * 0.18, 170);
        const rimX = width - intrusion;
        const anchorX = width - 60;
        const anchorY = height * 0.5;
        const reachLimit = Math.min(width, height) * 0.62;
        const safeX = rimX - 140;
        const reachable = available.filter(function (world) {
            if (world.x > safeX) return false;
            if (world.y < height * 0.14 || world.y > height * 0.86) return false;
            const distance = Math.hypot(world.x - anchorX, world.y - anchorY);
            // Ближние миры не годятся: щупальцу нужно расстояние, чтобы
            // зритель увидел, как оно тянется и тащит добычу.
            return distance < reachLimit && distance > 120;
        });

        // Нет подходящей добычи — ждём: миры дрейфуют и сами подплывут.
        if (!reachable.length) {
            reaper.nextAt = now + 2.5;
            return;
        }

        const target = reachable[Math.floor(Math.random() * reachable.length)];

        reaper.target = target;
        reaper.focus = { x: target.x, y: target.y };
        const entryY = target.y + (Math.random() - 0.5) * height * 0.18;
        reaper.entryY = Math.max(height * 0.16, Math.min(height * 0.84, entryY));
        reaper.phase = "approaching";
        reaper.phaseStartedAt = now;
        reaper.reach = 0;
        reaper.tendril = 0;
        reaper.devour = 0;
        reaper.seed = Math.random() * 100;
    }

    function beginDevouring(world, now) {
        const layout = reaperLayout();

        world.state = "absorbing";
        world.stateStartedAt = now;
        world.pullX = layout.rimX + 12;
        world.pullY = layout.rimY + (world.y - layout.rimY) * 0.25;

        createDevourBurst(world.x, world.y, world.config.color, layout);
        scatterNearbyWorlds(world);
    }

    function finishDevouring(world, now) {
        world.state = "respawning";
        world.stateStartedAt = now;
        world.displayX = undefined;
        world.displayY = undefined;

        reaper.target = null;
        reaper.phase = "withdrawing";
        reaper.phaseStartedAt = now;
        reaper.tendril = 0;
        reaper.devour = 0;
    }

    // Искры летят не во все стороны, а втягиваются в пасть.
    function createDevourBurst(x, y, color, layout) {
        if (reducedMotion) return;

        const baseAngle = Math.atan2(layout.rimY - y, layout.rimX - x);

        for (let i = 0; i < 24; i++) {
            const angle = baseAngle + (Math.random() - 0.5) * 0.9;
            const velocity = 260 + Math.random() * 380;

            particles.push({
                x: x,
                y: y,
                vx: Math.cos(angle) * velocity,
                vy: Math.sin(angle) * velocity,
                radius: 1.2 + Math.random() * 2.6,
                life: 0.45 + Math.random() * 0.55,
                maxLife: 1,
                color: color
            });
        }
    }

    function updateParticles(dt) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const particle = particles[i];
            particle.life -= dt;

            if (particle.life <= 0) {
                particles.splice(i, 1);
                continue;
            }

            particle.x += particle.vx * dt;
            particle.y += particle.vy * dt;
            particle.vx *= Math.exp(-1.8 * dt);
            particle.vy *= Math.exp(-1.8 * dt);
        }
    }

    // Сколько секунд идёт каждая фаза.
    const reaperTiming = {
        approaching: 6.5,
        reaching: 1.5,
        withdrawing: 5
    };

    function updateReaper(dt, now) {
        worlds.forEach(function (world) {
            const elapsed = now - world.stateStartedAt;

            if (world.state === "absorbing") {
                const progress = Math.min(1, reaper.devour);
                world.displayX = world.x + (world.pullX - world.x) * progress;
                world.displayY = world.y + (world.pullY - world.y) * progress;
            } else if (world.state === "respawning" && elapsed >= 0.9) {
                const position = findRespawnPosition(world);
                world.x = position.x;
                world.y = position.y;
                world.vx = (Math.random() - 0.5) * 36;
                world.vy = (Math.random() - 0.5) * 36;
                world.state = "arriving";
                world.stateStartedAt = now;
                world.displayX = undefined;
                world.displayY = undefined;
            } else if (world.state === "arriving" && elapsed >= 0.65) {
                world.state = "active";
            }
        });

        if (reaper.phase === "dormant") {
            if (now >= reaper.nextAt) startReaping(now);
            updateParticles(dt);
            return;
        }

        const elapsed = now - reaper.phaseStartedAt;
        const duration = reaperTiming[reaper.phase] || 1;
        const progress = Math.min(1, elapsed / duration);

        if (reaper.phase === "approaching") {
            reaper.reach = reaperEase(progress);
            reaper.tendril = Math.max(0, (progress - 0.62) / 0.38) * 0.55;

            if (progress >= 1) {
                reaper.phase = "reaching";
                reaper.phaseStartedAt = now;
            }
        } else if (reaper.phase === "reaching") {
            reaper.reach = 1;
            reaper.tendril = 0.55 + 0.45 * Math.min(1, progress / 0.3);

            if (reaper.devour > 0) {
                reaper.devour = progress;

                if (progress >= 1) finishDevouring(reaper.target, now);
            } else if (reaper.target && isWorldActive(reaper.target)) {
                beginDevouring(reaper.target, now);
                reaper.devour = 0.001;
            } else {
                // мир успел уйти из-под кромки — уходим ни с чем
                reaper.target = null;
                reaper.phase = "withdrawing";
                reaper.phaseStartedAt = now;
            }
        } else if (reaper.phase === "withdrawing") {
            reaper.reach = 1 - reaperEase(progress);
            reaper.tendril = Math.max(0, 1 - progress * 2.5);

            if (progress >= 1) {
                reaper.phase = "dormant";
                reaper.phaseStartedAt = now;
                reaper.reach = 0;
                reaper.tendril = 0;
                reaper.devour = 0;
                reaper.target = null;
                reaper.nextAt = now + 14 + Math.random() * 12;
            }
        }

        updateParticles(dt);
    }

    function rgba(rgb, alpha) {
        return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
    }

    function pointerBoost(star) {
        if (!pointer.active) return 0;

        const distance = Math.hypot(
            (Number.isFinite(star.displayX) ? star.displayX : star.x) - pointer.x,
            (Number.isFinite(star.displayY) ? star.displayY : star.y) - pointer.y
        );
        return Math.max(0, 1 - distance / pointerGlowRadius);
    }

    function drawStar(star, time) {
        const twinkle = reducedMotion
            ? 0.8
            : 0.65 + 0.35 * Math.sin(time * star.twinkleSpeed + star.phase);
        const boost = pointerBoost(star);
        const config = star.config;

        if (config.background) {
            context.globalAlpha = Math.min(1, 0.16 + 0.34 * twinkle + boost * 0.5);
            context.fillStyle = rgba(backgroundColor, 1);
            context.beginPath();
            context.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
            context.fill();
            return;
        }

        const color = config.color;
        const arrivalProgress = star.state === "arriving"
            ? Math.min(1, (time - star.stateStartedAt) / 0.65)
            : 1;
        const drawX = Number.isFinite(star.displayX) ? star.displayX : star.x;
        const drawY = Number.isFinite(star.displayY) ? star.displayY : star.y;
        const worldAlpha = star.state === "arriving" ? arrivalProgress : 1;
        const baseRadius = star.radius * (0.85 + twinkle * 0.15);

        if (star.state === "absorbing") {
            drawAbsorbedStar(star, drawX, drawY, baseRadius, color);
            return;
        }

        const radius = baseRadius * (star.state === "arriving"
            ? 0.4 + arrivalProgress * 0.6
            : 1);
        const glow = context.createRadialGradient(
            drawX, drawY, radius * 0.35,
            drawX, drawY, radius * 3.5
        );

        glow.addColorStop(
            0,
            rgba(color, Math.min(1, 0.3 + twinkle * 0.25 + boost * 0.4))
        );
        glow.addColorStop(1, rgba(color, 0));
        context.globalAlpha = worldAlpha;
        context.fillStyle = glow;
        context.beginPath();
        context.arc(drawX, drawY, radius * 3.5, 0, Math.PI * 2);
        context.fill();

        context.fillStyle = rgba(color, Math.min(1, 0.65 + twinkle * 0.35 + boost * 0.3));
        context.beginPath();
        context.arc(drawX, drawY, radius, 0, Math.PI * 2);
        context.fill();

        context.globalAlpha = 1;
    }

    function drawParticles() {
        particles.forEach(function (particle) {
            context.globalAlpha = Math.max(0, particle.life / particle.maxLife);
            context.fillStyle = rgba(particle.color, 1);
            context.beginPath();
            context.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
            context.fill();
        });
        context.globalAlpha = 1;
    }

    // Три щупальца: тонкие, слегка враскачку, с засвеченной гранью.
    // На чёрном фоне тёмное тело щупальца не видно — читается только грань.
    function drawReaperTendrils(layout, reach, time) {
        if (reach <= 0) return;

        const focus = layout.focus;
        const writhe = reducedMotion ? 0 : Math.sin(time * 1.3 + reaper.seed) * 10;

        context.lineCap = "round";

        for (let i = -1; i <= 1; i++) {
            const startX = layout.rimX + 6;
            const startY = layout.rimY + i * 48;
            const endX = focus.x + i * 22;
            const endY = focus.y + i * 22;
            const dx = endX - startX;
            const dy = endY - startY;
            const distance = Math.hypot(dx, dy) || 1;
            const normalX = -dy / distance;
            const normalY = dx / distance;
            const bow = distance * 0.14 * (i === 0 ? -1 : 1) + writhe;
            const tipX = startX + dx * reach;
            const tipY = startY + dy * reach;
            const ctrlX = startX + dx * 0.5 + normalX * bow;
            const ctrlY = startY + dy * 0.5 + normalY * bow;

            // Тьму на тьме не видно: щупальце читается по свечению,
            // как и кромка массы, — тёмное тело выдаёт только ореол.
            context.strokeStyle = "rgba(120, 94, 166, 0.10)";
            context.lineWidth = 10;
            context.beginPath();
            context.moveTo(startX, startY);
            context.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
            context.stroke();

            context.strokeStyle = "rgba(180, 154, 226, 0.42)";
            context.lineWidth = 2.2;
            context.beginPath();
            context.moveTo(startX, startY);
            context.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
            context.stroke();

            context.fillStyle = "rgba(196, 170, 236, 0.5)";
            context.beginPath();
            context.arc(tipX, tipY, 1.8, 0, Math.PI * 2);
            context.fill();
        }

        context.lineCap = "butt";
    }

    // Градиенты на весь экран и обводки в 40 px по огромному контуру каждый
    // кадр — это и был лаг. Поэтому масса рисуется один раз в отдельную канву,
    // а в кадр только переносится картинкой. Собирается она в простое страницы:
    // сборка занимает около сотни миллисекунд, и делать её посреди жатвы нельзя.
    const massSprite = document.createElement("canvas");
    const massSpriteContext = massSprite.getContext("2d");
    const massSpriteSize = 900;
    const massSpriteRadius = 400;   // тело; по краям ещё свечение
    const massSeed = Math.random() * 100;
    let massSpriteReady = false;

    function buildMassSprite(seed) {
        const size = massSpriteSize;
        const radius = massSpriteRadius;
        const center = size / 2;

        massSprite.width = size;
        massSprite.height = size;
        massSpriteContext.clearRect(0, 0, size, size);

        // Свечение вокруг кромки: тёмное тело на тёмном фоне видно только по ней.
        const halo = massSpriteContext.createRadialGradient(
            center, center, radius * 0.97,
            center, center, radius * 1.09
        );
        halo.addColorStop(0, "rgba(124, 98, 164, 0.14)");
        halo.addColorStop(0.45, "rgba(110, 88, 148, 0.055)");
        halo.addColorStop(1, "rgba(110, 88, 148, 0)");
        massSpriteContext.fillStyle = halo;
        massSpriteContext.beginPath();
        massSpriteContext.arc(center, center, radius * 1.09, 0, Math.PI * 2);
        massSpriteContext.fill();

        massSpriteContext.beginPath();
        const steps = 88;
        for (let i = 0; i <= steps; i++) {
            const angle = i / steps * Math.PI * 2;
            const wobble =
                0.055 * Math.sin(angle * 3 + seed) +
                0.032 * Math.sin(angle * 7 - seed * 1.7) +
                0.018 * Math.sin(angle * 13 + seed * 0.6);
            const rim = radius * (1 + wobble);
            const x = center + Math.cos(angle) * rim;
            const y = center + Math.sin(angle) * rim;

            if (i === 0) massSpriteContext.moveTo(x, y);
            else massSpriteContext.lineTo(x, y);
        }
        massSpriteContext.closePath();

        // Тело: почти чёрное в глубине, к кромке уходит в тёмно-фиолетовый.
        const body = massSpriteContext.createRadialGradient(
            center, center, radius * 0.2,
            center, center, radius
        );
        body.addColorStop(0, "rgba(3, 3, 6, 0.99)");
        body.addColorStop(0.75, "rgba(6, 5, 11, 0.985)");
        body.addColorStop(0.95, "rgba(16, 12, 26, 0.97)");
        body.addColorStop(1, "rgba(30, 22, 48, 0.95)");
        massSpriteContext.fillStyle = body;
        massSpriteContext.fill();

        // Кромка: мягкий ореол плюс тонкая линия — иначе силуэт не читается.
        massSpriteContext.strokeStyle = "rgba(132, 108, 176, 0.07)";
        massSpriteContext.lineWidth = 30;
        massSpriteContext.stroke();
        massSpriteContext.strokeStyle = "rgba(146, 120, 190, 0.16)";
        massSpriteContext.lineWidth = 9;
        massSpriteContext.stroke();
        massSpriteContext.strokeStyle = "rgba(170, 156, 206, 0.4)";
        massSpriteContext.lineWidth = 1.4;
        massSpriteContext.stroke();
    }

    function drawMass(centerX, centerY, radius, pulse) {
        if (!massSpriteReady) {
            buildMassSprite(massSeed);
            massSpriteReady = true;
        }

        const scale = radius * (1 + pulse) / massSpriteRadius;
        const size = massSpriteSize * scale;

        context.drawImage(
            massSprite,
            centerX - size / 2,
            centerY - size / 2,
            size,
            size
        );
    }

    // Сборка спрайта — разовая работа на сотню миллисекунд, поэтому делаем её
    // в простое страницы, а не в начале жатвы: иначе раз в полминуты рывок.
    function warmUpMassSprite() {
        if (massSpriteReady) return;

        const build = function () {
            if (massSpriteReady) return;
            buildMassSprite(massSeed);
            massSpriteReady = true;
        };

        if (typeof window.requestIdleCallback === "function") {
            window.requestIdleCallback(build, { timeout: 3000 });
        } else {
            setTimeout(build, 800);
        }
    }

    // Кромка Этофира: не ровный круг, а рваная масса с фиолетовым ободком.
    // За кадром она огромная, поэтому видно только дугу — тень на полнеба.
    function drawReaper(time) {
        if (reaper.phase === "dormant") return;

        const layout = reaperLayout();
        const pulse = reducedMotion ? 0 : Math.sin(time * 0.6 + reaper.seed) * 0.012;

        // Щупальца рисуются до массы: их корни уходят в темноту,
        // и снаружи видна только та часть, что высунулась в пустоту.
        drawReaperTendrils(layout, reaper.tendril, time);
        drawMass(layout.centerX, layout.centerY, layout.radius, pulse);
    }

    // Мир, который уже взяли: его тянет к пасти, растягивает и гасит.
    function drawAbsorbedStar(star, x, y, radius, color) {
        const devour = Math.min(1, reaper.devour);
        const pullX = Number.isFinite(star.pullX) ? star.pullX : x + 1;
        const pullY = Number.isFinite(star.pullY) ? star.pullY : y;
        const angle = Math.atan2(pullY - y, pullX - x);
        const stretch = 1 + devour * 2.4;
        const squeeze = Math.max(0.05, 1 - devour * 0.6);

        context.save();
        context.translate(x, y);
        context.rotate(angle);
        context.globalAlpha = Math.max(0, 1 - devour * 0.9);

        const glow = context.createRadialGradient(0, 0, radius * 0.3, 0, 0, radius * 4.5);
        glow.addColorStop(0, rgba(color, 0.42));
        glow.addColorStop(1, rgba(color, 0));
        context.fillStyle = glow;
        context.beginPath();
        context.ellipse(
            0, 0,
            radius * stretch * 4.5,
            radius * squeeze * 4.5,
            0, 0, Math.PI * 2
        );
        context.fill();

        // След: мир не сжимается на месте, его протаскивает к пасти.
        for (let i = 9; i >= 1; i--) {
            context.globalAlpha = Math.max(0, 1 - devour * 0.9) * (1 - i / 10) * 0.4;
            context.fillStyle = rgba(color, 0.6);
            context.beginPath();
            context.ellipse(
                -i * 6, 0,
                radius * stretch * (1 - i * 0.05),
                radius * squeeze * 0.8,
                0, 0, Math.PI * 2
            );
            context.fill();
        }
        context.globalAlpha = Math.max(0, 1 - devour * 0.9);

        context.fillStyle = rgba(color, 0.95);
        context.beginPath();
        context.ellipse(
            0, 0,
            radius * stretch,
            radius * squeeze,
            0, 0, Math.PI * 2
        );
        context.fill();

        context.restore();
        context.globalAlpha = 1;
    }

    function draw(time) {
        if (width < 1 || height < 1) return;

        context.clearRect(0, 0, width, height);
        backgroundStars.forEach(function (star) {
            drawStar(star, time / 1000);
        });
        worlds.forEach(function (world) {
            if (world.state !== "respawning") drawStar(world, time / 1000);
        });
        drawParticles();
        drawReaper(time / 1000);
        context.globalAlpha = 1;
    }

    function animate(now) {
        frameId = null;
        if (!isInView || !isPageVisible) return;

        const dt = lastFrameTime
            ? Math.min(0.05, (now - lastFrameTime) / 1000)
            : 0;
        lastFrameTime = now;

        if (!reducedMotion) {
            worlds.forEach(function (star) {
                if (star.state !== "absorbing" && star.state !== "respawning" && star.state !== "arriving") {
                    moveStar(star, dt);
                }
            });
            backgroundStars.forEach(function (star) {
                moveStar(star, dt);
            });
            resolveCollisions();
            updateReaper(dt, now / 1000);
        }

        draw(now);

        if (!reducedMotion) {
            frameId = requestAnimationFrame(animate);
        }
    }

    function startAnimation() {
        if (!isInView || !isPageVisible || frameId !== null) return;
        frameId = requestAnimationFrame(animate);
    }

    function stopAnimation() {
        if (frameId !== null) cancelAnimationFrame(frameId);
        frameId = null;
        lastFrameTime = 0;
    }

    function updateVisibility() {
        if (isInView && isPageVisible) {
            if (reducedMotion) draw(performance.now());
            else startAnimation();
        } else {
            stopAnimation();
        }
    }

    readBackgroundColor();

    if (typeof ResizeObserver === "function") {
        new ResizeObserver(resize).observe(home);
    } else {
        window.addEventListener("resize", resize);
    }
    resize();
    warmUpMassSprite();

    // При отключённой анимации оставляем один застывший кадр:
    // кромка уже наползла, щупальца тянутся, но ничего не движется.
    if (reducedMotion) {
        reaper.phase = "approaching";
        reaper.reach = 0.62;
        reaper.tendril = 0.42;
        reaper.entryY = height * 0.45;
        reaper.focus = { x: width * 0.72, y: height * 0.42 };
    }

    if (typeof IntersectionObserver === "function") {
        new IntersectionObserver(function (entries) {
            isInView = entries.some(function (entry) { return entry.isIntersecting; });
            updateVisibility();
        }).observe(home);
    } else {
        isInView = true;
        updateVisibility();
    }

    document.addEventListener("visibilitychange", function () {
        isPageVisible = !document.hidden;
        updateVisibility();
    });

    home.addEventListener("pointermove", function (event) {
        const rect = home.getBoundingClientRect();
        pointer.x = event.clientX - rect.left;
        pointer.y = event.clientY - rect.top;
        pointer.active = true;

        if (reducedMotion && isInView) draw(performance.now());
    });

    home.addEventListener("pointerleave", function () {
        pointer.active = false;

        if (reducedMotion && isInView) draw(performance.now());
    });

})();

(function () {
    "use strict";

    const toggle = document.getElementById("home-changelog-toggle");
    const list = document.getElementById("home-changelog-list");
    const panel = document.getElementById("home-changelog-panel");
    if (!toggle || !list || !panel) return;

    const storageKey = "cartelia-home-changelog-collapsed";
    const entries = Array.isArray(changelogEntries) ? changelogEntries : [];

    function isValidEntry(entry) {
        if (
            !entry ||
            typeof entry.date !== "string" ||
            !/^\d{4}-\d{2}-\d{2}$/.test(entry.date) ||
            typeof entry.title !== "string" ||
            !entry.title.trim() ||
            typeof entry.content !== "string" ||
            !entry.content.trim()
        ) {
            console.error("Invalid changelog entry; expected date, title, and content:", entry);
            return false;
        }

        const parsedDate = new Date(entry.date + "T00:00:00Z");
        if (
            Number.isNaN(parsedDate.getTime()) ||
            parsedDate.toISOString().slice(0, 10) !== entry.date
        ) {
            console.error("Invalid changelog date; expected a real YYYY-MM-DD date:", entry);
            return false;
        }

        return true;
    }

    function renderEntry(entry, index) {
        const details = document.createElement("details");
        details.className = "home-changelog-entry";
        details.open = index === 0;

        const summary = document.createElement("summary");
        const date = document.createElement("time");
        date.className = "home-changelog-date";
        date.dateTime = entry.date;
        date.textContent = new Date(entry.date + "T00:00:00Z").toLocaleDateString(
            currentLanguage === "en" ? "en-US" : "ru-RU",
            { timeZone: "UTC" }
        );

        const title = document.createElement("span");
        title.className = "home-changelog-entry-title";
        title.textContent = entry.title;
        summary.append(date, title);

        const content = document.createElement("p");
        content.className = "home-changelog-entry-content";
        content.textContent = entry.content;

        details.append(summary, content);
        return details;
    }

    const validEntries = entries.filter(isValidEntry).sort(function (left, right) {
        return right.date.localeCompare(left.date);
    });

    if (validEntries.length === 0) {
        toggle.hidden = true;
        panel.hidden = true;
        return;
    }

    list.replaceChildren(...validEntries.map(renderEntry));
    toggle.hidden = false;

    function setCollapsed(collapsed) {
        panel.hidden = collapsed;
        toggle.setAttribute("aria-expanded", String(!collapsed));
        toggle.dataset.i18n = collapsed
            ? "home.changelog.show"
            : "home.changelog.hide";
        toggle.textContent = t(toggle.dataset.i18n);
    }

    let isCollapsed = true;
    try {
        const stored = localStorage.getItem(storageKey);
        if (stored !== null) isCollapsed = stored === "true";
    } catch (error) {
        console.error("Could not read changelog visibility preference:", error);
    }
    setCollapsed(isCollapsed);

    toggle.addEventListener("click", function () {
        const collapsed = !panel.hidden;
        setCollapsed(collapsed);

        try {
            localStorage.setItem(storageKey, String(collapsed));
        } catch (error) {
            console.error("Could not save changelog visibility preference:", error);
        }
    });
})();

/* =========================
   ГЛАВНАЯ — ВРАТА РАЗДЕЛОВ
   ========================= */

(function () {
    "use strict";

    const container = document.getElementById("home-portals");
    if (!container || typeof gods === "undefined") return;

    const count = value => Object.keys(value || {}).length;
    const branches = count(church.branches);
    const magicSchools = count(magic.types);
    const portals = [
        {
            id: "gods",
            label: "Боги",
            meta: `${count(gods)} ${pluralizeRu(count(gods), "запись", "записи", "записей")}`,
            run: function () { showGods(); }
        },
        {
            id: "worlds",
            label: "Миры",
            meta: `${count(worlds)} ${pluralizeRu(count(worlds), "пространство", "пространства", "пространств")}`,
            run: showWorlds
        },
        {
            id: "church",
            label: "Церковь",
            meta: `${branches} ${pluralizeRu(branches, "ветвь", "ветви", "ветвей")}`,
            run: showChurch
        },
        {
            id: "magic",
            label: "Магия",
            meta: `${magicSchools} ${pluralizeRu(magicSchools, "школа", "школы", "школ")}`,
            run: showMagic
        },
        {
            id: "belonging",
            label: "Расы",
            meta: `${count(races)} ${pluralizeRu(count(races), "раса", "расы", "рас")}`,
            run: showRaces
        }
    ];

    portals.forEach(function (portal, index) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "home-portal";
        button.dataset.portal = portal.id;

        const number = document.createElement("span");
        number.className = "home-portal-index";
        number.textContent = String(index + 1).padStart(2, "0");

        const label = document.createElement("span");
        label.className = "home-portal-label";
        label.textContent = portal.label;

        const meta = document.createElement("span");
        meta.className = "home-portal-meta";
        meta.textContent = portal.meta;

        const arrow = document.createElement("span");
        arrow.className = "home-portal-arrow";
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "→";

        button.append(number, label, meta, arrow);
        button.addEventListener("click", portal.run);
        container.appendChild(button);
    });
})();
