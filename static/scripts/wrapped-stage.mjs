import * as T from "./vendor/three.min.js";

const FOV = 24;
const UP = new T.Vector3(0, 1, 0);
const clamp = (x) => Math.min(Math.max(x, 0), 1);
const out = (x) => 1 - (1 - clamp(x)) ** 4;
const sway = (x) => (clamp(x) < .5 ? 4 * clamp(x) ** 3 : 1 - (2 - 2 * clamp(x)) ** 3 / 2);
const land = (x) => 1 - Math.exp(-6.5 * clamp(x)) * Math.cos(10 * clamp(x));
const rand = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
};
const dark = (hex) => new T.Color(hex).getHSL({}).l < .55;
const caps = 'normal 900 $px "Roboto Flex", "Arial Narrow", sans-serif';
const prose = 'italic 600 $px "Literata", Georgia, serif';
const plain = 'normal 600 $px "Literata", Georgia, serif';

function paint(w, h, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d"), w, h);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    return map;
}

function wrap(g, text, room) {
    const list = [];
    let row = "";
    for (const word of text.split(" ")) {
        if (row && g.measureText(`${row} ${word}`).width > room) {
            list.push(row);
            row = word;
        } else {
            row = row ? `${row} ${word}` : word;
        }
    }
    return [...list, row];
}

function write(g, text, { font, size, room, tall, x = 0, y = 0, gap = 1.04, align = "left", middle = false, narrow = font === caps ? .74 : 1 }) {
    let list;
    g.save();
    g.translate(x, 0);
    g.scale(narrow, 1);
    room /= narrow;
    x = 0;
    for (let px = size; px >= 6; px *= .93) {
        g.font = font.replace("$", px);
        list = wrap(g, text, room);
        size = px;
        if (list.length * px * gap <= tall && list.every((row) => g.measureText(row).width <= room)) break;
    }
    g.textAlign = align;
    g.textBaseline = "top";
    const top = middle ? y + (tall - list.length * size * gap) / 2 : y;
    list.forEach((row, n) => g.fillText(row, x, top + n * size * gap + size * .08));
    g.restore();
    return top + list.length * size * gap;
}

function grain(g, w, h) {
    for (let n = 0; n < w * h / 900; n++) {
        g.fillStyle = `rgba(70, 50, 30, ${.03 + rand(n) * .05})`;
        g.fillRect(rand(n + .3) * w, rand(n + .7) * h, 1 + rand(n + .1) * 2, 1);
    }
}

function room() {
    const scene = new T.Scene();
    const panel = (w, h, x, y, z, power) => {
        const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(power, power, power), side: T.DoubleSide }));
        mesh.position.set(x, y, z);
        mesh.lookAt(0, 0, 0);
        scene.add(mesh);
    };
    scene.add(new T.Mesh(new T.SphereGeometry(30, 24, 12), new T.MeshBasicMaterial({ color: new T.Color(.42, .42, .45), side: T.BackSide })));
    panel(22, 10, 0, 20, 6, 5.5);
    panel(8, 16, -22, 6, 8, 3.4);
    panel(5, 18, 22, 4, -6, 2.4);
    panel(12, 5, 0, 3, 24, 2);
    return scene;
}

function base(tone, { wall = false, reach = 5, shade = .3, night = false } = {}) {
    const scene = new T.Scene();
    const sun = new T.DirectionalLight(0xfff3e0, night ? .4 : 2.1);
    const catcher = new T.Mesh(new T.PlaneGeometry(80, 80), new T.ShadowMaterial({ opacity: dark(tone.field) ? Math.min(shade * 1.8, .7) : shade }));
    sun.position.set(...(wall ? [4, 4.4, 6] : [-3.4, 8, 4.4]));
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.radius = 9;
    sun.shadow.blurSamples = 18;
    sun.shadow.bias = -.0005;
    Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: .5, far: 40 });
    if (!wall) catcher.rotation.x = -Math.PI / 2;
    catcher.receiveShadow = true;
    scene.add(sun, catcher, new T.HemisphereLight(0xeef3ff, new T.Color(tone.field), night ? .1 : .6));
    scene.userData = { wall, power: night ? .2 : 1 };
    return scene;
}

function solid(color, rough = .6) {
    return new T.MeshStandardMaterial({ color, roughness: rough });
}

function cast(mesh) {
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
}

function chunk(w, h, d, color, rough = .45) {
    const r = Math.min(w, h, d) * .12;
    const shape = new T.Shape();
    const [x, y] = [w / 2 - r, h / 2 - r];
    shape.moveTo(-x, -y);
    shape.lineTo(x, -y);
    shape.lineTo(x, y);
    shape.lineTo(-x, y);
    const form = new T.ExtrudeGeometry(shape, { depth: d - r * 2, bevelEnabled: true, bevelThickness: r, bevelSize: r, bevelSegments: 3 });
    form.translate(0, 0, -(d - r * 2) / 2);
    return cast(new T.Mesh(form, solid(color, rough)));
}

function cutlery() {
    const fork = new T.Shape();
    const knife = new T.Shape();
    fork.moveTo(-.05, -1.25);
    fork.lineTo(.05, -1.25);
    fork.lineTo(.045, .2);
    fork.quadraticCurveTo(.17, .32, .17, .55);
    for (const x of [.17, .085, 0, -.085]) {
        fork.lineTo(x, 1.25);
        fork.lineTo(x - .05, 1.25);
        fork.lineTo(x - .05, .62);
        if (x > -.08) fork.lineTo(x - .085, .62);
    }
    fork.lineTo(-.17, .55);
    fork.quadraticCurveTo(-.17, .32, -.045, .2);
    knife.moveTo(-.055, -1.25);
    knife.lineTo(.055, -1.25);
    knife.lineTo(.06, .1);
    knife.lineTo(.1, .2);
    knife.quadraticCurveTo(.2, .9, .02, 1.3);
    knife.lineTo(-.06, 1.3);
    knife.lineTo(-.06, .1);
    return [fork, knife];
}

function bubble(w, h, right) {
    const r = h * .22;
    const shape = new T.Shape();
    const tail = (right ? 1 : -1) * (w / 2 - r - Math.min(.32, w * .2));
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(tail - h * .2, -h / 2);
    shape.lineTo(tail + (right ? 1 : -1) * h * .24, -h / 2 - h * .36);
    shape.lineTo(tail + h * .2, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
    return shape;
}

function decal(w, h, map) {
    return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map, transparent: true, roughness: .9, depthWrite: false }));
}

function flat(mesh, x, y, z) {
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, y, z);
    return mesh;
}

function words(text, color, font, w, h, px) {
    return paint(w, h, (g) => {
        g.fillStyle = color;
        write(g, text, { font, size: px, room: w * .96, tall: h, x: w * .02, middle: true });
    });
}

function relief(size, high, power) {
    const field = new Float32Array(size * size);
    for (let n = 0; n < size * size; n++) field[n] = high(n % size / size, Math.floor(n / size) / size);
    const map = paint(size, size, (g) => {
        const shot = g.createImageData(size, size);
        for (let n = 0; n < size * size; n++) {
            const [x, y] = [n % size, Math.floor(n / size)];
            const dx = (field[y * size + (x + 1) % size] - field[y * size + (x + size - 1) % size]) * power;
            const dy = (field[(y + 1) % size * size + x] - field[(y + size - 1) % size * size + x]) * power;
            const len = Math.hypot(dx, dy, 1);
            shot.data.set([128 - dx / len * 127, 128 + dy / len * 127, 128 + 127 / len, 255], n * 4);
        }
        g.putImageData(shot, 0, 0);
    });
    map.colorSpace = T.NoColorSpace;
    map.wrapS = map.wrapT = T.RepeatWrapping;
    return map;
}

const weave = relief(256, (x, y) => Math.sin(x * Math.PI * 32) ** 2 * (.6 + .4 * Math.sin(y * Math.PI * 22 + x * 40)) + Math.sin(y * Math.PI * 32) ** 2 * (.6 + .4 * Math.sin(x * Math.PI * 18 + y * 30)) + rand(Math.round(x * 256) + rand(Math.round(y * 256)) * 977) * .4, 1.6);
weave.channel = 1;
weave.repeat.set(3.6, 3.6);

const leaves = paint(256, 64, (g, w, h) => {
    g.fillStyle = "#f2ead8";
    g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x++) {
        g.fillStyle = `rgba(70, 48, 24, ${x % 2 ? .05 + rand(x) * .22 : rand(x + .5) * .07})`;
        g.fillRect(x, 0, 1, h);
    }
    for (let n = 0; n < 60; n++) {
        g.fillStyle = `rgba(60, 40, 20, ${.03 + rand(n + .2) * .05})`;
        g.fillRect(rand(n) * w, rand(n + .4) * h, 2 + rand(n + .7) * 10, 3 + rand(n + .9) * 20);
    }
});
leaves.channel = 1;
leaves.wrapS = leaves.wrapT = T.RepeatWrapping;
leaves.repeat.set(3.2, 1.7);

function loft(outer, inner, tall, cuts, round = 0) {
    const shape = new T.BufferGeometry();
    const [spots, norms, marks, world, sides] = [[], [], [], [], []];
    const count = outer.length;
    const far = [0];
    const wide = outer.map((p, n) => Math.hypot(p[0] - inner[n][0], p[1] - inner[n][1]));
    const thick = wide.indexOf(Math.max(...wide));
    for (let n = 1; n < count; n++) far.push(far[n - 1] + Math.hypot(outer[n][0] - outer[n - 1][0], outer[n][1] - outer[n - 1][1]));
    const lean = outer.map((p, n) => {
        const [a, b] = [outer[Math.max(n - 1, 0)], outer[Math.min(n + 1, count - 1)]];
        const len = Math.hypot(b[1] - a[1], a[0] - b[0]) || 1;
        return [(b[1] - a[1]) / len, (a[0] - b[0]) / len];
    });
    const sign = lean[thick][0] * (outer[thick][0] - inner[thick][0]) + lean[thick][1] * (outer[thick][1] - inner[thick][1]) < 0 ? -1 : 1;
    const add = (x, y, z, nx, ny, nz, u, v, s, t) => {
        const len = Math.hypot(nx, ny, nz) || 1;
        spots.push(x, y, z);
        norms.push(nx / len, ny / len, nz / len);
        marks.push(u, v);
        world.push(s, t);
        return spots.length / 3 - 1;
    };
    const quad = (a, b, c, d) => {
        const at = (n, k) => spots[n * 3 + k];
        const [ux, uy, uz, vx, vy, vz] = [at(b, 0) - at(a, 0), at(b, 1) - at(a, 1), at(b, 2) - at(a, 2), at(d, 0) - at(a, 0), at(d, 1) - at(a, 1), at(d, 2) - at(a, 2)];
        const front = (uy * vz - uz * vy) * norms[a * 3] + (uz * vx - ux * vz) * norms[a * 3 + 1] + (ux * vy - uy * vx) * norms[a * 3 + 2] >= 0;
        sides.push(a, front ? b : d, c, a, c, front ? d : b);
    };
    const tuck = (n, by) => {
        const k = wide[n] ? Math.min(by / wide[n], 1) : 0;
        return [outer[n][0] + (inner[n][0] - outer[n][0]) * k, outer[n][1] + (inner[n][1] - outer[n][1]) * k];
    };
    const rows = round ? [[-tall / 2, round, -1], [-tall / 2 + round, 0, 0], [tall / 2 - round, 0, 0], [tall / 2, round, 1]] : [[-tall / 2, 0, 0], [tall / 2, 0, 0]];
    cuts.forEach(([from, to], part) => {
        const begin = sides.length;
        const grid = rows.map(([y, by, tip]) => {
            const row = [];
            for (let n = from; n <= to; n++) {
                const [x, z] = tuck(n, by);
                row.push(add(x, y, z, lean[n][0] * sign, tip * .8, lean[n][1] * sign, (far[n] - far[from]) / (far[to] - far[from]), y / tall + .5, far[n], y));
            }
            return row;
        });
        for (let k = 1; k < grid.length; k++) for (let n = 1; n < grid[k].length; n++) quad(grid[k - 1][n - 1], grid[k - 1][n], grid[k][n], grid[k][n - 1]);
        shape.addGroup(begin, sides.length - begin, part);
    });
    const begin = sides.length;
    const back = [-1, 1].map((dir) => inner.map(([x, z], n) => add(x, dir * tall / 2, z, -lean[n][0] * sign, 0, -lean[n][1] * sign, 0, 0, far[n], dir * tall / 2)));
    for (let n = 1; n < count; n++) quad(back[0][n - 1], back[0][n], back[1][n], back[1][n - 1]);
    for (const dir of [-1, 1]) {
        const cap = outer.map((_, n) => {
            const [x, z] = tuck(n, round);
            return [add(x, dir * tall / 2, z, 0, dir, 0, 0, 0, x, z), add(inner[n][0], dir * tall / 2, inner[n][1], 0, dir, 0, 0, 0, inner[n][0], inner[n][1])];
        });
        for (let n = 1; n < count; n++) quad(cap[n - 1][0], cap[n][0], cap[n][1], cap[n - 1][1]);
    }
    for (const n of [0, count - 1]) {
        const dir = n ? 1 : -1;
        const [tx, tz] = [-lean[n][1] * sign * dir, lean[n][0] * sign * dir];
        const end = [-1, 1].flatMap((side) => [outer[n], inner[n]].map(([x, z]) => add(x, side * tall / 2, z, tx, 0, tz, 0, 0, z, side * tall / 2)));
        quad(end[0], end[1], end[3], end[2]);
    }
    shape.addGroup(begin, sides.length - begin, cuts.length);
    shape.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
    shape.setAttribute("normal", new T.Float32BufferAttribute(norms, 3));
    shape.setAttribute("uv", new T.Float32BufferAttribute(marks, 2));
    shape.setAttribute("uv1", new T.Float32BufferAttribute(world, 2));
    shape.setIndex(sides);
    return shape;
}

function book({ w, h, d, color, spine, front, round = .5, soft = false }) {
    const group = new T.Group();
    const coat = { roughness: .58, clearcoat: soft ? .5 : .3, clearcoatRoughness: .38, normalMap: soft ? null : weave, normalScale: new T.Vector2(.3, .3) };
    const skin = new T.MeshPhysicalMaterial({ color, ...coat });
    const paper = new T.MeshStandardMaterial({ map: leaves, roughness: .95 });
    const face = (map) => {
        const foil = map.userData.foil;
        return new T.MeshPhysicalMaterial({ map, ...coat, ...(foil ? { roughness: 1, metalness: 1, roughnessMap: foil, metalnessMap: foil } : {}) });
    };
    const board = soft ? Math.min(.016, w * .08) : Math.min(.045, w * .15);
    const inset = soft ? 0 : Math.min(.05, h * .028);
    const bulge = Math.max(w * (.04 + .2 * round), board * 1.2);
    const bend = .45 + .55 * round;
    const edge = d / 2 - bulge;
    const [dip, gap, r] = [soft ? 0 : board * .45, board * 2.6, board * .5];
    const arc = Array.from({ length: 17 }, (_, k) => [-Math.sign(Math.cos(k / 16 * Math.PI)) * Math.abs(Math.cos(k / 16 * Math.PI)) ** bend, Math.sin(k / 16 * Math.PI) ** bend]);
    const outer = [[-w / 2 + board, -d / 2]];
    const inner = [[-w / 2 + board, -d / 2]];
    for (let k = 0; k <= 3; k++) {
        outer.push([-w / 2 + r - r * Math.sin(k / 6 * Math.PI), -d / 2 + r - r * Math.cos(k / 6 * Math.PI)]);
        inner.push([-w / 2 + board, -d / 2 + r * k / 3]);
    }
    for (let k = soft ? 6 : 0; k < 6; k++) {
        outer.push([-w / 2 + dip * Math.sin(k / 6 * Math.PI) ** 2, edge - gap + gap * k / 6]);
        inner.push([-w / 2 + board, edge - gap + gap * k / 6]);
    }
    const groove = outer.length - 3;
    for (let k = 0; k <= 8; k++) {
        outer.push([arc[k][0] * w / 2, edge + arc[k][1] * bulge]);
        inner.push([arc[k][0] * (w / 2 - board), edge + arc[k][1] * Math.max(bulge - board * .8, 0)]);
    }
    for (let n = outer.length - 2; n >= 0; n--) {
        outer.push([-outer[n][0], outer[n][1]]);
        inner.push([-inner[n][0], inner[n][1]]);
    }
    const turn = soft ? [5, outer.length - 6] : [groove, outer.length - 1 - groove];
    const fore = arc.map(([x, z]) => [x * (w / 2 - board - .002), -d / 2 + inset + z * (soft ? 0 : bulge * .4)]);
    const tail = arc.map(([x, z]) => [x * (w / 2 - board - .002), edge + z * Math.max(bulge - board * .8, 0) - .003]);
    group.add(
        cast(new T.Mesh(loft(outer, inner, h, [[0, turn[0]], [turn[0], turn[1]], [turn[1], outer.length - 1]], Math.min(board * .3, .012)), [skin, spine ? face(spine) : skin, front ? face(front) : skin, skin])),
        cast(new T.Mesh(loft(fore, tail, h - inset * 2, [[0, 16]]), [paper, paper])),
    );
    return group;
}

function spineMap(text, fill, ink, long, thick, turned) {
    const cw = Math.round(long * 260);
    const ch = Math.max(40, Math.round(thick * 260));
    return paint(turned ? ch : cw, turned ? cw : ch, (g, w, h) => {
        g.fillStyle = fill;
        g.fillRect(0, 0, w, h);
        if (turned) {
            g.translate(w / 2, h / 2);
            g.rotate(-Math.PI / 2);
            g.translate(-h / 2, -w / 2);
        }
        g.fillStyle = ink;
        write(g, text.toUpperCase(), { font: caps, size: ch * .5, room: cw * .88, tall: ch * .84, x: cw / 2, y: ch * .08, gap: .98, align: "center", middle: true });
    });
}

const mix = (a, b, k) => `#${new T.Color(a).lerp(new T.Color(b), k).getHexString()}`;
const ease = (a, b, x) => clamp((x - a) / (b - a)) ** 2 * (3 - 2 * clamp((x - a) / (b - a)));
const drift = (x, seed) => {
    const n = Math.floor(x);
    return rand(n + seed * 57.3) + (rand(n + 1 + seed * 57.3) - rand(n + seed * 57.3)) * ease(0, 1, x - n);
};

function spineArt(text, kind, fill, ink, pop, on, long, thick, foil) {
    const [w, h] = [Math.round(long * 250), Math.max(60, Math.round(thick * 250))];
    const lay = (a, b, c, e) => paint(h, w, (g) => {
        const rule = (x, wide) => g.fillRect(x, 0, wide, h * 1.1);
        const title = (font, x, room, align, size) => write(g, font === caps ? text.toUpperCase() : text, { font, size: h * size, room, tall: h * .7, x, y: h * (font === caps ? .09 : 0), gap: .98, align, middle: true });
        g.translate(h, 0);
        g.rotate(Math.PI / 2);
        g.fillStyle = a;
        g.fillRect(0, 0, w, h);
        g.translate(0, -h * .05);
        g.fillStyle = b;
        if (kind === 0) {
            for (const x of [.035, .965]) {
                g.fillRect(w * x - 6, 0, 12, h * 1.1);
                g.fillRect(w * (x + (x < .5 ? .017 : -.017)) - 2, 0, 4, h * 1.1);
            }
            title(caps, w / 2, w * .82, "center", .72);
        } else if (kind === 1) {
            g.fillStyle = c;
            g.fillRect(w * .08, h * .17, w * .84, h * .66);
            g.strokeStyle = e;
            g.lineWidth = 3;
            g.strokeRect(w * .08 + 8, h * .17 + 8, w * .84 - 16, h * .66 - 16);
            g.fillStyle = e;
            title(caps, w / 2, w * .76, "center", .6);
        } else if (kind === 2) {
            g.fillStyle = c;
            rule(0, w * .1);
            g.fillStyle = e;
            g.font = caps.replace("$", h * .5);
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.fillText("✦", w * .05, h * .52);
            g.fillStyle = b;
            rule(w * .112, 5);
            title(caps, w * .15, w * .8, "left", .72);
        } else {
            for (const x of [.04, .9]) g.fillRect(w * x, h / 2 - 2.5, w * .06, 5);
            title(prose, w / 2, w * .74, "center", .68);
        }
    });
    const map = lay(fill, ink, pop, on);
    if (!foil) return map;
    map.userData.foil = lay("rgb(0, 150, 0)", "rgb(0, 105, 90)", "rgb(0, 150, 0)", "rgb(0, 150, 0)");
    map.userData.foil.colorSpace = T.NoColorSpace;
    return map;
}

function coverArt(text, fill, ink, long, deep) {
    const [w, h] = [Math.round(long * 200), Math.round(deep * 200)];
    const lay = (a, b) => paint(h, w, (g) => {
        g.translate(h, 0);
        g.rotate(Math.PI / 2);
        g.fillStyle = a;
        g.fillRect(0, 0, w, h);
        g.strokeStyle = g.fillStyle = b;
        g.lineWidth = 9;
        g.strokeRect(w * .05, h * .08, w * .9, h * .84);
        g.lineWidth = 3;
        g.strokeRect(w * .05 + 16, h * .08 + 16, w * .9 - 32, h * .84 - 32);
        write(g, text.toUpperCase(), { font: caps, size: h * .3, room: w * .74, tall: h * .56, x: w / 2, y: h * .2, gap: .96, align: "center", middle: true });
    });
    const map = lay(fill, ink);
    map.userData.foil = lay("rgb(0, 150, 0)", "rgb(0, 105, 90)");
    map.userData.foil.colorSpace = T.NoColorSpace;
    return map;
}

function sprites(count, fragmentShader, uniforms, blend) {
    const shape = new T.PlaneGeometry(1, 1).translate(0, .5, 0);
    const trait = new T.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    const mesh = new T.InstancedMesh(shape, new T.ShaderMaterial({
        uniforms, fragmentShader, transparent: true, depthWrite: false, ...blend,
        vertexShader: `
            attribute vec4 trait;
            varying vec2 vUv;
            varying vec4 vTrait;
            void main() {
                vec4 mid = modelMatrix * instanceMatrix * vec4(0., 0., 0., 1.);
                vec3 eye = cameraPosition - mid.xyz;
                vec3 right = normalize(vec3(eye.z, 0., -eye.x));
                vUv = uv;
                vTrait = trait;
                gl_Position = projectionMatrix * viewMatrix * vec4(mid.xyz + right * position.x * length(instanceMatrix[0].xyz) + vec3(0., position.y * length(instanceMatrix[1].xyz), 0.), 1.);
            }`,
    }), count);
    shape.setAttribute("trait", trait);
    mesh.frustumCulled = false;
    mesh.userData = trait;
    return mesh;
}

function lathe(rows, turns, spot) {
    const shape = new T.BufferGeometry();
    const [spots, tints, marks, sides] = [[], [], [], []];
    for (let i = 0; i < rows; i++) {
        for (let j = 0; j <= turns; j++) {
            const turn = j % turns / turns * Math.PI * 2;
            const [r, y, glow, tint] = spot(i, turn);
            const a = (i - 1) * (turns + 1) + j - 1;
            spots.push(Math.sin(turn) * r, y, Math.cos(turn) * r);
            tints.push(tint.r, tint.g, tint.b);
            marks.push(j / turns, glow);
            if (i && j) sides.push(a, a + 1, a + turns + 1, a + 1, a + turns + 2, a + turns + 1);
        }
    }
    shape.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
    shape.setAttribute("color", new T.Float32BufferAttribute(tints, 3));
    shape.setAttribute("uv", new T.Float32BufferAttribute(marks, 2));
    shape.setIndex(sides);
    shape.computeVertexNormals();
    const norms = shape.attributes.normal;
    for (let i = 0; i < rows; i++) {
        const [a, b] = [i * (turns + 1), i * (turns + 1) + turns];
        const mid = new T.Vector3(norms.getX(a) + norms.getX(b), norms.getY(a) + norms.getY(b), norms.getZ(a) + norms.getZ(b)).normalize();
        norms.setXYZ(a, mid.x, mid.y, mid.z);
        norms.setXYZ(b, mid.x, mid.y, mid.z);
    }
    return shape;
}

function melt(seed, count, low, high, wide, thick, tints) {
    const list = Array.from({ length: count }, (_, k) => ({
        turn: (k + rand(seed + k * 3.1) * .8) / count * Math.PI * 2, long: low + rand(seed + k * 5.7) ** 1.5 * (high - low),
        wide: wide * (.7 + rand(seed + k * 7.3) * .7), thick: thick * (.6 + rand(seed + k * 9.1) * .8), tint: tints[Math.floor(rand(seed + k * 11.9) * tints.length)],
    }));
    return (turn, down, r, tint) => {
        let sum = 0;
        for (const one of list) {
            const u = Math.max(down, 0) / one.long;
            if (u > 1.1) continue;
            const off = Math.atan2(Math.sin(turn - one.turn), Math.cos(turn - one.turn)) * r / (one.wide * (.75 + .5 * ease(.55, .95, u)));
            const part = one.thick * (.45 + .55 * ease(.5, .92, u)) * (1 - ease(.93, 1.07, u)) * Math.exp(-off * off);
            sum += part;
            if (tint) tint.lerp(one.tint, clamp(part / one.thick * 1.6));
        }
        return sum;
    };
}

function pillar(R, H, seed, tint) {
    const pit = Math.min(.045, R * .45);
    const drips = melt(seed, 4 + Math.floor(rand(seed + .3) * 4), .06, H * 1.02, .011 + R * .1, .011 + R * .1, [tint]);
    const swing = Math.min(.05, H * .14, R * .9);
    const sag = (turn) => -swing * ((.5 + .5 * Math.sin(turn + seed)) * .6 + (.5 + .5 * Math.sin(turn * 2 + seed * 3)) * .25 + (.5 + .5 * Math.sin(turn * 3 + seed * 7)) * .15);
    const side = Array.from({ length: 25 }, (_, k) => [R * (1 - .035 * k / 24), .012 + (H - .024) * (k / 24) ** .8, 1]);
    const rows = [[0, 0, 0], [R * .97, 0, 0], ...side, [R - .006, H - .004, .7], [R - .018, H, 0], [R - .032, H - .006, 0], [R * .64, H - pit * .7, 0], [R * .46, H - pit, -1], [0, H - pit * 1.04, -1]];
    const glow = .14 + R;
    return lathe(rows.length, 40, (i, turn) => {
        const [r, y, wet] = rows[i];
        const drop = wet < 0 ? -swing * .9 : sag(turn) * ease(H - .2, H - .02, y);
        const run = wet > 0 ? drips(turn, H + sag(turn) - y - drop, r) * wet : 0;
        return [r + run, y + drop, i > 27 ? 1 : clamp(1 - (H - y) / glow) ** 2.2, tint];
    });
}

function flask(R, B, neck) {
    const side = new T.SplineCurve([[0, 0], [R * .86, 0], [R, .03], [R, B * .5], [R * .93, B * .6], [neck * 1.5, B * .74], [neck, B * .82], [neck, B * .95], [neck * 1.22, B * .96], [neck * 1.22, B], [neck * .7, B]].map(([x, y]) => new T.Vector2(x, y))).getPoints(60);
    const wide = (y) => {
        const k = side.findIndex((p, n) => n > 4 && p.y >= y);
        return k < 0 ? neck : Math.max(side[k].x, side[k - 1].x);
    };
    return [new T.LatheGeometry(side, 40), wide];
}

function crust(wide, B, top, seed, tints) {
    const drips = melt(seed, 7 + Math.floor(rand(seed) * 4), B * .12, B * .8, .03, .02, tints);
    return lathe(34, 48, (i, turn) => {
        const y = B * .2 + (B * .82 + .012) * (i / 33) ** .85;
        const down = B + .012 - y;
        const r = wide(Math.min(y, B));
        const tint = tints[0].clone();
        const coat = .02 * (1 - ease(0, B * .3, down)) * (.6 + .4 * Math.sin(turn * 3 + seed) * Math.sin(turn * 5 + seed * 2));
        return [i === 33 ? top : r - .005 + coat + drips(turn, down, r, tint), y, 0, tint];
    });
}

const ramp = paint(4, 64, (g, w, h) => {
    const fade = g.createLinearGradient(0, h, 0, 0);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "#fff");
    g.fillStyle = fade;
    g.fillRect(0, 0, w, h);
});

function timber() {
    const map = paint(768, 768, (g, w, h) => {
        g.fillStyle = "#33251c";
        g.fillRect(0, 0, w, h);
        for (let n = 0; n < 4; n++) {
            g.fillStyle = rand(n + .2) > .5 ? `rgba(255, 196, 130, ${.04 + rand(n + .6) * .08})` : `rgba(0, 0, 0, ${.06 + rand(n + .6) * .12})`;
            g.fillRect(0, n * h / 4, w, h / 4);
        }
        for (let n = 0; n < 700; n++) {
            const y = rand(n + .1) * h;
            const wave = 1 + rand(n + .4) * 12;
            const turns = 1 + Math.floor(rand(n + .9) * 3);
            g.strokeStyle = rand(n + .5) > .42 ? `rgba(14, 8, 5, ${.05 + rand(n + .7) * .2})` : `rgba(206, 164, 124, ${.03 + rand(n + .8) * .09})`;
            g.lineWidth = .6 + rand(n + .3) * 2.4;
            g.beginPath();
            for (let x = 0; x <= w; x += 32) g.lineTo(x, y + Math.sin(x / w * Math.PI * 2 * turns + n) * wave);
            g.stroke();
        }
        g.fillStyle = "rgba(6, 3, 1, .75)";
        for (let n = 0; n < 4; n++) g.fillRect(0, n * h / 4 - 2, w, 4);
    });
    map.wrapS = map.wrapT = T.RepeatWrapping;
    map.repeat.set(3.6, 3.6);
    return map;
}

function sheet(w, d, top, bottom, curl = .05) {
    const shape = new T.BoxGeometry(w, .014, d, 12, 1, 1);
    const spots = shape.attributes.position;
    const edge = solid("#e9e1cf", .9);
    for (let n = 0; n < spots.count; n++) spots.setY(n, spots.getY(n) + curl * (spots.getX(n) / (w / 2)) ** 2);
    shape.computeVertexNormals();
    return cast(new T.Mesh(shape, [edge, edge, top, bottom || edge, edge, edge]));
}

function slipMap(text, fill, ink, w, h, label) {
    return paint(w, h, (g) => {
        g.fillStyle = fill;
        g.fillRect(0, 0, w, h);
        grain(g, w, h);
        g.fillStyle = ink;
        if (label) {
            g.font = caps.replace("$", h * .1);
            g.textBaseline = "top";
            g.fillText(label.toUpperCase(), w * .035, h * .075);
        }
        write(g, text, { font: prose, size: h * (label ? .24 : .3), room: w * .88, tall: h * (label ? .56 : .84), x: w / 2, y: h * (label ? .2 : .08), gap: 1.12, align: "center", middle: true });
    });
}

function stampMap(text, tone) {
    return paint(640, 200, (g, w, h) => {
        g.fillStyle = tone.paper;
        g.fillRect(8, 8, w - 16, h - 16);
        g.strokeStyle = tone.jam;
        g.lineWidth = 14;
        g.strokeRect(15, 15, w - 30, h - 30);
        g.fillStyle = tone.jam;
        write(g, text.toUpperCase(), { font: caps, size: h * .58, room: w - 90, tall: h - 60, x: w / 2, y: 30, align: "center", middle: true });
    });
}

function punch(mesh, k) {
    mesh.visible = k > 0;
    mesh.scale.setScalar(1 + (1 - land(k)) * .9);
    mesh.material.opacity = clamp(k * 5);
}

const sets = {
    shelf({ books }, tone) {
        const scene = base(tone, { reach: 5 });
        const deep = 1.7;
        const sizes = books.map((one) => [one.thick * .4, one.tall / 100 * 3.5]);
        const wide = sizes.reduce((sum, [w]) => sum + w + .03, 0);
        const plank = cast(new T.Mesh(new T.BoxGeometry(wide + .6, .16, deep + .5), solid(tone.type, .7)));
        let x = -wide / 2;
        plank.position.y = -.08;
        scene.add(plank);
        const list = books.map((one, n) => {
            const [w, h] = sizes[n];
            const color = tone.set[n % tone.set.length];
            const item = book({ w, h, d: deep, color, spine: spineMap(one.title, color, dark(color) ? tone.paper : tone.ink, h, w, true) });
            item.userData = { x: x + w / 2, y: h / 2, lean: (rand(n) - .5) * .05 };
            x += w + .03;
            scene.add(item);
            return item;
        });
        return {
            scene, frame: [wide + 1.3, 4.3], at: [.1, 1.75, 0], view: [.36, .26, 1],
            update(t) {
                list.forEach((item, n) => {
                    const k = (t - n * .11) / 1.3;
                    const { x: px, y, lean } = item.userData;
                    const hop = Math.max(0, Math.sin(t * 1.7 - n * .55)) ** 8 * clamp(k - 1);
                    item.visible = k > 0;
                    item.position.set(px, y + (1 - land(k)) * 3 + hop * .26, 0);
                    item.rotation.set(hop * -.07, lean, (1 - out(k * 1.4)) * .3 * (n % 2 ? 1 : -1) + Math.sin(t * .9 + n) * .008);
                });
            },
        };
    },

    heap({ names }, tone) {
        const scene = base(tone, { reach: 5.5 });
        const order = [...names].sort((a, b) => a[1] - b[1]);
        const last = order.length - 1;
        const unit = Math.min(.54, 4.3 / order.length);
        const cloths = [tone.sun, mix(tone.sea, tone.ink, .55), tone.rose, tone.sea, mix(tone.sun, tone.ink, .6), mix(tone.paper, "#fff", .5), mix(tone.rose, tone.ink, .5)].filter((color) => color !== tone.field);
        const flag = tone.field === tone.jam ? tone.sun : tone.jam;
        const tab = new T.MeshStandardMaterial({ color: "#d4d4d4", roughness: .9, map: paint(128, 64, (g, w, h) => {
            g.fillStyle = flag;
            g.fillRect(0, 0, w, h);
            grain(g, w * 3, h * 3);
        }) });
        const puffs = sprites(order.length * 10, `
            uniform vec3 tint;
            varying vec2 vUv;
            varying vec4 vTrait;
            void main() {
                gl_FragColor = vec4(tint, vTrait.x * smoothstep(.5, .1, length(vUv - .5)));
            }`, { tint: { value: new T.Color(mix(tone.field, dark(tone.field) ? tone.paper : tone.ink, .3)) } });
        const spot = new T.Object3D();
        let high = 0;
        const list = order.map(([name, votes], n) => {
            const top = n === last;
            const color = top ? tone.type : cloths[n % cloths.length];
            const ink = dark(color) ? tone.paper : tone.ink;
            const soft = !top && n % 3 === 1;
            const thick = top ? unit * 1.22 : unit * (.76 + rand(n + 1) * .4);
            const long = 3.25 + Math.min(name.length, 24) / 24 * .75;
            const deep = 2.2 + rand(n + 4) * .5;
            const item = book({
                w: thick, h: long, d: deep, color, soft, round: soft ? 0 : .15 + rand(n + 6) * .3,
                spine: spineArt(name, top ? 0 : 1 + n % 3, color, top ? flag : ink, ink, color, long, thick, dark(color)),
                front: top ? coverArt(name, color, flag, long, deep) : null,
            });
            const rig = new T.Group();
            const tabs = Array.from({ length: votes }, (_, k) => {
                const out = (top ? .74 : .62) - (k + rand(n * 9 + k) * .5) * .32 / votes;
                const shape = new T.BoxGeometry(.01, out + .12, .3, 1, 8, 1).translate(0, .06 - out / 2, 0);
                const spots = shape.attributes.position;
                for (let v = 0; v < spots.count; v++) spots.setX(v, spots.getX(v) - (.02 + rand(n * 5 + k) * .03) * clamp(-spots.getY(v) / out) ** 2);
                shape.computeVertexNormals();
                const mesh = cast(new T.Mesh(shape, tab));
                mesh.position.set(((k + .5) / votes - .5) * thick * .6, -long / 2 + .04, deep * (n % 2 ? .12 : .34) - k * .05);
                mesh.rotation.x = (rand(n * 11 + k) - .5) * .16;
                item.add(mesh);
                return mesh;
            });
            item.rotation.z = Math.PI / 2;
            rig.add(item);
            scene.add(rig);
            high += thick;
            return {
                rig, tabs, thick, long, deep, top,
                x: top ? -.12 : (rand(n + 5) - .5) * .56, y: high - thick / 2, z: .3 - deep / 2 - n * .03 + (rand(n + 3) - .5) * .06, yaw: (rand(n + 9) - .5) * .16,
                roll: (rand(n + 12) - .5) * .2, nod: (rand(n + 14) - .5) * .1, spin: (rand(n + 16) - .5) * .9, push: (rand(n + 18) - .5) * .5,
                when: .35 + n * .4 + (top ? .6 : 0),
            };
        });
        scene.add(puffs);
        return {
            scene, frame: [4.8, high + 1.3], at: [.12, high / 2 + .12, .3], view: [.22, .42, 1], deep: .9, lens: 1.3,
            update(t) {
                const end = t - (list[last]?.when ?? 0);
                list.forEach((one, n) => {
                    const { rig, thick, long, deep, top, when, roll, nod } = one;
                    const f = t - when;
                    const g = 22;
                    const v = g * .6 * (top ? .07 : .12);
                    const air = Math.min(f, 0);
                    const hit = Math.max(f, 0);
                    const hop = hit < 2 * v / g ? v * hit - g * hit * hit / 2 : Math.max(0, v * .4 * (hit - 2 * v / g) - g * (hit - 2 * v / g) ** 2 / 2);
                    const tip = roll * (f < 0 ? 1 + air * .5 : Math.exp(-hit * 20) * Math.cos(hit * 24));
                    const dip = nod * (f < 0 ? 1 : Math.exp(-hit * 18) * Math.cos(hit * 21));
                    let [x, y, yaw] = [one.x + air * one.push + .03 * one.push * (1 - Math.exp(-hit * 14)), one.y + g * air * air / 2 + hop + Math.abs(Math.sin(tip)) * long / 2 + Math.abs(Math.sin(dip)) * deep / 2, one.yaw + air * one.spin];
                    for (let m = n + 1; m <= last; m++) {
                        const k = t - list[m].when;
                        const w = .55 ** (m - n - 1) * (m === last ? 1.6 : 1);
                        const left = k > 0 ? Math.exp(-k * 9) : 1;
                        if (k > 0) y -= .03 * w * Math.exp(-k * 11) * Math.sin(k * 30);
                        yaw -= (rand(n * 7 + m) - .5) * .06 * w * left;
                        x -= (rand(n * 5 + m + .5) - .5) * .07 * w * left;
                    }
                    if (end > 0) x += one.y * .012 * Math.exp(-end * 2.2) * Math.sin(end * 7);
                    rig.visible = f > -.6;
                    rig.position.set(x, y, one.z);
                    rig.rotation.set(dip, yaw, tip);
                    one.tabs.forEach((mesh, k) => {
                        let turn = f < 0 ? .35 : .35 * Math.exp(-hit * 4.5) * Math.cos(hit * 19) + Math.sin(t * 1.7 + n + k * 2.1) * .012;
                        for (let m = n + 1; m <= last; m++) if (t > list[m].when) turn += .1 * .7 ** (m - n - 1) * Math.exp(-(t - list[m].when) * 5) * Math.sin((t - list[m].when) * 21 + k);
                        mesh.rotation.z = turn;
                    });
                    for (let k = 0; k < 10; k++) {
                        const part = hit / (.9 + rand(n * 10 + k) * .5);
                        const far = (1 - Math.exp(-hit * 4)) * (.25 + rand(n * 10 + k + .6) * .45);
                        spot.position.set(one.x + (k % 2 ? 1 : -1) * (long / 2 + far), one.y - thick / 2 - .08 + far * .2, one.z + (rand(n * 10 + k + .8) - .6) * deep);
                        spot.scale.setScalar(f > 0 && part < 1 ? (.16 + part * .6) * (n ? top ? 1.5 : .7 : 1.8) : 0);
                        spot.updateMatrix();
                        puffs.setMatrixAt(n * 10 + k, spot.matrix);
                        puffs.userData.setX(n * 10 + k, (n ? top ? .4 : .14 : .5) * (1 - part) ** 1.5 * clamp(hit * 30));
                    }
                });
                puffs.instanceMatrix.needsUpdate = puffs.userData.needsUpdate = true;
            },
        };
    },

    winner({ title, author, fall, seal, scribble, stamp }, tone) {
        const scene = base(tone, { wall: true, reach: 4 });
        const [w, h, d] = [.46, 3.5, 2.35];
        const rig = new T.Group();
        const skin = tone.field === tone.paper ? tone.hue : tone.paper;
        const text = dark(skin) ? tone.paper : tone.ink;
        const front = paint(564, 840, (g, cw, ch) => {
            g.fillStyle = skin;
            g.fillRect(0, 0, cw, ch);
            grain(g, cw, ch);
            g.fillStyle = skin === tone.paper ? tone.hue : tone.paper;
            g.fillRect(0, ch * .84, cw, ch * .16);
            g.fillStyle = text;
            g.fillRect(0, ch * .84 - 5, cw, 10);
            const next = write(g, author, { font: prose, size: ch * .052, room: cw * .82, tall: ch * .08, x: cw * .09, y: ch * .07 });
            write(g, title.toUpperCase(), { font: caps, size: ch * .15, room: cw * .82, tall: ch * .5, x: cw * .09, y: next + ch * .02, gap: .94 });
        });
        const item = book({ w, h, d, color: skin, front, spine: spineMap(title, skin, text, h, w, true) });
        const extra = [];
        item.rotation.y = -Math.PI / 2;
        rig.add(item);
        if (seal) {
            const disc = decal(1.25, 1.25, paint(320, 320, (g, cw) => {
                const ring = `${seal[0]} ✦ ${seal[0]} ✦ `.toUpperCase();
                g.fillStyle = tone.type;
                g.beginPath();
                g.arc(cw / 2, cw / 2, cw / 2 - 2, 0, 7);
                g.fill();
                g.fillStyle = tone.field;
                g.font = caps.replace("$", cw * .1);
                g.textAlign = "center";
                g.textBaseline = "middle";
                [...ring].forEach((char, n) => {
                    g.save();
                    g.translate(cw / 2, cw / 2);
                    g.rotate(n / ring.length * Math.PI * 2);
                    g.fillText(char, 0, -cw * .39);
                    g.restore();
                });
            }));
            const mark = decal(.8, .8, words(seal[1], tone.field, caps, 256, 256, 150));
            disc.position.set(.78, -.72, w / 2 + .012);
            mark.position.set(.82, -.72, w / 2 + .02);
            mark.renderOrder = 1;
            rig.add(disc, mark);
            extra.push((t) => {
                punch(disc, (t - 1.3) / .6);
                punch(mark, (t - 1.3) / .6);
                disc.rotation.z = -t * .35;
            });
            const bits = cast(new T.InstancedMesh(new T.PlaneGeometry(.13, .07), new T.MeshStandardMaterial({ color: "#fff", roughness: .7, side: T.DoubleSide }), 90));
            const spot = new T.Object3D();
            const tints = [tone.hue, tone.ink, tone.sun, tone.paper].filter((color) => color !== tone.field).map((color) => new T.Color(color));
            for (let n = 0; n < 90; n++) bits.setColorAt(n, tints[n % tints.length]);
            scene.add(bits);
            extra.push((t) => {
                for (let n = 0; n < 90; n++) {
                    const fall = (t - 1.2) * (.7 + rand(n) * .7) - rand(n + 1) * 7;
                    spot.position.set((rand(n + 2) - .5) * 5.4 + Math.sin(t * 1.3 + n) * .12, 3.4 - ((fall % 7) + 7) % 7, .15 + rand(n + 3) * 1.5);
                    spot.rotation.set(t * (1 + rand(n + 4) * 2), t * (.6 + rand(n + 5)), n);
                    spot.scale.setScalar(fall > -7 && t > 1.2 ? 1 : 0);
                    spot.updateMatrix();
                    bits.setMatrixAt(n, spot.matrix);
                }
                bits.instanceMatrix.needsUpdate = true;
            });
        }
        if (stamp) {
            const mark = decal(1.9, .6, stampMap(stamp, tone));
            mark.position.set(.1, -.35, w / 2 + .012);
            mark.rotation.z = -.16;
            rig.add(mark);
            extra.push((t) => punch(mark, (t - 1.5) / .6));
        }
        if (scribble) {
            const line = [[20, 70], [70, 10, 120, 150, 60, 170], [0, 190, 10, 90, 110, 60], [210, 30, 190, 170, 120, 220], [50, 270, 30, 200, 80, 130], [130, 60, 180, 60, 170, 160], [160, 260, 60, 290, 40, 230], [20, 170, 150, 110, 185, 250]];
            const board = document.createElement("canvas");
            const g = board.getContext("2d");
            const map = new T.CanvasTexture(board);
            const mark = decal(d * 1.1, h * 1.1, map);
            let drawn = -1;
            board.width = 400;
            board.height = 600;
            map.colorSpace = T.SRGBColorSpace;
            mark.position.z = w / 2 + .012;
            rig.add(mark);
            extra.push((t) => {
                const k = Math.round(sway((t - .9) / 1.7) * 60);
                if (k === drawn) return;
                drawn = k;
                g.clearRect(0, 0, 400, 600);
                g.lineWidth = 11;
                g.lineCap = "round";
                g.strokeStyle = text;
                g.setLineDash([2400 * k / 60, 4000]);
                g.beginPath();
                g.moveTo(line[0][0] * 2, line[0][1] * 2);
                for (const [a, b, c, e, x, y] of line.slice(1)) g.bezierCurveTo(a * 2, b * 2, c * 2, e * 2, x * 2, y * 2);
                g.stroke();
                map.needsUpdate = true;
            });
        }
        scene.add(rig);
        return {
            scene, frame: [3.5, 4.5], at: [0, 0, 0], view: [.1, .05, 1], deep: .55, lens: 3,
            update(t) {
                const k = t / 1.5;
                const tip = fall ? land((t - 1) / 1.3) : 0;
                rig.visible = t > 0;
                const flip = fall ? 0 : sway((t - 4.6) / 1.5) * Math.PI * 2;
                rig.position.set(tip * .12, (1 - land(k)) * 2.2 - tip * .22 + Math.sin(t * 1.1) * .07, .55 + Math.sin(t * .9) * .06);
                rig.rotation.set(Math.sin(t * .7) * .05, .52 - out(k) * .2 + (1 - out(k)) * -2.4 + Math.sin(t * .55) * .2 + flip, tip * -.23 + Math.sin(t * .8) * .02);
                for (const run of extra) run(t);
            },
        };
    },

    notes({ chart, notes, hit }, tone) {
        const scene = base(tone, { reach: 4 });
        const white = new T.Color("#fff");
        const dim = new T.Color(tone.field).lerp(white, dark(tone.field) ? .3 : .5);
        const pop = tone.accent === tone.paper ? tone.type : tone.accent;
        const pale = dark(pop) ? tone.paper : tone.ink;
        if (chart === "rank") {
            const votes = new Map();
            for (const [title, times] of notes) votes.set(title, (votes.get(title) || 0) + times);
            const order = [...votes].sort((a, b) => b[1] - a[1]);
            const most = order[0][1];
            const step = Math.min(.86, 3.6 / most);
            const list = [];
            order.forEach(([title, times], row) => {
                const z = (row - (order.length - 1) / 2) * 1.32;
                const lean = z * .036;
                const label = flat(decal(4.1, .5, words(title, tone.type, prose, 820, 100, 58)), lean, .01, z - .64);
                const total = flat(decal(.5, .5, words(String(times), tone.type, caps, 100, 100, 84)), lean - 2.05 + times * step + .36, .01, z + .2);
                scene.add(label, total);
                list.push([label, row * .2, null], [total, row * .2 + times * .13 + .5, null]);
                for (let k = 0; k < times; k++) {
                    const block = chunk(step - .07, .26, .5, title === hit ? tone.accent : tone.type);
                    block.position.set(lean - 2.05 + step * (k + .5), .13, z + .2);
                    scene.add(block);
                    list.push([block, row * .2 + k * .13 + .3, block.position.y]);
                }
            });
            return {
                scene, frame: [4.9, order.length * 1.06 + .4], at: [0, 0, -.15], view: [0, 1, .7],
                update(t) {
                    for (const [mesh, from, y] of list) {
                        const k = (t - from) / .9;
                        mesh.visible = k > 0;
                        if (y == null) mesh.material.opacity = clamp(k * 1.6);
                        else mesh.position.y = y + (1 - land(k)) * 2.2 + Math.max(0, Math.sin(t * 2.2 - from * 3)) ** 10 * .16 * clamp(k - 1);
                    }
                },
            };
        }
        const cells = notes.flatMap(([title, times]) => Array(times).fill(title));
        if (chart === "units") {
            const cols = 3;
            const rows = Math.ceil(cells.length / cols);
            const list = cells.map((title, n) => {
                const shape = new T.BoxGeometry(1.08, .016, .8, 2, 1, 1);
                const spots = shape.attributes.position;
                for (let k = 0; k < spots.count; k++) spots.setY(k, spots.getY(k) + .22 * (1 - Math.abs(spots.getX(k)) / .54));
                shape.computeVertexNormals();
                const mesh = cast(new T.Mesh(shape, solid(tone.paper, .88)));
                mesh.userData = { x: (n % cols - (cols - 1) / 2) * 1.36 + (rand(n) - .5) * .12, z: (Math.floor(n / cols) - (rows - 1) / 2) * 1.3 + (rand(n + 3) - .5) * .1, turn: (rand(n + 7) - .5) * .5, hit: title === hit };
                scene.add(mesh);
                return mesh;
            });
            return {
                scene, frame: [4.2, rows * 1.02 + .5], at: [0, .1, 0], view: [.14, 1, .74],
                update(t) {
                    list.forEach((mesh, n) => {
                        const { x, z, turn, hit: won } = mesh.userData;
                        const k = (t - n * .07) / 1;
                        const f = sway((t - 2.4) / 1.1);
                        mesh.visible = k > 0;
                        mesh.position.set(x, .01 + (1 - land(k)) * 2.4 + (won ? Math.sin(f * Math.PI) * .9 + f * (.3 + Math.sin(t * 2) * .08) : 0), z);
                        mesh.rotation.set(0, turn + (1 - out(k)) * 2 + (won ? f * Math.PI * 2 + Math.max(t - 3.5, 0) * .7 : 0), Math.sin(t * 1.5 + n * .9) * .07 * clamp(k - 1));
                        mesh.material.color.set(tone.paper).lerp(new T.Color(won ? pop : tone.paper).multiply(won ? white : dim), f);
                    });
                },
            };
        }
        const rows = Math.ceil(cells.length / 2);
        let turn = 0;
        const list = cells.map((title, n) => {
            const won = title === hit;
            const top = new T.MeshStandardMaterial({ map: slipMap(title, tone.paper, tone.ink, 760, 250), roughness: .88 });
            const under = won ? new T.MeshStandardMaterial({ map: slipMap(title, pop, pale, 760, 250), roughness: .88 }) : null;
            const mesh = sheet(1.9, .62, top, under);
            mesh.userData = { x: (n % 2 - .5) * 2.06 + (rand(n) - .5) * .1, z: (Math.floor(n / 2) - (rows - 1) / 2) * .84 + (rand(n + 3) - .5) * .08, turn: (rand(n + 7) - .5) * .2, won, order: won ? turn++ : 0 };
            scene.add(mesh);
            return mesh;
        });
        return {
            scene, frame: [4.4, rows * .74 + .5], at: [0, 0, 0], view: [.1, 1, .7],
            update(t) {
                list.forEach((mesh, n) => {
                    const { x, z, turn: yaw, won, order } = mesh.userData;
                    const k = (t - n * .1) / 1.1;
                    const f = won ? sway((t - 2.4 - order * .14) / .9) : clamp((t - 2.4) / .9);
                    mesh.visible = k > 0;
                    mesh.position.set(x, .03 + (1 - land(k)) * 2.6 + (won ? Math.sin(f * Math.PI) * .55 + f * (.08 + Math.sin(t * 1.6 + n) * .03) : 0) + (Math.sin(t * 1.2 + n * 1.7) + 1) * .012, z);
                    mesh.rotation.set(won ? f * Math.PI : 0, yaw + (1 - out(k)) * 1.4, Math.sin(t * 1.3 + n * 1.7) * .03 * clamp(k - 1));
                    if (!won) mesh.material[2].color.copy(white).lerp(dim, f);
                });
            },
        };
    },

    slips({ slip, label, stamp, pools, years, words: said }, tone) {
        const scene = base(tone, { wall: true, reach: 4 });
        const rig = new T.Group();
        const paper = sheet(3.5, 1.2, new T.MeshStandardMaterial({ map: slipMap(slip, tone.paper, tone.ink, 1050, 360, label), roughness: .88 }), null, .09);
        const mark = decal(1.75, .55, stampMap(stamp, tone));
        const high = pools ? 1.25 : said ? 2.2 : 0;
        const list = [];
        const speak = said ? chat(scene, said, tone, { step: .66, mid: -.75, from: 2.6, gap: .75 }) : null;
        paper.rotation.x = Math.PI / 2;
        mark.position.set(1.05, -.7, .12);
        mark.rotation.z = .12;
        rig.add(paper, mark);
        scene.add(rig);
        if (pools) {
            const last = pools[pools.length - 1][0];
            const spots = pools.map(([day]) => -1.7 + day / last * 3.4);
            const rail = cast(new T.Mesh(new T.BoxGeometry(3.9, .06, .5), solid(tone.type, .6)));
            for (let n = spots.length - 2; n >= 0; n--) spots[n] = Math.min(spots[n], spots[n + 1] - .38);
            rail.position.set(0, -1.63, .25);
            scene.add(rail);
            pools.forEach(([, times], n) => {
                for (let k = 0; k < times; k++) {
                    const cube = chunk(.32, .32, .32, n === pools.length - 1 ? tone.accent : tone.type);
                    cube.position.set(spots[n], -1.44 + k * .35, .25);
                    cube.rotation.y = (rand(n * 3 + k) - .5) * .3;
                    scene.add(cube);
                    list.push([cube, .6 + n * .28 + k * .12, cube.position.y]);
                }
            });
            for (const [day, text] of years) {
                const tick = decal(1, .2, words(text, tone.type, caps, 450, 90, 76));
                tick.position.set(-1.7 + day / last * 3.4 + .34, -1.84, .02);
                scene.add(tick);
                list.push([tick, .4, null]);
            }
        }
        return {
            scene, frame: pools ? [4.3, 4.4] : said ? [4.3, 5.5] : [4.3, 2.4], at: [0, pools ? -.15 : said ? .25 : -.1, 0], view: [.12, .04, 1], deep: .45,
            update(t) {
                const k = t / 1.4;
                rig.visible = t > 0;
                rig.position.set(0, high + (1 - land(k)) * 1.6, .5 + Math.sin(t * .8) * .05);
                rig.rotation.set((1 - out(k)) * -1.3 + Math.sin(t * .6) * .04, Math.sin(t * .5) * .12, -.04);
                punch(mark, (t - (pools ? 3.4 : 1.6)) / .6);
                speak?.(t);
                for (const [mesh, from, y] of list) {
                    const f = (t - from) / .9;
                    mesh.visible = f > 0;
                    if (y == null) mesh.material.opacity = clamp(f * 1.6);
                    else mesh.position.y = y + (1 - land(f)) * 2.4 + Math.max(0, Math.sin(t * 2.4 - from * 2.2)) ** 10 * .2 * clamp(f - 1);
                }
            },
        };
    },

    field({ total }, tone) {
        const scene = base(tone, { reach: 4 });
        const map = paint(128, 84, (g, w, h) => {
            g.fillStyle = "#fff";
            g.fillRect(0, 0, w, h);
            g.fillStyle = "rgba(20, 20, 20, .5)";
            [[.16, .7], [.38, .56], [.6, .64]].forEach(([y, part]) => g.fillRect(w * .12, h * y, w * part, h * .09));
        });
        const edge = solid("#fff", .9);
        const mesh = cast(new T.InstancedMesh(new T.BoxGeometry(.36, .016, .24), [edge, edge, new T.MeshStandardMaterial({ map, roughness: .9 }), edge, edge, edge], total));
        const spot = new T.Object3D();
        const tints = [tone.paper, tone.paper, tone.paper, tone.accent].map((color) => new T.Color(color));
        for (let n = 0; n < total; n++) mesh.setColorAt(n, tints[Math.floor(rand(n + .5) * tints.length)]);
        scene.add(mesh);
        return {
            scene, frame: [4.1, 3.1], at: [0, 0, 0], view: [.12, 1, .82], lens: 3.5,
            update(t) {
                for (let n = 0; n < total; n++) {
                    const k = (t - n / total * 2.6) / 1.2;
                    const reach = Math.sqrt((n + .5) / total) * 1.9;
                    const turn = n * 2.39996;
                    const puff = Math.max(0, Math.sin(t * 1.9 - reach * 2.8)) ** 8 * clamp(k - 1);
                    spot.position.set(Math.cos(turn) * reach, .012 + n / total * .1 + (1 - out(k)) * (3 + rand(n) * 2) + puff * .22, Math.sin(turn) * reach * .78);
                    spot.rotation.set((1 - out(k)) * (rand(n + 1) * 6 - 3) + puff * (rand(n + 4) - .5), rand(n + 2) * 6.28 + (1 - out(k)) * 3, (1 - out(k)) * (rand(n + 3) * 4 - 2) + puff * (rand(n + 5) - .5));
                    spot.scale.setScalar(k > 0 ? 1 : 0);
                    spot.updateMatrix();
                    mesh.setMatrixAt(n, spot.matrix);
                }
                mesh.instanceMatrix.needsUpdate = true;
            },
        };
    },

    dial({ hours }, tone) {
        const scene = base(tone, { reach: 4 });
        const top = Math.max(...hours);
        const at = (hour, reach) => [Math.sin(hour / 12 * Math.PI) * reach, -Math.cos(hour / 12 * Math.PI) * reach];
        const face = flat(new T.Mesh(new T.RingGeometry(1.02, 1.07, 96), solid(tone.type, .7)), 0, .006, 0);
        const list = hours.map((value, hour) => {
            const tall = .05 + 2.3 * value / top;
            const bar = chunk(.2, 1, .42, value === top ? tone.accent : tone.type);
            const [x, z] = at(hour, 1.42);
            bar.position.set(x, 0, z);
            bar.rotation.y = -hour / 12 * Math.PI;
            bar.userData = tall;
            scene.add(bar);
            return bar;
        });
        const marks = [0, 6, 12, 18].map((hour) => flat(decal(.5, .5, words(String(hour), tone.type, caps, 100, 100, 64)), at(hour, .7)[0] + .06, .008, at(hour, .7)[1]));
        const peak = new T.Sprite(new T.SpriteMaterial({ map: words(String(top), tone.type, caps, 128, 100, 84), transparent: true, alphaTest: .3 }));
        const [px, pz] = at(hours.indexOf(top), 1.42);
        peak.position.set(px + .1, 2.72, pz);
        peak.scale.set(.62, .48, 1);
        const hand = chunk(.07, .07, 1, tone.accent);
        const hub = cast(new T.Mesh(new T.CylinderGeometry(.1, .1, .12, 24), solid(tone.accent, .4)));
        const arm = new T.Group();
        hand.position.set(0, .08, -.5);
        hub.position.y = .06;
        arm.add(hand, hub);
        scene.add(face, peak, arm, ...marks);
        return {
            scene, frame: [3.9, 4.9], at: [0, 1, 0], view: [.16, .72, 1], lens: 2,
            update(t) {
                const sweep = Math.max(t - 1.2, 0) * .9;
                arm.visible = t > 1.2;
                arm.rotation.y = -sweep;
                arm.scale.setScalar(out((t - 1.2) / .8) || .001);
                list.forEach((bar, hour) => {
                    const near = Math.max(0, Math.cos(sweep - hour / 12 * Math.PI)) ** 30;
                    const tall = Math.max(bar.userData * out((t - hour * .06) / 1.2) * (1 + Math.sin(t * 2.4 + hour * .7) * .03) + near * .22 * clamp(t - 1.4), .001);
                    bar.scale.y = tall;
                    bar.position.y = tall / 2;
                });
                for (const mark of [...marks, peak]) mark.material.opacity = clamp((t - 1.7) / .7);
            },
        };
    },

    year({ meets, gap }, tone) {
        const scene = base(tone, { reach: 5 });
        const days = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        const total = 365;
        const mesh = cast(new T.InstancedMesh(new T.BoxGeometry(.25, 1, .15), solid("#fff", .55), total));
        const spot = new T.Object3D();
        const calm = new T.Color(tone.field).lerp(new T.Color(tone.type), .3);
        const cells = [];
        days.forEach((count, month) => {
            for (let k = 0; k < count; k++) {
                const day = cells.length + 1;
                const kind = meets.includes(day) ? 2 : day > gap[0] && day < gap[1] ? 1 : 0;
                mesh.setColorAt(cells.length, kind === 2 ? new T.Color(tone.type) : kind === 1 ? new T.Color(tone.accent) : calm);
                cells.push({ x: (month - 5.5) * .31, z: (k - 15) * .19, tall: [.035, .12, .62][kind], kind, day });
            }
        });
        const head = flat(decal(3.72, .24, paint(744, 48, (g) => {
            g.fillStyle = tone.type;
            g.font = caps.replace("$", 34);
            g.textAlign = "center";
            g.textBaseline = "middle";
            [..."ЯФМАМИИАСОНД"].forEach((char, n) => g.fillText(char, 31 + n * 62, 26));
        })), 0, .008, -3.12);
        scene.add(mesh, head);
        return {
            scene, frame: [4.7, 4.6], at: [0, .1, 0], view: [.16, .8, 1], lens: 1.4,
            update(t) {
                cells.forEach(({ x, z, tall, kind, day }, n) => {
                    const k = out((t - day * .004) / .8);
                    const lift = kind ? out((t - (kind === 2 ? 1.3 : 2.1) - (kind === 2 ? meets.indexOf(day) * .09 : (day - gap[0]) * .012)) / .9) : 1;
                    const high = Math.max(k * (.035 + (tall - .035) * lift) + Math.max(0, Math.sin(t * 1.6 - day * .03)) ** 14 * .14 * clamp(t - 2.4), .0001);
                    spot.position.set(x, high / 2, z);
                    spot.scale.set(1, high, 1);
                    spot.updateMatrix();
                    mesh.setMatrixAt(n, spot.matrix);
                });
                mesh.instanceMatrix.needsUpdate = true;
                head.material.opacity = clamp(t / .8);
            },
        };
    },

    ring({ count, title, author, shelf = [], wide, tell }, tone) {
        const scene = new T.Scene();
        const key = new T.SpotLight(0xffb878, 0, 0, 1.12, .9, 1.6);
        const fade = paint(256, 256, (g) => {
            const disc = g.createRadialGradient(128, 128, 0, 128, 128, 128);
            disc.addColorStop(0, "#fff");
            disc.addColorStop(.36, "#fff");
            disc.addColorStop(.62, "#000");
            g.fillStyle = disc;
            g.fillRect(0, 0, 256, 256);
        });
        const wood = timber();
        const table = flat(new T.Mesh(new T.CircleGeometry(7, 72), new T.MeshStandardMaterial({ map: wood, bumpMap: wood, bumpScale: .4, roughness: .34, alphaMap: fade, transparent: true })), 0, 0, 0);
        const soot = paint(128, 128, (g) => {
            const blob = g.createRadialGradient(64, 64, 0, 64, 64, 64);
            blob.addColorStop(0, "rgba(0, 0, 0, .78)");
            blob.addColorStop(.45, "rgba(0, 0, 0, .5)");
            blob.addColorStop(1, "rgba(0, 0, 0, 0)");
            g.fillStyle = blob;
            g.fillRect(0, 0, 128, 128);
        });
        const shade = (w, d, x, z) => {
            const mesh = flat(new T.Mesh(new T.PlaneGeometry(w, d), new T.MeshBasicMaterial({ map: soot, transparent: true, depthWrite: false })), x, .003, z);
            scene.add(mesh);
            return mesh;
        };
        const cream = new T.Color("#f3e3c0");
        const dyes = [cream, new T.Color(tone.jam).lerp(new T.Color("#b3261c"), .45), cream, new T.Color(tone.rose), cream, new T.Color(tone.sun).lerp(cream, .3)];
        const glass = ["#0d2418", "#2b1407", "#0d2418", "#101820"].map((color) => new T.MeshPhysicalMaterial({ color, roughness: .1, clearcoat: 1, clearcoatRoughness: .06 }));
        const scab = new T.MeshStandardMaterial({ vertexColors: true, roughness: .46 });
        const char = new T.MeshBasicMaterial({ color: "#1c0f08" });
        const skin = tone.paper;
        const ink = tone.ink;
        const tome = book({
            w: .17, h: 1.24, d: .88, color: skin, round: .7,
            spine: spineMap(title, skin, ink, 1.24, .17, true),
            front: paint(440, 620, (g, cw, ch) => {
                g.fillStyle = skin;
                g.fillRect(0, 0, cw, ch);
                grain(g, cw, ch);
                g.fillStyle = tone.sun;
                g.fillRect(0, ch * .83, cw, ch * .17);
                g.fillStyle = ink;
                g.fillRect(0, ch * .83 - 4, cw, 8);
                const next = author ? write(g, author, { font: prose, size: ch * .06, room: cw * .8, tall: ch * .09, x: cw * .1, y: ch * .07 }) : ch * .08;
                write(g, title.toUpperCase(), { font: caps, size: ch * .17, room: cw * .8, tall: ch * .56, x: cw * .1, y: next + ch * .02, gap: .95 });
            }),
        });
        const lay = new T.Group();
        shelf.forEach((name, n) => {
            const color = [mix(tone.sun, tone.ink, .35), mix(tone.sea, tone.ink, .5)][n % 2];
            const [w, h, d] = [.22 - n * .04, 1.02 - n * .1, .8 - n * .06];
            const item = book({ w, h, d, color, spine: spineMap(name, color, tone.paper, h, w, true) });
            item.rotation.set(0, n ? -.3 : .2, -Math.PI / 2);
            item.position.set(n ? .1 : -.06, n ? .22 + w / 2 : .11, -.78);
            scene.add(item);
        });
        const flames = sprites(count, `
            uniform float time;
            varying vec2 vUv;
            varying vec4 vTrait;
            float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float noise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                f = f * f * (3. - 2. * f);
                return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + vec2(1., 1.)), f.x), f.y);
            }
            void main() {
                float seed = vTrait.x;
                float tall = vTrait.y * (.86 + .3 * noise(vec2(time * 2.6, seed * 9.)));
                float y = vUv.y * 2.3 / max(tall, .001);
                float wob = (noise(vec2(time * 4. + seed * 7., y * 1.7 - time * 3.5)) - .5) * .2;
                float x = (vUv.x - .5) * 1.15 - (vTrait.z * .3 + wob) * y * y;
                float d = abs(x) / max(.42 * pow(clamp(y, 0., 1.), .45) * clamp(1. - y, 0., 1.), .0001);
                float core = exp(-d * d * 2.4);
                vec3 tint = mix(vec3(1., .34, .04) * 1.7, vec3(1., .72, .34) * 3.6, core * smoothstep(.1, .42, y) * (1. - .8 * smoothstep(.4, .95, y)));
                tint = mix(tint, vec3(.08, .22, 1.) * 1.2, (1. - smoothstep(.02, .3, y)) * (.25 + .75 * smoothstep(.2, .95, d)));
                float hole = (1. - smoothstep(.04, .42, y)) * (1. - smoothstep(.1, .8, d));
                float veil = (1. - smoothstep(.8, 1., d)) * (1. - .55 * hole) * (1. - .5 * smoothstep(.7, 1., y)) * smoothstep(0., .04, y) * step(y, .995);
                float haze = exp(-(x * x * 10. + (y - .5) * (y - .5) * 2.4)) * .04 * vTrait.y * smoothstep(.5, .25, abs(vUv.x - .5)) * smoothstep(1., .7, vUv.y);
                gl_FragColor = vec4(tint * (1. - .75 * hole) * veil * vTrait.w + vec3(1., .5, .16) * haze * vTrait.w, veil + haze * .2);
            }`, { time: { value: 0 } }, { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneMinusSrcAlphaFactor });
        const spot = new T.Object3D();
        const rest = new T.Vector3(0, 2.6, .9);
        const span = wide ? [1.95, 1.04] : [1.36, 1.36];
        const path = [0];
        for (let k = 1; k <= 360; k++) path.push(path[k - 1] + Math.hypot(Math.cos(k / 180 * Math.PI) * span[0], Math.sin(k / 180 * Math.PI) * span[1]));
        const round = (part) => path.findIndex((far) => far >= part * path[360]) / 180 * Math.PI;
        const mid = new T.Vector3();
        let dust = null;
        const list = Array.from({ length: count }, (_, n) => {
            const turn = round((n + .5) / count) + (rand(n + 31) - .5) * .08;
            const back = (1 - Math.cos(turn)) / 2;
            const reach = 1 + (rand(n + 11) - .5) * .08;
            const rig = new T.Group();
            const tint = dyes[n % dyes.length];
            const wax = new T.MeshStandardMaterial({ vertexColors: true, roughness: .4, emissive: 0xff6a1c, emissiveMap: ramp, emissiveIntensity: 0 });
            const lamp = new T.PointLight(0xffa85e, 0, 0, 2);
            let [foot, top, size] = [0, 0, 1];
            if (back > .62 || (back > .3 && n % 2)) {
                const B = (back > .62 ? .6 : .44) + rand(n + 3) * .16;
                const R = .105 + rand(n + 5) * .035;
                const thin = .04 + rand(n + 7) * .012;
                const tall = (back > .62 ? .34 : .24) + rand(n + 9) * .2;
                const [form, wide] = flask(R, B, thin + .012);
                const stick = cast(new T.Mesh(pillar(thin, tall, n * 3.7 + 1, tint), wax));
                stick.position.y = B - .03;
                rig.add(cast(new T.Mesh(form, glass[n % glass.length])), cast(new T.Mesh(crust(wide, B, thin, n * 5.3 + 2, [tint, dyes[(n + 1) % dyes.length], dyes[(n + 3) % dyes.length]]), scab)), stick);
                [foot, top, size] = [R, B - .03 + tall - thin * .45, .82];
            } else {
                const R = .085 + rand(n + 5) * .055 + (1 - back) * .02;
                const tall = .2 + back * .5 + rand(n + 9) * .14;
                rig.add(cast(new T.Mesh(pillar(R, tall, n * 3.7 + 1, tint), wax)));
                [foot, top, size] = [R, tall - Math.min(.045, R * .45), .9 + R * 1.6];
            }
            const wick = new T.Mesh(new T.CylinderGeometry(.008, .012, .09, 6), char);
            wick.position.y = top + .03;
            wick.rotation.z = (rand(n + 13) - .5) * .5;
            rig.add(wick);
            rig.position.set(Math.sin(turn) * reach * span[0], 0, Math.cos(turn) * reach * span[1]);
            if (back > .9) rig.position.x = Math.sign(rig.position.x) * Math.max(Math.abs(rig.position.x), wide ? .7 : .52);
            rig.rotation.y = rand(n + 17) * 6.28;
            lamp.position.set(rig.position.x, top + .28, rig.position.z);
            scene.add(rig, lamp);
            shade(foot * 5.2, foot * 5.2, rig.position.x, rig.position.z);
            return { wax, lamp, size, top: top + .035, x: rig.position.x, z: rig.position.z, from: n < count - 1 ? .25 + n * .23 : .25 + (count - 2) * .23 + .62 };
        });
        scene.userData = { wall: false, power: .07 };
        key.castShadow = true;
        key.shadow.mapSize.set(1024, 1024);
        key.shadow.radius = 7;
        key.shadow.blurSamples = 14;
        key.shadow.bias = -.0008;
        Object.assign(key.shadow.camera, { near: .3, far: 9 });
        table.receiveShadow = true;
        table.renderOrder = -1;
        table.rotation.z = 1.36;
        flames.renderOrder = 2;
        tome.rotation.y = -Math.PI / 2;
        tome.position.y = .62;
        lay.add(tome);
        lay.position.set(0, .04, .14);
        lay.rotation.set(-.5, .3, 0);
        lay.scale.setScalar(wide ? 1.06 : 1);
        shade(1.9, 1.7, 0, -.3);
        scene.add(table, lay, flames, key, key.target, new T.HemisphereLight(new T.Color(tone.field).lerp(new T.Color("#8f8ad8"), .5), new T.Color(tone.field), .35));
        return {
            scene, frame: wide ? [Math.max(4.6 / wide, 2.4), 2] : [3, 3.1], at: [0, wide ? .56 : .45, 0], view: [0, wide ? .36 : .62, 1], lens: 1.1,
            update(t) {
                const full = t - (list[count - 1]?.from ?? 0);
                const wind = (drift(t * .33, 5) - .5) * 1.5;
                const swell = 1 + (full > 0 ? .3 * Math.exp(-full * 1.1) : 0);
                let [sum, lit] = [0, 0];
                mid.set(0, 0, 0);
                list.forEach((one, n) => {
                    const s = t < one.from ? 0 : land((t - one.from) / .8);
                    const flick = (1 + (drift(t * 7 + n * 31.7, n) - .5) * .26 + (drift(t * 19 + n * 17.3, n + 40) - .5) * .1) * swell;
                    const lean = wind * .5 * (.4 + drift(t * 1.1 + n * .6, n + 80)) + (drift(t * 2.6, n + 120) - .5) * .3;
                    one.lamp.intensity = s * flick * one.size * .56;
                    one.wax.emissiveIntensity = s * flick * .5;
                    spot.position.set(one.x, one.top, one.z);
                    spot.scale.set(.3 * one.size, .62 * one.size, 1);
                    spot.updateMatrix();
                    flames.setMatrixAt(n, spot.matrix);
                    flames.userData.setXYZW(n, n + 1, s, lean, flick);
                    sum += s;
                    lit += t >= one.from;
                    mid.x += one.x * s;
                    mid.y += (one.top + .8) * s;
                    mid.z += one.z * s;
                });
                flames.instanceMatrix.needsUpdate = flames.userData.needsUpdate = true;
                flames.material.uniforms.time.value = t;
                key.position.copy(mid.divideScalar(sum || 1)).lerp(rest, sway(sum / count)).add(spot.position.set(drift(t * 5, 1) - .5, 0, drift(t * 5, 2) - .5).multiplyScalar(.08));
                key.intensity = sum / count * 9 * swell * (.94 + drift(t * 6, 3) * .12);
                dust ||= scene.children.find((one) => one.isPoints);
                if (dust) Object.assign(dust.material, { blending: T.AdditiveBlending, opacity: .5 * sum / count }).color.set("#ff9a42");
                tell?.(lit);
            },
        };
    },

    plate({ dish }, tone) {
        const scene = base(tone, { reach: 4 });
        const rig = new T.Group();
        const glaze = paint(16, 256, (g, w, h) => {
            g.fillStyle = tone.paper;
            g.fillRect(0, 0, w, h);
            g.fillStyle = tone.hue;
            g.fillRect(0, h * .29, w, h * .06);
        });
        const side = [[0, 0], [.75, 0], [1.04, .04], [1.5, .21], [1.57, .24], [1.55, .27], [1.08, .1], [1, .058], [0, .055]].map(([x, y]) => new T.Vector2(x, y));
        const body = cast(new T.Mesh(new T.LatheGeometry(side, 96), new T.MeshPhysicalMaterial({ map: glaze, roughness: .22, clearcoat: 1, clearcoatRoughness: .08, side: T.DoubleSide })));
        const name = flat(decal(1.84, 1.84, paint(640, 640, (g, w) => {
            g.fillStyle = tone.ink;
            write(g, dish, { font: prose, size: w * .2, room: w * .97, tall: w * .74, x: w / 2, y: w * .13, gap: 1.08, align: "center", middle: true });
        })), 0, .064, 0);
        const steel = new T.MeshStandardMaterial({ color: "#dcdcdc", metalness: 1, roughness: .2 });
        const bevel = { depth: .03, bevelEnabled: true, bevelThickness: .012, bevelSize: .012, bevelSegments: 3, curveSegments: 16 };
        const [fork, knife] = cutlery();
        const tools = [[fork, -1.8], [knife, 1.8]].map(([shape, x]) => {
            const mesh = cast(new T.Mesh(new T.ExtrudeGeometry(shape, bevel), steel));
            mesh.rotation.x = -Math.PI / 2;
            mesh.userData = x;
            scene.add(mesh);
            return mesh;
        });
        rig.add(body, name);
        scene.add(rig);
        return {
            scene, frame: [3.75, 3], at: [0, 0, .05], view: [.08, 1, .58],
            update(t) {
                const k = t / 1.6;
                rig.visible = t > 0;
                rig.position.y = (1 - land(k)) * 1.8 + (Math.sin(t * 1.2) + 1) * .03;
                rig.rotation.set(Math.sin(t * .9) * .04 * clamp(k - 1), (1 - out(k)) * -2.6, Math.cos(t * .9) * .04 * clamp(k - 1));
                rig.scale.setScalar(.6 + out(k) * .4);
                tools.forEach((mesh, n) => {
                    const f = out((t - .6 - n * .15) / 1.1);
                    mesh.visible = t > .6 + n * .15;
                    mesh.position.set(mesh.userData * (1 + (1 - f) * .9), .02 + (Math.sin(t * 1.4 + n * 2) + 1) * .025, 0);
                    mesh.rotation.z = (1 - f) * (n ? -.7 : .7) + Math.sin(t * 1.1 + n) * .03;
                });
            },
        };
    },
};

function chat(scene, said, tone, { step, mid = 0, from = 0, gap = .3 }) {
    const probe = document.createElement("canvas").getContext("2d");
    const lead = Array.isArray(said[0]) ? said[0][0] : null;
    probe.font = plain.replace("$", 100);
    const list = said.map((one, n) => {
        const [who, word] = Array.isArray(one) ? one : [null, one];
        const right = who ? who !== lead : n % 2;
        const color = right ? tone.type : tone.accent;
        const h = step * .7;
        const w = Math.min(.7 + probe.measureText(word).width / 100 * h * .6, 3.5);
        const rig = new T.Group();
        const body = cast(new T.Mesh(new T.ExtrudeGeometry(bubble(w, h, right), { depth: .1, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 4, curveSegments: 10 }), new T.MeshPhysicalMaterial({ color, roughness: .4, clearcoat: .6, clearcoatRoughness: .3 })));
        const text = decal(w - .3, h * .74, paint(Math.round((w - .3) * 240), Math.round(h * .74 * 240), (g, cw, ch) => {
            g.fillStyle = dark(color) ? tone.paper : tone.ink;
            write(g, word, { font: plain, size: ch * .56, room: cw, tall: ch * .9, x: cw / 2, align: "center", middle: true });
        }));
        text.position.z = .142;
        rig.add(body, text);
        rig.userData = { x: (right ? 1 : -1) * (2 - w / 2), y: mid + ((said.length - 1) / 2 - n) * step, turn: (rand(n) - .5) * .2 };
        scene.add(rig);
        return rig;
    });
    return (t) => {
        list.forEach((rig, n) => {
            const { x, y, turn } = rig.userData;
            const k = land((t - from - n * gap) / .9);
            const say = Math.max(0, 1 - Math.abs((((t - from) * .85) % (said.length + 1.5)) - n) * 1.5) * clamp(t - from - said.length * gap - .6);
            rig.visible = t > from + n * gap;
            rig.scale.setScalar(Math.max(k * (1 + Math.sin(say * Math.PI) * .1), .001));
            rig.position.set(x, y + Math.sin(t * 1.1 + n * 1.7) * .035, .32 + (n % 3) * .12);
            rig.rotation.set(0, turn + Math.sin(t * .7 + n) * .08, (rand(n + 4) - .5) * .08);
        });
    };
}

sets.talk = ({ words: said }, tone) => {
    const scene = base(tone, { wall: true, reach: 4.5 });
    const step = Math.min(.86, 4.9 / said.length);
    return { scene, frame: [4.3, said.length * step + .3], at: [0, -.1, 0], view: [.1, .04, 1], deep: .44, update: chat(scene, said, tone, { step }) };
};

sets.card = ({ label, title, books, stamps = {}, totals }, tone) => {
    const scene = base(tone, { wall: true, reach: 4.5 });
    const rig = new T.Group();
    const [w, h, cw, ch] = [3.3, 4.7, 660, 940];
    const row = (ch - 176 - 170) / books.length;
    const paper = sheet(w, h, new T.MeshStandardMaterial({
        roughness: .88,
        map: paint(cw, ch, (g) => {
            g.fillStyle = tone.paper;
            g.fillRect(0, 0, cw, ch);
            grain(g, cw, ch);
            g.fillStyle = tone.ink;
            write(g, label, { font: prose, size: 27, room: cw - 80, tall: 34, x: 40, y: 30 });
            write(g, title.toUpperCase(), { font: caps, size: 70, room: cw - 80, tall: 76, x: 40, y: 64 });
            g.fillRect(40, 150, cw - 80, 6);
            books.forEach((book, n) => {
                const y = 176 + n * row;
                const room = cw - 124 - (stamps[book.title] ? 200 : 0);
                let line = `${book.author}. ${book.title}`;
                g.font = caps.replace("$", 25);
                g.textBaseline = "middle";
                g.textAlign = "left";
                g.save();
                g.translate(40, 0);
                g.scale(.8, 1);
                g.fillText(String(n + 1), 0, y + row / 2);
                g.restore();
                g.font = plain.replace("$", 25);
                while (g.measureText(line).width > room) line = `${line.slice(0, -2)}…`;
                g.fillText(line, 84, y + row / 2);
                g.globalAlpha = .3;
                g.fillRect(40, y + row - 1, cw - 80, 2);
                g.globalAlpha = 1;
            });
            totals.forEach(([name, value], n) => {
                const x = 40 + n * (cw - 80) / totals.length;
                write(g, name, { font: prose, size: 24, room: 180, tall: 30, x, y: ch - 150 });
                write(g, value, { font: caps, size: 86, room: 240, tall: 90, x, y: ch - 122 });
            });
        }),
    }), null, .05);
    const marks = books.flatMap((book, n) => {
        if (!stamps[book.title]) return [];
        const mark = decal(.98, .31, stampMap(stamps[book.title], tone));
        mark.position.set(w / 2 - .66, h / 2 - (176 + (n + .5) * row) / ch * h, .09);
        mark.rotation.z = .09;
        rig.add(mark);
        return [mark];
    });
    paper.rotation.x = Math.PI / 2;
    rig.add(paper);
    scene.add(rig);
    return {
        scene, frame: [3.7, 5], at: [0, 0, 0], view: [.1, .03, 1], deep: .4,
        update(t) {
            const k = t / 1.5;
            rig.visible = t > 0;
            rig.position.set(0, (1 - land(k)) * 1.4, .4 + Math.sin(t * .8) * .04);
            rig.rotation.set(Math.sin(t * .6) * .03, (1 - out(k)) * -1.5 + Math.sin(t * .5) * .09, -.025);
            marks.forEach((mark, n) => punch(mark, (t - 3 - n * .5) / .6));
        },
    };
};

sets.receipt = ({ books, time }, tone) => {
    const scene = base(tone, { wall: true, reach: 5 });
    const rows = books.filter((book) => book.dishes).flatMap((book) => [[book.title, true], ...book.dishes.map((dish) => [dish, false])]);
    const cw = 600;
    const probe = document.createElement("canvas").getContext("2d");
    const plan = rows.map(([text, head]) => {
        probe.font = (head ? caps : plain).replace("$", head ? 40 : 31);
        const list = head ? [text.toUpperCase()] : wrap(probe, text, cw - 90);
        return { list, head, tall: head ? 86 : list.length * 37 + 22 };
    });
    const ch = plan.reduce((sum, one) => sum + one.tall, 70);
    const [w, r, top, far] = [3, .17, 1.8, .45];
    const long = w * ch / cw;
    const arc = Math.PI * r;
    const spots = [];
    const marks = [];
    const sides = [];
    const steps = [...Array.from({ length: 13 }, (_, n) => n / 12 * arc), ...Array.from({ length: 12 }, (_, n) => arc + (n + 1) / 12 * top * 2), ...Array.from({ length: 12 }, (_, n) => arc + top * 2 + (n + 1) / 12 * arc)];
    steps.forEach((s, n) => {
        const turn = s < arc ? Math.PI + s / r : (s - arc - top * 2) / r;
        const [y, z] = s < arc ? [-top + r * Math.sin(turn), far + r * Math.cos(turn)] : s <= arc + top * 2 ? [-top + s - arc, far + r] : [top + r * Math.sin(turn), far + r * Math.cos(turn)];
        spots.push(-w / 2, y, z, w / 2, y, z);
        marks.push(0, s / long, 1, s / long);
        if (n) sides.push(n * 2 - 2, n * 2 - 1, n * 2, n * 2 - 1, n * 2 + 1, n * 2);
    });
    const strip = new T.BufferGeometry();
    strip.setAttribute("position", new T.Float32BufferAttribute(spots, 3));
    strip.setAttribute("uv", new T.Float32BufferAttribute(marks, 2));
    strip.setIndex(sides);
    strip.computeVertexNormals();
    const sheetMap = paint(cw, ch, (g) => {
            let y = 36;
        g.fillStyle = tone.paper;
        g.fillRect(0, 0, cw, ch);
        grain(g, cw, ch);
        g.fillStyle = tone.ink;
        g.textBaseline = "top";
        for (const { list, head, tall } of plan) {
            if (head) {
                g.save();
                g.translate(44, 0);
                g.font = caps.replace("$", 40);
                g.scale(Math.min(.74, (cw - 88) / g.measureText(list[0]).width), 1);
                g.fillText(list[0], 0, y + 28);
                g.restore();
                g.fillRect(44, y + 74, cw - 88, 5);
            } else {
                g.font = plain.replace("$", 31);
                list.forEach((line, n) => g.fillText(line, 44, y + 12 + n * 37));
                g.globalAlpha = .3;
                for (let x = 44; x < cw - 44; x += 14) g.fillRect(x, y + tall - 2, 8, 2);
                g.globalAlpha = 1;
            }
            y += tall;
        }
        g.fillStyle = tone.paper;
        g.fillRect(0, 0, cw, 3);
        g.fillRect(0, ch - 3, cw, 3);
    });
    const paper = cast(new T.Mesh(strip, new T.MeshStandardMaterial({ map: sheetMap, roughness: .88, side: T.DoubleSide })));
    const rig = new T.Group();
    for (const y of [-top, top]) {
        const roll = cast(new T.Mesh(new T.CylinderGeometry(r - .012, r - .012, w + .5, 40), solid(tone.type, .3)));
        roll.rotation.z = Math.PI / 2;
        roll.position.set(0, y, far);
        rig.add(roll);
        for (const x of [-1, 1]) {
            const knob = cast(new T.Mesh(new T.CylinderGeometry(r + .06, r + .06, .1, 40), solid(tone.type, .3)));
            knob.rotation.z = Math.PI / 2;
            knob.position.set(x * (w / 2 + .3), y, far);
            rig.add(knob);
        }
    }
    rig.add(paper);
    scene.add(rig);
    return {
        scene, frame: [4.2, 4.5], at: [0, 0, 0], view: [.12, .05, 1], deep: far + r,
        update(t) {
            const k = sway(t / Math.max(time - 3.4, 4)) * .8 + clamp(t / Math.max(time - 3.4, 4)) * .2;
            rig.visible = t > 0;
            rig.position.y = (1 - land(t / 1.2)) * 3.4;
            sheetMap.offset.y = 1 - (arc + k * (long + 1.5)) / long;
        },
    };
};

sets.swarm = ({ kind, books }, tone) => {
    const ember = kind === "embers";
    const scene = base(tone, { wall: true, reach: 8, shade: .2 });
    const soft = (mix) => new T.Color(tone.field).lerp(new T.Color(dark(tone.field) ? tone.paper : tone.ink), mix);
    const tints = [soft(.1), soft(.17), soft(.06), new T.Color(tone.field === tone.paper ? tone.accent : tone.paper), soft(.13), soft(.22)];
    const puff = { depth: .1, bevelEnabled: true, bevelThickness: .07, bevelSize: .06, bevelSegments: 4, curveSegments: 12 };
    const heart = new T.Shape();
    const slip = new T.BoxGeometry(1.1, .012, .36, 8, 1, 1);
    const spot = new T.Object3D();
    const falls = kind === "slips" || kind === "forks";
    heart.moveTo(0, -.42);
    heart.bezierCurveTo(-.74, .05, -.5, .64, 0, .28);
    heart.bezierCurveTo(.5, .64, .74, .05, 0, -.42);
    for (let n = 0; n < slip.attributes.position.count; n++) slip.attributes.position.setY(n, slip.attributes.position.getY(n) + .1 * (slip.attributes.position.getX(n) / .55) ** 2);
    slip.computeVertexNormals();
    const forms = {
        slips: [slip],
        bubbles: [false, true].map((right) => new T.ExtrudeGeometry(bubble(1, .62, right), { ...puff, depth: .06, bevelThickness: .04, bevelSize: .04 })),
        forks: cutlery().map((shape) => new T.ExtrudeGeometry(shape, { ...puff, depth: .03, bevelThickness: .014, bevelSize: .014 }).scale(.62, .62, .62)),
        hearts: [new T.ExtrudeGeometry(heart, puff)],
        embers: [new T.SphereGeometry(.05, 10, 8)],
    }[kind];
    const count = books ? books.length : ember ? 70 : 26;
    const skin = ember ? new T.MeshBasicMaterial({ color: new T.Color(2.6, 1.5, .5) }) : new T.MeshPhysicalMaterial({ color: "#fff", roughness: .45, clearcoat: .5, clearcoatRoughness: .3, side: T.DoubleSide });
    const packs = (forms || []).map((form, part) => {
        const mesh = new T.InstancedMesh(form, skin, Math.ceil(count / forms.length));
        mesh.castShadow = mesh.receiveShadow = !ember;
        mesh.frustumCulled = false;
        for (let n = 0; n < mesh.count; n++) mesh.setColorAt(n, ember ? new T.Color("#fff") : tints[(n * 2 + part) % tints.length]);
        scene.add(mesh);
        return mesh;
    });
    const tomes = (books || []).map((one, n) => {
        const color = tone.set[n % tone.set.length];
        const item = book({ w: .22 + one.thick * .1, h: 1.25 * one.tall / 100 + .3, d: 1, color, spine: spineMap(one.title, color, dark(color) ? tone.paper : tone.ink, 1.25 * one.tall / 100 + .3, .22 + one.thick * .1, true) });
        scene.add(item);
        return item;
    });
    const place = (n, t, ratio) => {
        const span = 14;
        const pace = (ember ? .5 : .22) + rand(n) * (ember ? .9 : .26);
        const come = out((t - rand(n + 6) * .8) / 1.2);
        spot.position.set((rand(n + 2) - .5) * Math.max(6.6, 13.8 * ratio) + Math.sin(t * .5 + n * 1.3) * (ember ? .35 : .22), ((rand(n + 1) * span + (falls ? -1 : 1) * t * pace) % span + span) % span - span / 2, .5 + rand(n + 3) * 3.3);
        spot.rotation.set(t * (.25 + rand(n + 4) * .45) + n, t * (.2 + rand(n + 5) * .4) + n * 2, n * 1.3 + Math.sin(t * .4 + n) * .5);
        spot.scale.setScalar(Math.max(come * (ember ? .4 + rand(n + 7) * 1.3 + Math.sin(t * 6 + n) * .2 : .75 + rand(n + 7) * .6), .001));
        spot.updateMatrix();
    };
    return {
        scene, frame: [6.2, 13], at: [0, 0, 1.9], view: [.06, .02, 1], lens: 13,
        update(t) {
            packs.forEach((mesh, part) => {
                for (let n = 0; n < mesh.count; n++) {
                    place(n * packs.length + part, t, this.ratio);
                    mesh.setMatrixAt(n, spot.matrix);
                }
                mesh.instanceMatrix.needsUpdate = true;
            });
            tomes.forEach((item, n) => {
                place(n, t, this.ratio);
                item.position.copy(spot.position);
                item.rotation.copy(spot.rotation);
                item.scale.copy(spot.scale);
            });
        },
    };
};

function motes(set, tone) {
    const count = 46;
    const wall = set.scene.userData.wall;
    const [wide, high] = set.frame;
    const spots = new Float32Array(count * 3);
    const shape = new T.BufferGeometry();
    const dot = paint(64, 64, (g) => {
        const fade = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        fade.addColorStop(0, "rgba(255, 255, 255, 1)");
        fade.addColorStop(.4, "rgba(255, 255, 255, .5)");
        fade.addColorStop(1, "rgba(255, 255, 255, 0)");
        g.fillStyle = fade;
        g.fillRect(0, 0, 64, 64);
    });
    const light = tone.field === tone.paper;
    const points = new T.Points(shape, new T.PointsMaterial({ map: dot, color: light ? tone.hue === tone.paper ? tone.sun : tone.hue : tone.paper, size: wide * .028, transparent: true, opacity: light ? .5 : .34, depthWrite: false }));
    shape.setAttribute("position", new T.BufferAttribute(spots, 3));
    points.frustumCulled = false;
    return {
        points,
        update(t) {
            for (let n = 0; n < count; n++) {
                const rise = ((rand(n) + t * (.012 + rand(n + 1) * .02)) % 1 + 1) % 1;
                const x = (rand(n + 2) - .5) * wide * 1.5 + Math.sin(t * .4 + n) * .2;
                const deep = (rand(n + 3) - .35) * (wall ? 3.4 : high * 1.3);
                const tall = (rise - (wall ? .5 : .12)) * high * (wall ? 1.5 : 1.1);
                spots.set([set.at[0] + x, set.at[1] + tall, set.at[2] + (wall ? Math.max(deep, .15) : deep)], n * 3);
            }
            shape.attributes.position.needsUpdate = true;
        },
    };
}

function film(renderer) {
    if (!renderer.capabilities.isWebGL2 || !(renderer.extensions.has("EXT_color_buffer_float") || renderer.extensions.has("EXT_color_buffer_half_float"))) throw new Error("no float buffers");
    const main = new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(2, 2) });
    const glow = [0, 1].map(() => new T.WebGLRenderTarget(2, 2, { type: T.HalfFloatType }));
    const eye = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new T.Mesh(new T.PlaneGeometry(2, 2));
    const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }";
    const pass = (fragmentShader, uniforms) => new T.ShaderMaterial({ vertexShader, fragmentShader, uniforms, depthTest: false, depthWrite: false });
    const bright = pass(`
        uniform sampler2D map;
        uniform vec2 px;
        varying vec2 vUv;
        void main() {
            vec3 sum = vec3(0.);
            for (int n = 0; n < 4; n++) {
                vec4 c = min(texture2D(map, vUv + px * vec2(n < 2 ? -1. : 1., mod(float(n), 2.) < 1. ? -1. : 1.)), vec4(24.));
                sum += c.rgb * smoothstep(1.25, 2.6, max(c.r, max(c.g, c.b)));
            }
            gl_FragColor = vec4(sum * .25, 1.);
        }`, { map: { value: main.texture }, px: { value: new T.Vector2() } });
    const smear = pass(`
        uniform sampler2D map;
        uniform vec2 px;
        varying vec2 vUv;
        void main() {
            vec3 sum = texture2D(map, vUv).rgb * .227;
            sum += (texture2D(map, vUv + px * 1.385).rgb + texture2D(map, vUv - px * 1.385).rgb) * .316;
            sum += (texture2D(map, vUv + px * 3.231).rgb + texture2D(map, vUv - px * 3.231).rgb) * .07;
            gl_FragColor = vec4(sum, 1.);
        }`, { map: { value: null }, px: { value: new T.Vector2() } });
    const print = pass(`
        uniform sampler2D map;
        uniform sampler2D deep;
        uniform sampler2D halo;
        uniform vec2 px;
        uniform float focus;
        uniform float near;
        uniform float far;
        uniform float blur;
        varying vec2 vUv;
        #include <packing>
        float ring(float depth) {
            return clamp(abs(-perspectiveDepthToViewZ(depth, near, far) - focus) / focus * blur - .08, 0., 1.);
        }
        void main() {
            vec4 sum = texture2D(map, vUv);
            float depth = texture2D(deep, vUv).x;
            float own = ring(depth);
            float count = 1.;
            float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2832;
            for (int n = 1; n <= 28; n++) {
                float part = sqrt(float(n) / 28.);
                float turn = float(n) * 2.39996 + spin;
                vec2 uv = vUv + vec2(cos(turn), sin(turn)) * part * px;
                float other = texture2D(deep, uv).x;
                float spread = ring(other);
                float weight = smoothstep(part - .15, part + .15, other > depth ? min(own, spread) : spread);
                sum += texture2D(map, uv) * weight;
                count += weight;
            }
            sum /= count;
            vec3 shine = texture2D(halo, vUv).rgb * .6;
            vec3 lit = clamp(linearToOutputTexel(vec4(toneMapping(sum.rgb / max(sum.a, .0001) + shine), 1.)).rgb, 0., 1.);
            vec3 air = clamp(linearToOutputTexel(vec4(toneMapping(shine), 1.)).rgb, 0., 1.);
            float cover = clamp(sum.a, 0., 1.);
            gl_FragColor = vec4(lit * cover + air * (1. - cover), cover + (1. - cover) * max(air.r, max(air.g, air.b)));
        }`, { map: { value: main.texture }, deep: { value: main.depthTexture }, halo: { value: glow[0].texture }, px: { value: new T.Vector2() }, focus: { value: 1 }, near: { value: 1 }, far: { value: 2 }, blur: { value: 1 } });
    const run = (material, target) => {
        quad.material = material;
        renderer.setRenderTarget(target);
        renderer.render(quad, eye);
    };
    return {
        size(wide, high) {
            main.setSize(wide, high);
            for (const one of glow) one.setSize(Math.ceil(wide / 4), Math.ceil(high / 4));
            bright.uniforms.px.value.set(1 / wide, 1 / high);
            print.uniforms.px.value.set(high * .0085 / wide, .0085);
        },
        shoot(scene, camera, focus, blur) {
            renderer.setRenderTarget(main);
            renderer.setClearColor(0, 0);
            renderer.clear();
            renderer.render(scene, camera);
            run(bright, glow[0]);
            for (const far of [1, 2.4]) {
                smear.uniforms.map.value = glow[0].texture;
                smear.uniforms.px.value.set(far / glow[0].width, 0);
                run(smear, glow[1]);
                smear.uniforms.map.value = glow[1].texture;
                smear.uniforms.px.value.set(0, far / glow[0].height);
                run(smear, glow[0]);
            }
            Object.assign(print.uniforms.focus, { value: focus });
            print.uniforms.near.value = camera.near;
            print.uniforms.far.value = camera.far;
            print.uniforms.blur.value = blur;
            run(print, null);
        },
    };
}

export async function studio() {
    const canvas = document.createElement("canvas");
    const still = document.createElement("canvas");
    const pen = still.getContext("2d");
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
    const camera = new T.PerspectiveCamera(FOV, 1, .1, 200);
    const env = new T.PMREMGenerator(renderer).fromScene(room(), .03).texture;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tilt = { x: 0, y: 0, tx: 0, ty: 0, rest: null };
    const lens = film(renderer);
    let now = null;
    let live = null;
    let last = 0;
    let sharp = 2;
    let slow = 0;
    await Promise.all([document.fonts.load('italic 600 20px "Literata"', "Клуб"), document.fonts.load('900 20px "Roboto Flex"', "Клуб")]);
    canvas.className = still.className = "stage";
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.VSMShadowMap;

    function draw() {
        const { page, box, frame, view, at, scene } = now;
        const wide = page.clientWidth;
        const high = page.clientHeight;
        const whole = box === page;
        const scale = Math.min(box.offsetWidth / frame[0], box.offsetHeight / frame[1]);
        const far = high / (2 * Math.tan(FOV * Math.PI / 360) * scale);
        const come = calm ? 1 : out((now.t - now.beat) / 1.9);
        const reach = far * (1.3 - .24 * come - (calm ? 0 : .06 * clamp(now.t / now.time)));
        const aim = new T.Vector3(...at);
        const dir = new T.Vector3(...view).normalize();
        const side = new T.Vector3().crossVectors(UP, dir).normalize();
        dir.applyAxisAngle(side, -tilt.y * .09 - (1 - come) * .14).applyAxisAngle(UP, (calm ? 0 : Math.sin(now.t * .4) * .07) + tilt.x * .2 + (1 - come) * .55);
        camera.aspect = wide / high;
        camera.near = reach * .3;
        camera.far = reach * 3 + 30;
        camera.position.copy(aim).addScaledVector(dir, reach);
        camera.lookAt(aim);
        camera.setViewOffset(wide, high, whole ? 0 : wide / 2 - box.offsetLeft - box.offsetWidth / 2, whole ? 0 : high / 2 - box.offsetTop - box.offsetHeight / 2, wide, high);
        now.ratio = wide / high;
        now.update(now.t - now.beat);
        now.motes(now.t);
        lens.shoot(scene, camera, reach - (now.deep || 0), now.lens || .8);
    }

    function fit() {
        const { clientWidth: wide, clientHeight: high } = now.page;
        renderer.setPixelRatio(Math.min(devicePixelRatio, sharp, Math.sqrt(3.4e6 / (wide * high))));
        renderer.setSize(wide, high, false);
        lens.size(canvas.width, canvas.height);
    }

    function tick(time) {
        const step = Math.min((time - last) / 1000, .05);
        last = time;
        requestAnimationFrame(tick);
        if (document.documentElement.classList.contains("paused")) return;
        tilt.x += (tilt.tx - tilt.x) * .07;
        tilt.y += (tilt.ty - tilt.y) * .07;
        if (live && Math.abs(tilt.x - tilt.sx) + Math.abs(tilt.y - tilt.sy) > .004) {
            live.style.setProperty("--tx", (tilt.sx = tilt.x).toFixed(3));
            live.style.setProperty("--ty", (tilt.sy = tilt.y).toFixed(3));
        }
        if (!now) return;
        now.t += step;
        slow = step > .045 ? slow + 1 : Math.max(slow - 1, 0);
        if (slow > 40 && sharp > 1) {
            sharp -= .5;
            slow = 0;
            fit();
        }
        draw();
    }
    requestAnimationFrame(tick);

    return {
        build(kind, data, tone, beat, time) {
            const set = sets[kind](data, tone);
            const dust = motes(set, tone);
            set.scene.environment = env;
            set.scene.environmentIntensity = .6 * set.scene.userData.power;
            set.scene.add(dust.points);
            set.motes = dust.update;
            set.beat = beat;
            set.time = time;
            renderer.compileAsync(set.scene, camera).catch(() => {});
            return set;
        },
        wake() {
            const turn = (e) => {
                if (e.gamma == null) return;
                tilt.rest ||= [e.gamma, e.beta];
                tilt.rest[0] += (e.gamma - tilt.rest[0]) * .004;
                tilt.rest[1] += (e.beta - tilt.rest[1]) * .004;
                tilt.tx = Math.max(-1, Math.min(1, (e.gamma - tilt.rest[0]) / 16));
                tilt.ty = Math.max(-1, Math.min(1, (e.beta - tilt.rest[1]) / 16));
            };
            const listen = () => addEventListener("deviceorientation", turn);
            if (calm) return;
            if (typeof window.DeviceOrientationEvent?.requestPermission === "function") window.DeviceOrientationEvent.requestPermission().then((got) => got === "granted" && listen(), () => {});
            else listen();
            addEventListener("pointermove", (e) => {
                if (e.pointerType !== "mouse") return;
                tilt.tx = e.clientX / innerWidth * 2 - 1;
                tilt.ty = e.clientY / innerHeight * 2 - 1;
            });
        },
        show(set, page) {
            if (now && now !== set && canvas.isConnected) {
                still.width = canvas.width;
                still.height = canvas.height;
                draw();
                pen.drawImage(canvas, 0, 0);
                canvas.replaceWith(still);
            } else {
                still.remove();
            }
            now = set || null;
            live = page || null;
            tilt.sx = tilt.sy = 9;
            if (!set) return canvas.remove();
            if (still.parentElement === set.page) still.remove();
            set.t = calm ? 30 : 0;
            slow = 0;
            fit();
            set.page.prepend(canvas);
            draw();
        },
    };
}
