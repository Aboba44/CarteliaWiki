// Трёхмерная сцена острова: геометрия и показ.
// Параметры берутся из data/islands.js, three.js подключается только в браузере:
// buildIslandGeometry() считает треугольники без графической библиотеки,
// createIslandViewer() рисует их и даёт крутить мышью.

// Зерно генератора: одинаковое зерно — одинаковый лес.
function islandRng(seed) {
    let state = (seed >>> 0) || 1;
    return function () {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function islandRandom(rng, range) {
    return range[0] + (range[1] - range[0]) * rng();
}

// Контур полумесяца: внешняя дуга и дуга «выкуса», обе идут от одного рога к другому.
// Между ними поверхность натягивается полосой, поэтому форма не зависит от
// того, «звёздчатая» ли она — выкус не перекрывается треугольниками.
function islandCrescent(island) {
    const shape = island.shape;
    const radius = shape.outerRadius;
    const biteRadius = shape.innerRadius;
    const biteOffset = shape.innerOffset;
    const steps = Math.max(12, Math.round((shape.segments || 84) / 2));

    const along = (biteOffset * biteOffset + radius * radius - biteRadius * biteRadius) / (2 * biteOffset);
    const across = Math.sqrt(Math.max(0, radius * radius - along * along));
    const outerTilt = Math.atan2(across, along);
    const innerTilt = Math.atan2(across, along - biteOffset);
    const outerSweep = Math.PI * 2 - outerTilt * 2;
    const innerSweep = Math.PI * 2 - innerTilt * 2;

    const outer = [];
    const inner = [];

    for (let i = 0; i <= steps; i += 1) {
        const t = i / steps;

        const outerAngle = outerTilt + outerSweep * t;
        outer.push({
            x: Math.cos(outerAngle) * radius,
            z: Math.sin(outerAngle) * radius
        });

        const innerAngle = innerTilt + innerSweep * t;
        inner.push({
            x: biteOffset + Math.cos(innerAngle) * biteRadius,
            z: Math.sin(innerAngle) * biteRadius
        });
    }

    // Замкнутый контур обрыва: внешняя дуга вперёд, внутренняя — обратно.
    const contour = outer.concat(inner.slice(1, steps).reverse());

    return { outer: outer, inner: inner, contour: contour };
}

// Места под деревья: берутся по длине полумесяца, поэтому лес идёт вдоль
// всего острова, а не сбивается в кучу в случайном месте.
function islandTreeSpots(island, total, spacing) {
    const crescent = islandCrescent(island);
    const steps = crescent.outer.length - 1;
    const rng = islandRng(island.seed);
    const spots = [];
    let guard = 0;

    while (spots.length < total && guard < 6000) {
        guard += 1;

        // t — доля длины от одного рога к другому, u — положение поперёк острова.
        const t = 0.05 + rng() * 0.9;
        const u = 0.2 + rng() * 0.6;
        const index = Math.min(steps - 1, Math.floor(t * steps));
        const local = t * steps - index;

        const outerA = crescent.outer[index];
        const outerB = crescent.outer[index + 1];
        const innerA = crescent.inner[index];
        const innerB = crescent.inner[index + 1];

        const outerX = outerA.x + (outerB.x - outerA.x) * local;
        const outerZ = outerA.z + (outerB.z - outerA.z) * local;
        const innerX = innerA.x + (innerB.x - innerA.x) * local;
        const innerZ = innerA.z + (innerB.z - innerA.z) * local;

        const x = outerX + (innerX - outerX) * u;
        const z = outerZ + (innerZ - outerZ) * u;

        if (spots.some(function (spot) {
            return Math.hypot(spot.x - x, spot.z - z) < spacing;
        })) continue;
        spots.push({ x: x, z: z, rotation: rng() * Math.PI * 2 });
    }

    return spots;
}

// Двадцатигранник — крона низкополигонального дерева.
const ISLAND_ICOSAHEDRON = (function () {
    const phi = (1 + Math.sqrt(5)) / 2;
    const raw = [
        [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
        [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
        [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
    ];
    const length = Math.hypot(1, phi);
    const vertices = raw.map(function (vertex) {
        return [vertex[0] / length, vertex[1] / length, vertex[2] / length];
    });
    const faces = [
        [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
        [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
        [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
        [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
    ];
    return { vertices: vertices, faces: faces };
})();

function islandAddTriangle(part, a, b, c) {
    part.positions.push(
        a[0], a[1], a[2],
        b[0], b[1], b[2],
        c[0], c[1], c[2]
    );
}

function islandAddCrown(part, x, y, z, radius, height, rotation) {
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const shape = ISLAND_ICOSAHEDRON;

    function transform(vertex) {
        const sx = vertex[0] * radius;
        const sy = vertex[1] * height;
        const sz = vertex[2] * radius;
        return [
            x + sx * cos - sz * sin,
            y + sy,
            z + sx * sin + sz * cos
        ];
    }

    const points = shape.vertices.map(transform);
    shape.faces.forEach(function (face) {
        islandAddTriangle(part, points[face[0]], points[face[1]], points[face[2]]);
    });
}

function islandAddTrunk(part, x, z, bottomRadius, topRadius, height, sides) {
    const bottom = [];
    const top = [];

    for (let i = 0; i < sides; i += 1) {
        const angle = (Math.PI * 2 * i) / sides;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        bottom.push([x + cos * bottomRadius, -0.25, z + sin * bottomRadius]);
        top.push([x + cos * topRadius, height, z + sin * topRadius]);
    }

    for (let i = 0; i < sides; i += 1) {
        const next = (i + 1) % sides;
        islandAddTriangle(part, bottom[i], bottom[next], top[next]);
        islandAddTriangle(part, bottom[i], top[next], top[i]);
    }
}

// Лента водопада: падает вниз от края и немного уходит в сторону пустоты.
function islandAddWaterfall(part, island, waterfall) {
    const shape = island.shape;
    const angle = (waterfall.angle * Math.PI) / 180;
    const isInner = waterfall.edge === "inner";
    const centerX = isInner ? shape.innerOffset : 0;
    const radius = isInner ? shape.innerRadius : shape.outerRadius;

    const startX = centerX + Math.cos(angle) * radius;
    const startZ = Math.sin(angle) * radius;

    // Направление «наружу» — от тела острова в пустоту.
    let outX = startX - centerX;
    let outZ = startZ;
    const outLength = Math.hypot(outX, outZ) || 1;
    outX /= outLength;
    outZ /= outLength;

    const sideX = -outZ;
    const sideZ = outX;
    const rows = 14;
    const left = [];
    const right = [];

    for (let i = 0; i <= rows; i += 1) {
        const t = i / rows;
        const drop = waterfall.length * t;
        const drift = (waterfall.drift || 0) * Math.pow(t, 1.5) + 0.12;
        const halfWidth = (waterfall.width / 2) * (1 - 0.42 * t);
        const cx = startX + outX * drift;
        const cz = startZ + outZ * drift;
        const cy = -drop;

        left.push([cx + sideX * halfWidth, cy, cz + sideZ * halfWidth]);
        right.push([cx - sideX * halfWidth, cy, cz - sideZ * halfWidth]);
    }

    for (let i = 0; i < rows; i += 1) {
        islandAddTriangle(part, left[i], right[i], right[i + 1]);
        islandAddTriangle(part, left[i], right[i + 1], left[i + 1]);
    }
}

// Геометрия сцены: массив частей, у каждой свой цвет и свои треугольники.
function buildIslandGeometry(island) {
    const parts = [];

    function part(name, color) {
        const entry = { name: name, color: color, positions: [] };
        parts.push(entry);
        return entry;
    }

    const rock = part("rock", island.palette.rock);
    const grass = part("grass", island.palette.grass);

    // --- Тело острова -------------------------------------------------------
    const crescent = islandCrescent(island);
    const contour = crescent.contour;
    const count = contour.length;

    let centroidX = 0;
    let centroidZ = 0;
    contour.forEach(function (point) {
        centroidX += point.x;
        centroidZ += point.z;
    });
    centroidX /= count;
    centroidZ /= count;

    const taper = island.cliff.taper;
    const depth = island.cliff.depth;

    function bottomPoint(point) {
        return [
            centroidX + (point.x - centroidX) * taper,
            -depth,
            centroidZ + (point.z - centroidZ) * taper
        ];
    }

    // Верх и дно — полоса между двумя дугами: каждая ячейка это четырёхугольник.
    for (let i = 0; i < crescent.outer.length - 1; i += 1) {
        const outerA = crescent.outer[i];
        const outerB = crescent.outer[i + 1];
        const innerA = crescent.inner[i];
        const innerB = crescent.inner[i + 1];

        const topA = [outerA.x, 0, outerA.z];
        const topB = [outerB.x, 0, outerB.z];
        const topC = [innerB.x, 0, innerB.z];
        const topD = [innerA.x, 0, innerA.z];
        islandAddTriangle(grass, topA, topB, topC);
        islandAddTriangle(grass, topA, topC, topD);

        const bottomA = bottomPoint(outerA);
        const bottomB = bottomPoint(outerB);
        const bottomC = bottomPoint(innerB);
        const bottomD = bottomPoint(innerA);
        islandAddTriangle(rock, bottomA, bottomC, bottomB);
        islandAddTriangle(rock, bottomD, bottomC, bottomA);
    }

    // Обрыв: стенки между контуром и сжатым книзу контуром.
    for (let i = 0; i < count; i += 1) {
        const next = (i + 1) % count;
        const current = contour[i];
        const following = contour[next];
        const bottomCurrent = bottomPoint(current);
        const bottomFollowing = bottomPoint(following);

        islandAddTriangle(rock,
            [current.x, 0, current.z],
            [following.x, 0, following.z],
            bottomFollowing
        );
        islandAddTriangle(rock,
            [current.x, 0, current.z],
            bottomFollowing,
            bottomCurrent
        );
    }

    // --- Деревья ------------------------------------------------------------
    const kinds = Object.keys(island.trees || {});
    const total = kinds.reduce(function (sum, kind) {
        return sum + (island.trees[kind].count || 0);
    }, 0);

    const spots = islandTreeSpots(island, total, 1.15);
    let spotIndex = 0;

    kinds.forEach(function (kind) {
        const tree = island.trees[kind];
        const rng = islandRng(island.seed + kind.length * 977);

        const trunkPart = part("tree-" + kind + "-trunk", tree.trunk);
        const crownPart = part("tree-" + kind + "-crown", tree.crown);

        for (let i = 0; i < tree.count; i += 1) {
            const spot = spots[spotIndex];
            spotIndex += 1;
            if (!spot) break;

            const height = islandRandom(rng, tree.height);
            const crownRadius = islandRandom(rng, tree.crownRadius);
            const rotation = spot.rotation;
            const leanX = spot.x * 0.02;
            const leanZ = spot.z * 0.02;

            islandAddTrunk(
                trunkPart,
                spot.x, spot.z,
                tree.trunkRadius * 1.35,
                tree.trunkRadius * 0.62,
                height,
                6
            );

            // Крона — три сросшихся двадцатигранника.
            islandAddCrown(crownPart, spot.x + leanX, height * 0.72, spot.z + leanZ, crownRadius, crownRadius * 0.92, rotation);
            islandAddCrown(
                crownPart,
                spot.x + leanX + Math.cos(rotation) * crownRadius * 0.55,
                height * 0.9,
                spot.z + leanZ + Math.sin(rotation) * crownRadius * 0.55,
                crownRadius * 0.7,
                crownRadius * 0.64,
                rotation + 0.8
            );
            islandAddCrown(
                crownPart,
                spot.x + leanX - Math.cos(rotation) * crownRadius * 0.5,
                height * 0.86,
                spot.z + leanZ - Math.sin(rotation) * crownRadius * 0.5,
                crownRadius * 0.62,
                crownRadius * 0.58,
                rotation + 1.7
            );
        }
    });

    // --- Водопады -----------------------------------------------------------
    if (island.waterfalls && island.waterfalls.length) {
        const water = part("waterfall", island.palette.waterfall);
        island.waterfalls.forEach(function (waterfall) {
            islandAddWaterfall(water, island, waterfall);
        });
    }

    return {
        parts: parts,
        contour: contour,
        spots: spots,
        triangles: parts.reduce(function (sum, entry) {
            return sum + entry.positions.length / 9;
        }, 0)
    };
}

// Показ сцены: камера на орбите, вращение мышью и колесом.
function createIslandViewer(container, island) {
    if (!container || typeof THREE === "undefined") return null;

    // Цвета из данных заданы как sRGB, как в CSS; без этого режима чёрный камень
    // выходил серым, потому что значения уходили в шейдер без пересчёта.
    if (THREE.ColorManagement) THREE.ColorManagement.legacyMode = false;

    const geometry = buildIslandGeometry(island);
    const palette = island.palette;
    const started = island.camera || { azimuth: 32, elevation: 24, distance: 30 };

    let renderer;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch (error) {
        container.innerHTML = '<p class="island-fallback">Браузер не смог включить WebGL — модель не покажется.</p>';
        return null;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.95;
    renderer.domElement.className = "island-canvas";
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(palette.void || "#05070b");
    scene.fog = new THREE.Fog(palette.void || "#05070b", 34, 78);

    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);

    scene.add(new THREE.HemisphereLight(0x9fb4cc, 0x05070b, 0.85));

    const key = new THREE.DirectionalLight(0xfff1dd, 1.5);
    key.position.set(18, 26, 14);
    scene.add(key);

    const fill = new THREE.DirectionalLight(0x7f8fff, 0.6);
    fill.position.set(-16, 8, -18);
    scene.add(fill);

    // Слабая подсветка снизу: без неё чёрный камень сливается с пустотой.
    const below = new THREE.DirectionalLight(0x6d84b0, 1.1);
    below.position.set(6, -22, 12);
    scene.add(below);

    const group = new THREE.Group();
    geometry.parts.forEach(function (entry) {
        const isWater = entry.name === "waterfall";
        const material = new THREE.MeshStandardMaterial({
            color: new THREE.Color(entry.color),
            flatShading: true,
            roughness: isWater ? 0.45 : 0.92,
            metalness: 0.02,
            side: THREE.DoubleSide,
            transparent: isWater,
            opacity: isWater ? 0.6 : 1,
            depthWrite: !isWater
        });
        const buffer = new THREE.BufferGeometry();
        buffer.setAttribute("position", new THREE.Float32BufferAttribute(entry.positions, 3));
        buffer.computeVertexNormals();
        group.add(new THREE.Mesh(buffer, material));
    });
    scene.add(group);

    const target = new THREE.Vector3(-1.2, -3.2, 0);
    const state = {
        azimuth: THREE.MathUtils.degToRad(started.azimuth),
        elevation: THREE.MathUtils.degToRad(started.elevation),
        distance: started.distance,
        toAzimuth: THREE.MathUtils.degToRad(started.azimuth),
        toElevation: THREE.MathUtils.degToRad(started.elevation),
        toDistance: started.distance
    };

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let dragging = false;
    let idleSince = performance.now();
    let lastX = 0;
    let lastY = 0;
    let pinchStart = 0;
    let pinchDistance = 0;
    const pointers = new Map();

    function clampDistance(value) {
        return Math.min(58, Math.max(16, value));
    }

    function markInteraction() {
        idleSince = performance.now();
    }

    const canvas = renderer.domElement;

    canvas.addEventListener("pointerdown", function (event) {
        canvas.setPointerCapture(event.pointerId);
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
        if (pointers.size === 1) {
            dragging = true;
            lastX = event.clientX;
            lastY = event.clientY;
        } else if (pointers.size === 2) {
            const pair = Array.from(pointers.values());
            pinchStart = Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
            pinchDistance = state.toDistance;
        }
        markInteraction();
    });

    canvas.addEventListener("pointermove", function (event) {
        if (!pointers.has(event.pointerId)) return;
        pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

        if (pointers.size === 2) {
            const pair = Array.from(pointers.values());
            const spread = Math.hypot(pair[0].x - pair[1].x, pair[0].y - pair[1].y);
            if (pinchStart > 0) {
                state.toDistance = clampDistance(pinchDistance * (pinchStart / Math.max(1, spread)));
            }
            markInteraction();
            return;
        }

        if (!dragging) return;
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        lastX = event.clientX;
        lastY = event.clientY;
        state.toAzimuth -= dx * 0.006;
        state.toElevation = Math.min(1.25, Math.max(0.1, state.toElevation + dy * 0.005));
        markInteraction();
    });

    function releasePointer(event) {
        pointers.delete(event.pointerId);
        if (pointers.size === 0) dragging = false;
        if (pointers.size < 2) pinchStart = 0;
        markInteraction();
    }

    canvas.addEventListener("pointerup", releasePointer);
    canvas.addEventListener("pointercancel", releasePointer);
    canvas.addEventListener("pointerleave", function (event) {
        if (pointers.has(event.pointerId)) releasePointer(event);
    });

    canvas.addEventListener("wheel", function (event) {
        event.preventDefault();
        state.toDistance = clampDistance(state.toDistance * Math.exp(event.deltaY * 0.0012));
        markInteraction();
    }, { passive: false });

    function resize() {
        const width = Math.max(1, container.clientWidth);
        const height = Math.max(1, container.clientHeight);
        renderer.setSize(width, height, false);
        camera.aspect = width / height;
        camera.updateProjectionMatrix();
    }

    resize();

    const observer = typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(resize)
        : null;
    if (observer) observer.observe(container);
    else window.addEventListener("resize", resize);

    let frame = 0;
    let disposed = false;

    function render() {
        if (disposed) return;
        frame = window.requestAnimationFrame(render);

        if (!dragging && !reduceMotion && performance.now() - idleSince > 3200) {
            state.toAzimuth += 0.0016;
        }

        state.azimuth += (state.toAzimuth - state.azimuth) * 0.14;
        state.elevation += (state.toElevation - state.elevation) * 0.14;
        state.distance += (state.toDistance - state.distance) * 0.14;

        const cosElevation = Math.cos(state.elevation);
        camera.position.set(
            target.x + state.distance * cosElevation * Math.cos(state.azimuth),
            target.y + state.distance * Math.sin(state.elevation),
            target.z + state.distance * cosElevation * Math.sin(state.azimuth)
        );
        camera.lookAt(target);
        renderer.render(scene, camera);
    }

    render();

    return {
        geometry: geometry,
        dispose: function () {
            disposed = true;
            window.cancelAnimationFrame(frame);
            if (observer) observer.disconnect();
            else window.removeEventListener("resize", resize);
            group.children.forEach(function (child) {
                child.geometry.dispose();
                child.material.dispose();
            });
            renderer.dispose();
            if (renderer.domElement.parentNode) {
                renderer.domElement.parentNode.removeChild(renderer.domElement);
            }
        }
    };
}

