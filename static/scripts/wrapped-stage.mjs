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

function room(sky = [.42, .42, .45], lights = [[22, 10, 0, 20, 6, 5.5], [8, 16, -22, 6, 8, 3.4], [5, 18, 22, 4, -6, 2.4], [12, 5, 0, 3, 24, 2]]) {
    const scene = new T.Scene();
    scene.add(new T.Mesh(new T.SphereGeometry(30, 24, 12), new T.MeshBasicMaterial({ color: new T.Color(...sky), side: T.BackSide })));
    for (const [w, h, x, y, z, power] of lights) {
        const mesh = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(power, power, power), side: T.DoubleSide }));
        mesh.position.set(x, y, z);
        mesh.lookAt(0, 0, 0);
        scene.add(mesh);
    }
    return scene;
}

let lamps = null;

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

function cardMap(text, label, tone, w, h, stood) {
    return paint(Math.round(w * 280), Math.round(h * 280), (g, cw, ch) => {
        const fade = g.createRadialGradient(cw / 2, ch / 2, ch * .3, cw / 2, ch / 2, cw * .62);
        g.fillStyle = tone.paper;
        g.fillRect(0, 0, cw, ch);
        grain(g, cw, ch);
        fade.addColorStop(0, "rgba(110, 80, 40, 0)");
        fade.addColorStop(1, "rgba(110, 80, 40, .14)");
        g.fillStyle = fade;
        g.fillRect(0, 0, cw, ch);
        g.fillStyle = tone.ink;
        g.font = caps.replace("$", 36);
        g.textBaseline = "top";
        g.save();
        g.translate(54, 34);
        g.scale(.8, 1);
        g.fillText(label.toUpperCase(), 0, 0);
        g.restore();
        g.globalAlpha = .3;
        g.fillRect(54, 84, cw - 108, 3);
        g.globalAlpha = 1;
        const [main, lead] = text.split(". ").reverse();
        if (lead) write(g, lead, { font: prose, size: 62, room: cw * .5, tall: 70, x: 56, y: 122 });
        write(g, main, { font: prose, size: 130, room: stood ? cw - 120 : cw * .53, tall: stood ? 215 : ch - (lead ? 230 : 140), x: 56, y: lead ? 196 : 104, gap: 1.14, middle: !lead });
    });
}

let dust;

function fog(x, y) {
    dust ||= Float32Array.from({ length: 65536 }, (_, n) => rand(n + .5));
    const [a, b] = [Math.floor(x), Math.floor(y)];
    const [u, v] = [x - a, y - b];
    const at = (i, j) => dust[(j & 255) << 8 | i & 255];
    return (at(a, b) * (1 - u) + at(a + 1, b) * u) * (1 - v) + (at(a, b + 1) * (1 - u) + at(a + 1, b + 1) * u) * v;
}

function arc(g, text, a, b, size, under) {
    const gaps = [...text].map((char) => g.measureText(char).width * .86 + size * .13);
    let turn = Math.PI / 2 * (under ? 1 : -1);
    const walk = (far) => {
        for (let k = 0; k < 16; k++) turn += (under ? -1 : 1) * far / 16 / Math.hypot(a * Math.sin(turn), b * Math.cos(turn));
    };
    walk(-gaps.reduce((sum, gap) => sum + gap, 0) / 2);
    [...text].forEach((char, n) => {
        walk(gaps[n] / 2);
        g.save();
        g.translate(a * Math.cos(turn), b * Math.sin(turn));
        g.rotate(Math.atan2(b * Math.cos(turn), -a * Math.sin(turn)) + (under ? Math.PI : 0));
        g.scale(.86, 1);
        g.fillText(char, 0, 0);
        g.restore();
        walk(gaps[n] / 2);
    });
}

export function stampArt(text, color, line = false) {
    const [w, h] = [960, line ? 300 : 640];
    const board = (cut) => Object.assign(document.createElement("canvas"), { width: w / cut, height: h / cut }).getContext("2d", { willReadFrequently: true });
    const back = (from) => {
        const full = board(1);
        full.drawImage(from.canvas, 0, 0, w, h);
        return full.getImageData(0, 0, w, h).data;
    };
    const g = board(1);
    const seed = [...text].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 89;
    const tint = new T.Color(color).getRGB({}, T.SRGBColorSpace);
    const band = line ? 92 : 112;
    g.translate(w / 2, h / 2);
    if (!line) {
        for (const [cut, thick] of [[26, 15], [50, 5]]) {
            g.lineWidth = thick;
            g.beginPath();
            g.ellipse(0, 0, w / 2 - cut, h / 2 - cut, 0, 0, 7);
            g.stroke();
        }
        g.clearRect(-w / 2, -band - 8, w, band * 2 + 16);
        g.font = caps.replace("$", 58);
        g.textAlign = "center";
        g.textBaseline = "middle";
        arc(g, "КНИЖНЫЙ КЛУБ", 500, h / 2 - 122, 58);
        arc(g, "2026", 500, h / 2 - 120, 58, true);
        for (const x of [-150, 150]) {
            g.beginPath();
            for (let k = 0; k < 8; k++) g.lineTo(x + Math.cos(k * Math.PI / 4) * (k % 2 ? 7 : 20), 200 - Math.abs(x) * .06 + Math.sin(k * Math.PI / 4) * (k % 2 ? 7 : 20));
            g.fill();
        }
    }
    for (const y of [-1, 1]) {
        g.fillRect(-w / 2 + 14, y * (band + 8) - 5, w - 28, 10);
    }
    write(g, text.toUpperCase(), { font: caps, size: 176, room: w - 110, tall: band * 2 - 14, y: -band + 3, align: "center", middle: true });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = .3;
    g.drawImage(g.canvas, 4, 3);
    const near = board(2);
    const mid = board(4);
    const far = board(8);
    near.drawImage(g.canvas, 0, 0, w / 2, h / 2);
    mid.drawImage(near.canvas, 0, 0, w / 4, h / 4);
    far.drawImage(mid.canvas, 0, 0, w / 8, h / 8);
    const pix = g.getImageData(0, 0, w, h);
    const [body, edge, pool] = [pix.data, back(near), back(far)];
    const lean = [Math.cos(seed), Math.sin(seed)];
    for (let y = 0, n = 3; y < h; y++) {
        for (let x = 0; x < w; x++, n += 4) {
            if (!edge[n] && !pool[n]) continue;
            const press = clamp(.16 + fog(x / 140 + seed, y / 140) * .9 + ((x - w / 2) * lean[0] + (y - h / 2) * lean[1]) / w * .5);
            const tooth = fog(x / 1.6, y / 1.6 + seed) * .5 + fog(x / 4.5 + seed, y / 4.5) * .5;
            const cover = clamp(((body[n] * .6 + edge[n] * .4) / 255 + (tooth - .5) * .4 - .3) / .2);
            const dry = clamp((tooth - .4 - press * .6) / .14);
            const ink = cover * (1 - dry * .9) * (1 - clamp((fog(x / 2.6 + 9, y / 2.6) - .78) / .1) * .5) * clamp(.72 + press * .22 + (1 - pool[n] / 255) * .5) + pool[n] / 255 * press * .05;
            body[n - 3] = tint.r * 255 * (1 - ink * .1);
            body[n - 2] = tint.g * 255 * (1 - ink * .2);
            body[n - 1] = tint.b * 255 * (1 - ink * .28);
            body[n] = ink * 255;
        }
    }
    g.putImageData(pix, 0, 0);
    return g.canvas;
}

function stampMap(text, tone, line = true) {
    const map = new T.CanvasTexture(stampArt(text, tone.jam, line));
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 8;
    map.premultiplyAlpha = true;
    return map;
}

function imprint(map, w, h, x, y, turn, bend) {
    const form = new T.PlaneGeometry(w, h, 12, 2).rotateZ(turn);
    const spots = form.attributes.position;
    const mesh = new T.Mesh(form, new T.MeshStandardMaterial({ map, transparent: true, roughness: .9, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    for (let n = 0; n < spots.count; n++) spots.setZ(n, bend(x + spots.getX(n)) + .006);
    mesh.position.set(x, y, 0);
    return mesh;
}

function stamper(tone, w, h) {
    const tool = new T.Group();
    const [x, y, r] = [w / 2 + .04, h / 2 + .04, .12];
    const slab = new T.Shape().moveTo(-x + r, -y).lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y);
    const side = [[0, 2.1], [.18, 2.08], [.32, 1.97], [.37, 1.8], [.33, 1.62], [.21, 1.47], [.15, 1.3], [.14, .8], [.2, .58], [.38, .42], [.46, .32], [.46, .24]].map(([a, b]) => new T.Vector2(a, b));
    const grip = cast(new T.Mesh(new T.LatheGeometry(side, 40).rotateX(Math.PI / 2), new T.MeshPhysicalMaterial({ color: tone.jam, roughness: .35, clearcoat: .9, clearcoatRoughness: .15 })));
    const plate = cast(new T.Mesh(new T.ExtrudeGeometry(slab, { depth: .15, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 3, curveSegments: 8 }).translate(0, 0, .09), new T.MeshPhysicalMaterial({ color: "#d9a56c", roughness: .55, clearcoat: .35, clearcoatRoughness: .4 })));
    const pad = cast(new T.Mesh(new T.ExtrudeGeometry(new T.Shape().absellipse(0, 0, w / 2, h / 2, 0, Math.PI * 2), { depth: .055, bevelEnabled: false, curveSegments: 48 }), solid(new T.Color(tone.jam).multiplyScalar(.45), .95)));
    tool.add(grip, plate, pad);
    return tool;
}

function strike(rig, text, tone, { w, h, x, y, turn, bend }) {
    const mark = imprint(stampMap(text, tone, false), w, h, x, y, turn, bend);
    const tool = stamper(tone, w, h);
    rig.add(mark, tool);
    return (u) => {
        const gone = u < 0 ? 1 - out((u + 1.05) / .65) : clamp((u - .75) / .5) ** 3;
        const lift = u < 0 ? 1 + Math.sin(clamp((u + .4) / .24) * Math.PI) * .14 - clamp(1 + u / .13) ** 2 : out((u - .14) / .45);
        mark.visible = u >= 0;
        tool.visible = u > -1.05 && u < 1.25;
        tool.position.set(x + lift * .12 + gone * 6, y + lift * .8 + gone * 7, bend(x) + .01 + lift * 1.2 + gone * 2.6);
        tool.rotation.set(lift * -1.05 - gone * .2, lift * .3 + gone * .5, turn + lift * .1);
        return u < 0 ? 0 : Math.exp(-6 * u) * Math.cos(15 * u);
    };
}

function dab(mesh, k) {
    mesh.visible = k > 0;
    mesh.scale.setScalar(1 + (1 - out(k * 2.5)) * .1);
    mesh.material.opacity = clamp(k * 9);
}

function punch(mesh, k) {
    mesh.visible = k > 0;
    mesh.scale.setScalar(1 + (1 - land(k)) * .9);
    mesh.material.opacity = clamp(k * 5);
}

function confetti(scene, tone, from, wide = 5.4) {
    const bits = cast(new T.InstancedMesh(new T.PlaneGeometry(.13, .07), new T.MeshStandardMaterial({ color: "#fff", roughness: .7, side: T.DoubleSide }), 90));
    const spot = new T.Object3D();
    const tints = [tone.hue, tone.ink, tone.sun, tone.paper].filter((color) => color !== tone.field).map((color) => new T.Color(color));
    for (let n = 0; n < 90; n++) bits.setColorAt(n, tints[n % tints.length]);
    scene.add(bits);
    return (t) => {
        for (let n = 0; n < 90; n++) {
            const fall = (t - from) * (.7 + rand(n) * .7) - rand(n + 1) * 7;
            spot.position.set((rand(n + 2) - .5) * wide + Math.sin(t * 1.3 + n) * .12, 3.4 - ((fall % 7) + 7) % 7, .15 + rand(n + 3) * 1.5);
            spot.rotation.set(t * (1 + rand(n + 4) * 2), t * (.6 + rand(n + 5)), n);
            spot.scale.setScalar(fall > -7 && t > from ? 1 : 0);
            spot.updateMatrix();
            bits.setMatrixAt(n, spot.matrix);
        }
        bits.instanceMatrix.needsUpdate = true;
    };
}

function slab(w, h, d, r) {
    const form = new T.BoxGeometry(w, h, d, 3, 3, 3);
    const spots = form.attributes.position;
    const half = [w / 2, h / 2, d / 2];
    for (let n = 0; n < spots.count; n++) {
        const at = [spots.getX(n), spots.getY(n), spots.getZ(n)];
        const dir = new T.Vector3(...at.map((x, k) => (Math.abs(x) < half[k] - 1e-4 ? 0 : Math.sign(x)))).normalize();
        spots.setXYZ(n, ...at.map((one, k) => Math.sign(one) * (half[k] - r) + dir.getComponent(k) * r));
        form.attributes.normal.setXYZ(n, dir.x, dir.y, dir.z);
    }
    return form;
}

const glassHead = `
uniform sampler2D glassMask;
uniform vec3 glassA;
uniform vec3 glassB;
uniform vec3 glassHalf;
uniform float glassShine;
varying vec3 vGlassAt;
varying vec3 vGlassRay;
varying vec3 vGlassSide;
`;

const glassBody = `
#include <emissivemap_fragment>
float glassInk = 0.;
{
    vec3 side = normalize(vGlassSide);
    vec3 from = vGlassAt;
    vec3 way = refract(normalize(vGlassRay), side, 1. / 1.49);
    float turn = smoothstep(.15, .85, abs(side.x));
    float base = 1. - smoothstep(0., .6, from.y / (2. * glassHalf.y) + .5);
    vec3 hue = max(mix(mix(glassA, glassB, turn), mix(glassB, glassA, turn), .4 * base), vec3(.003));
    vec3 tint = vec3(1.);
    vec3 lit = vec3(0.);
    for (int n = 0; n < 4; n++) {
        vec3 aim = vec3(way.x < 0. ? -1. : 1., way.y < 0. ? -1. : 1., way.z < 0. ? -1. : 1.);
        vec3 reach = (aim * glassHalf - from) / (aim * max(abs(way), vec3(1e-4)));
        float far = max(min(reach.x, min(reach.y, reach.z)), 0.);
        vec3 wall = far == reach.x ? vec3(aim.x, 0., 0.) : far == reach.y ? vec3(0., aim.y, 0.) : vec3(0., 0., aim.z);
        vec3 to = from + way * far;
        vec3 near = abs(to) / glassHalf;
        vec2 spot = to.xy / (2. * glassHalf.xy) + .5;
        float high = (from.y + to.y) * .25 / glassHalf.y + .5;
        float lean = dot(way, wall);
        tint *= pow(hue, vec3(far / (2. * glassHalf.z) * mix(.55, 2.3, smoothstep(.05, .95, high))));
        if (wall.z < -.5) tint *= 1. - .22 * textureLod(glassMask, spot, 3.5).r;
        if (wall.z > .5 && textureLod(glassMask, spot, 1.).r > .45) {
            lit = tint * 1.1;
            break;
        }
        if (n == 3 || 1. - lean * lean < .45) {
            float edge = smoothstep(.94, 1., near.x + near.y + near.z - max(near.x, max(near.y, near.z)) - min(near.x, min(near.y, near.z)));
            lit = tint * (mix(1.15, .9, smoothstep(0., .5, to.y / (2. * glassHalf.y) + .5)) + edge * .7);
            break;
        }
        way = reflect(way, wall);
        from = to;
    }
    vec2 spot = vGlassAt.xy / (2. * glassHalf.xy) + .5;
    vec4 mark = texture2D(glassMask, spot);
    float face = smoothstep(.6, .9, side.z);
    float sweep = exp(-pow((spot.x + spot.y * .35 - glassShine) / .07, 2.)) * face;
    glassInk = mark.r * face;
    diffuseColor.rgb = vec3(glassInk);
    totalEmissiveRadiance = lit * (1. - glassInk) + glassInk * .22 + mark.g * face * vec3(6., 3.2, 1.2) + sweep * .8;
}
`;

function glass(mask, a, b, w, h) {
    const marks = { glassMask: { value: mask }, glassA: { value: new T.Color(a) }, glassB: { value: new T.Color(b) }, glassHalf: { value: new T.Vector3(w / 2, h / 2, w / 2) }, glassShine: { value: -1 } };
    const skin = new T.MeshPhysicalMaterial({ color: "#000", roughness: 1, specularIntensity: 0, clearcoat: 1, clearcoatRoughness: .07, envMap: lamps });
    skin.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, marks);
        shader.vertexShader = shader.vertexShader
            .replace("#include <common>", "#include <common>\nvarying vec3 vGlassAt;\nvarying vec3 vGlassRay;\nvarying vec3 vGlassSide;")
            .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGlassAt = position;\nvGlassRay = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;\nvGlassSide = normal;");
        shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", `#include <common>${glassHead}`)
            .replace("#include <emissivemap_fragment>", glassBody)
            .replace("#include <lights_physical_fragment>", "#include <lights_physical_fragment>\nmaterial.clearcoat *= 1. - glassInk;");
    };
    skin.userData = marks;
    return skin;
}

const tints = [["sun", "sea"], ["jam", "rose"], ["sea", "sun"], ["rose", "jam"], ["jam", "sun"], ["sea", "rose"]];

const ember = paint(32, 32, (g) => {
    const fade = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    fade.addColorStop(.2, "#fff");
    fade.addColorStop(1, "rgba(255, 255, 255, 0)");
    g.fillStyle = fade;
    g.fillRect(0, 0, 32, 32);
});

function prize(name, award, tint, tone, { w, h, x, from, turn = -.38, y = 0, deep = 0, done = false }) {
    const pair = tints[tint % tints.length].map((key) => tone[key]);
    const [a, b] = pair[0] === tone.field ? [pair[1], pair[0]] : pair;
    const [cw, ch] = [400, Math.round(400 * h / w)];
    const span = { top: ch * .1 };
    const art = (color) => paint(cw, ch, (g) => {
        g.fillStyle = color;
        const rule = write(g, name.toUpperCase(), { font: caps, size: cw * .36, room: cw * .78, tall: ch * .34, x: cw * .11, y: span.top, gap: .96, narrow: name.length > 18 ? .6 : .74 }) + ch * .022;
        g.fillRect(cw * .11, rule, cw * .5, 4);
        span.low = write(g, award.toUpperCase(), { font: caps.replace(900, 600), size: cw * .105, room: cw * .78, tall: ch * .12, x: cw * .11, y: rule + ch * .032, gap: 1.12, narrow: .86 }) + 4;
        write(g, "КНИЖНЫЙ КЛУБ 2026", { font: caps, size: cw * .052, room: cw * .78, tall: ch * .03, x: cw * .11, y: ch * .94 });
    }).image;
    const [ink, heat] = [art("#f00"), art("#0f0")];
    const board = document.createElement("canvas");
    const pen = board.getContext("2d");
    const mask = new T.CanvasTexture(board);
    const skin = glass(mask, a, b, w, h);
    const block = cast(new T.Mesh(slab(w, h, w, .014), skin));
    const spark = new T.Mesh(new T.SphereGeometry(.03, 12, 8), new T.MeshBasicMaterial({ color: new T.Color(10, 7, 4) }));
    const glow = new T.Mesh(new T.PlaneGeometry(w * 1.8, h * 1.1), new T.MeshBasicMaterial({
        transparent: true, depthWrite: false,
        map: paint(64, 128, (g, gw, gh) => {
            const blob = g.createRadialGradient(0, 0, 0, 0, 0, 1);
            const fall = g.createLinearGradient(0, 0, 0, gh);
            blob.addColorStop(.25, "#fff");
            blob.addColorStop(1, "rgba(255, 255, 255, 0)");
            fall.addColorStop(0, a);
            fall.addColorStop(1, mix(a, b, .6));
            g.setTransform(gw / 2, 0, 0, gh / 2, gw / 2, gh / 2);
            g.fillStyle = blob;
            g.fillRect(-1, -1, 2, 2);
            g.setTransform(1, 0, 0, 1, 0, 0);
            g.globalCompositeOperation = "source-in";
            g.fillStyle = fall;
            g.fillRect(0, 0, gw, gh);
        }),
    }));
    const fly = new Float32Array(16 * 3);
    const bits = new T.Points(new T.BufferGeometry(), new T.PointsMaterial({ map: ember, color: new T.Color(8, 4.4, 1.6), size: .13, transparent: true, depthWrite: false }));
    const rig = new T.Group();
    const all = new T.Group();
    const line = (k) => (.5 - (span.top + (span.low - span.top) * k) / ch) * h;
    const sweep = (u) => (Math.abs((u * 5) % 2 - 1) * .78 - .39) * w;
    let drawn = done ? 90 : -1;
    board.width = cw;
    board.height = ch;
    mask.anisotropy = 8;
    bits.geometry.setAttribute("position", new T.BufferAttribute(fly, 3));
    bits.frustumCulled = false;
    rig.add(block, spark, bits);
    all.add(glow, rig);
    const etch = (k) => {
        const at = span.top + (span.low - span.top) * k;
        pen.globalCompositeOperation = "source-over";
        pen.fillStyle = "#000";
        pen.fillRect(0, 0, cw, ch);
        pen.globalCompositeOperation = "lighter";
        if (k > 0) pen.drawImage(ink, 0, 0, cw, at, 0, 0, cw, at);
        pen.drawImage(ink, 0, ch * .9, cw, ch * .1, 0, ch * .9, cw, ch * .1);
        if (k > 0 && k < 1) {
            pen.globalAlpha = .25;
            for (const back of [64, 48, 32, 16]) pen.drawImage(heat, 0, Math.max(at - back, 0), cw, Math.min(back, at), 0, Math.max(at - back, 0), cw, Math.min(back, at));
            pen.globalAlpha = 1;
            pen.fillStyle = "#0f0";
            pen.fillRect(cw * .08, at - 1.5, cw * .84, 3);
        }
        mask.needsUpdate = true;
    };
    spark.position.z = w / 2 + .02;
    etch(done ? 1 : 0);
    return {
        rig: all,
        update(t) {
            const u = t - from;
            const k = u / 1.3;
            const step = done ? 90 : Math.round(clamp((u - .9) / 1.4) * 90);
            const flash = (u - 2.4) % 7;
            all.visible = u > 0;
            rig.position.set(x, y + (1 - land(k)) * 2.4 + Math.sin(u * 1.1) * .05, w / 2 + .2 + deep + Math.sin(u * .9) * .04);
            rig.rotation.set(.26 + Math.sin(u * .7) * .03, turn + (1 - out(k)) * -4.2 + Math.sin(u * .5) * .16, 0);
            glow.position.set(rig.position.x - rig.position.z * .62, rig.position.y - rig.position.z * .68, .03);
            glow.material.opacity = .45 * clamp(k);
            skin.userData.glassShine.value = u > 2.4 && flash < 1 ? flash * 2 - .35 : -1;
            spark.visible = bits.visible = step > 0 && step < 90;
            spark.position.x = sweep(u);
            spark.position.y = line(step / 90);
            for (let n = 0; n < 16; n++) {
                const turn = u / .5 + n / 16;
                const age = (turn % 1) * .5;
                const born = clamp((u - age - .9) / 1.4);
                const seed = n + Math.floor(turn) * 17;
                fly.set(born > 0 ? [sweep(u - age) + (rand(seed) - .5) * 1.7 * age, line(born) + (.2 + rand(seed + 1) * 1.3) * age - 4 * age * age, w / 2 + .03 + (.4 + rand(seed + 2) * 1.3) * age] : [0, 99, 0], n * 3);
            }
            bits.geometry.attributes.position.needsUpdate = true;
            if (step === drawn) return;
            drawn = step;
            etch(step / 90);
        },
    };
}

function row(scene, names, award, tint, tone, { w, h, x = 0, from = .2, turn }) {
    const pitch = w + .6;
    const cups = names.map((name, n) => prize(name, award, tint + n, tone, { w, h, x: x + (n - (names.length - 1) / 2) * pitch, from: from + n * .45, turn }));
    for (const cup of cups) scene.add(cup.rig);
    return { wide: cups.length * pitch - .6, update: (t) => cups.forEach((cup) => cup.update(t)) };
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

    winner({ title, author, fall, seal, scribble, stamp, award, tint, top = [title] }, tone) {
        if (award && top.length > 1) return sets.award({ top, award, tint, party: !!seal }, tone);
        const scene = base(tone, { wall: true, reach: 4 });
        const [w, h, d] = [.46, 3.5, 2.35];
        const rig = new T.Group();
        const cups = award ? row(scene, top, award, tint, tone, { w: 1.3, h: 3.6, x: 1.55, from: stamp ? 3.2 : scribble ? 2.6 : 2.1, turn: -.42 }) : null;
        const left = cups ? -.95 : 0;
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
                for (let n = 0; n < 72; n++) g.lineTo(cw / 2 + Math.cos(n * Math.PI / 36) * (cw / 2 - (n % 2 ? 8 : 2)), cw / 2 + Math.sin(n * Math.PI / 36) * (cw / 2 - (n % 2 ? 8 : 2)));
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
            disc.position.set(.5, -.72, w / 2 + .012);
            mark.position.set(.54, -.72, w / 2 + .02);
            mark.renderOrder = 1;
            rig.add(disc, mark);
            extra.push((t) => {
                punch(disc, (t - 1.3) / .6);
                punch(mark, (t - 1.3) / .6);
                disc.rotation.z = -t * .35;
            });
            extra.push(confetti(scene, tone, 1.2));
        }
        if (stamp) {
            const hit = strike(rig, stamp, tone, { w: 1.6, h: 1.067, x: .1, y: -.58, turn: -.16, bend: () => w / 2 + .004 });
            extra.push((t) => {
                const kick = hit(t - 2.3);
                rig.position.z -= kick * .14;
                rig.rotation.x += kick * .06;
            });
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
            scene, frame: [cups ? 5 : 3.5, 4.5], at: [cups ? .1 : 0, 0, 0], view: [.1, .05, 1], deep: cups ? 1 : .55, lens: 3,
            update(t) {
                const k = t / 1.5;
                const tip = fall ? land((t - 1) / 1.3) : 0;
                rig.visible = t > 0;
                const flip = fall ? 0 : sway((t - 4.6) / 1.5) * Math.PI * 2;
                rig.position.set(left + tip * (cups ? -.06 : .12), (1 - land(k)) * 2.2 - tip * .22 + Math.sin(t * 1.1) * .07, .55 + Math.sin(t * .9) * .06);
                rig.rotation.set(Math.sin(t * .7) * .05, .52 - out(k) * .2 + (1 - out(k)) * -2.4 + Math.sin(t * .55) * .2 + flip, tip * (cups ? .13 : -.23) + Math.sin(t * .8) * .02);
                for (const run of extra) run(t);
                cups?.update(t);
            },
        };
    },

    notes({ chart, notes, hit, label }, tone) {
        if (chart !== "rank") return lot({ notes, hit, label }, tone);
        const scene = base(tone, { reach: 4 });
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
    },

    slips({ slip, label, stamp, pools, years, words: said }, tone) {
        const scene = base(tone, { wall: true, reach: 7 });
        const wide = innerWidth > innerHeight * 1.3;
        const stood = !!said && wide;
        const [w, h] = stood ? [3.6, 2.8] : [4.8, 1.5];
        const long = wide ? 7 : 4.9;
        const bend = (x) => .007 + .1 * (x / (w / 2)) ** 2;
        const rig = new T.Group();
        const paper = sheet(w, h, new T.MeshStandardMaterial({ map: cardMap(slip, label, tone, w, h, stood), roughness: .88 }), null, .1);
        const hit = strike(rig, stamp, tone, stood ? { w: 2, h: 1.333, x: .62, y: -.66, turn: -.1, bend } : { w: 1.8, h: 1.2, x: 1.4, y: -.03, turn: -.13, bend });
        const home = !pools ? stood ? [-2.3, 0] : [0, 2] : wide ? [long / 2 + .2, 0] : [0, 1];
        const rail = pools ? wide ? [-w / 2 - .2, .55] : [0, -.2] : null;
        const side = new T.Group();
        const speak = said ? chat(side, said, tone, stood ? { step: .74, from: 3, gap: .6 } : { step: .66, mid: -.95, from: 3, gap: .6 }) : null;
        const list = [];
        let when = 1.9;
        paper.rotation.x = Math.PI / 2;
        side.position.x = stood ? 2.2 : 0;
        rig.add(paper);
        scene.add(rig, side);
        if (pools) {
            const last = pools[pools.length - 1][0];
            const spot = (day) => rail[0] - long / 2 + .5 + day / last * (long - .85);
            const strip = sheet(long, .5, new T.MeshStandardMaterial({
                roughness: .88,
                map: paint(Math.round(long * 220), 110, (g, cw, ch) => {
                    const at = (day) => (spot(day) - rail[0] + long / 2) * 220;
                    const from = years[1]?.[0] || 0;
                    g.fillStyle = tone.paper;
                    g.fillRect(0, 0, cw, ch);
                    grain(g, cw, ch);
                    g.fillStyle = tone.ink;
                    g.fillRect(0, ch - 8, cw, 8);
                    for (let day = from % 30.44; day <= last + 1; day += 30.44) g.fillRect(at(day) - 2, ch - 30, 4, 24);
                    g.font = caps.replace("$", wide ? 56 : 46);
                    g.textBaseline = "top";
                    for (const [day, text] of years) {
                        g.fillRect(at(day) - 4, ch - 62, 8, 56);
                        g.save();
                        g.translate(at(day) + 16, wide ? 12 : 18);
                        g.scale(.76, 1);
                        g.fillText(text.toUpperCase(), 0, 0);
                        g.restore();
                    }
                }),
            }), null, 0);
            const gloss = new T.MeshPhysicalMaterial({ color: tone.jam, roughness: .4, clearcoat: .7, clearcoatRoughness: .25 });
            const trail = cast(new T.Mesh(new T.BoxGeometry(1, .07, .03).translate(.5, 0, 0), gloss));
            const bead = cast(new T.Mesh(new T.SphereGeometry(.075, 24, 16), gloss));
            const form = new T.ExtrudeGeometry(new T.Shape().moveTo(-.18, -1.17).lineTo(.18, -1.17).lineTo(.18, .05).lineTo(.1, .13).lineTo(-.1, .13).lineTo(-.18, .05), { depth: .012, bevelEnabled: false });
            const brass = new T.MeshStandardMaterial({ color: "#e2b85a", metalness: 1, roughness: .25 });
            const tags = pools.flatMap(([day, times], n) => Array.from({ length: times }, (_, k) => ({ x: spot(day) + (k - (times - 1) / 2) * .25, at: .9 + 3.2 * (n / (pools.length - 1) + day / last) / 2 + k * .13, won: n === pools.length - 1 && k === times - 1 })));
            const stops = pools.map(([day], n) => [.9 + 3.2 * (n / (pools.length - 1) + day / last) / 2, spot(day)]);
            for (let n = tags.length - 2; n >= 0; n--) tags[n].x = Math.min(tags[n].x, tags[n + 1].x - .24);
            when = stops[stops.length - 1][0] + .8;
            strip.rotation.x = Math.PI / 2;
            scene.add(strip, trail, bead);
            list.push((t) => {
                const k = (t - .15) / 1.2;
                const n = Math.max(stops.findLastIndex(([at]) => at <= t), 0);
                const [[a, from], [b, to]] = [stops[n], stops[n + 1] || stops[n]];
                const x = from + (to - from) * sway((t - a) / (b - a || 1));
                strip.visible = k > 0;
                trail.visible = bead.visible = t > stops[0][0];
                strip.position.set(rail[0], rail[1] - (1 - land(k)) * 1.2, .12);
                strip.rotation.x = Math.PI / 2 + (1 - out(k)) * 1.1;
                trail.position.set(stops[0][1], rail[1] + .25, .14);
                trail.scale.x = Math.max(x - stops[0][1], .001);
                bead.position.set(x, rail[1] + .25, .16);
            });
            tags.forEach(({ x, at, won }, n) => {
                const fill = won ? tone.accent : tone.paper;
                const map = paint(180, 650, (g, cw, ch) => {
                    g.fillStyle = fill;
                    g.fillRect(0, 0, cw, ch);
                    grain(g, cw, ch);
                    g.strokeStyle = "rgba(60, 40, 20, .28)";
                    g.lineWidth = 5;
                    g.strokeRect(0, 0, cw, ch);
                    g.fillStyle = dark(fill) ? tone.paper : tone.ink;
                    g.font = caps.replace("$", 84);
                    g.textAlign = "center";
                    g.textBaseline = "alphabetic";
                    g.fillText(n + 1, cw * .42, ch - 34);
                    g.translate(cw / 2, ch / 2);
                    g.rotate(-Math.PI / 2);
                    g.translate(-ch / 2, -cw / 2);
                    write(g, slip.split(". ").pop(), { font: prose, size: 62, room: ch * .62, tall: cw * .76, x: ch * .2, y: 0, gap: 1.3, middle: true });
                });
                const hang = new T.Group();
                const leaf = cast(new T.Mesh(form, new T.MeshStandardMaterial({ map, roughness: .88 })));
                const pin = cast(new T.Mesh(new T.SphereGeometry(.045, 20, 14), brass));
                map.repeat.set(1 / .36, 1 / 1.3);
                map.offset.set(.5, .9);
                pin.position.z = .04;
                hang.add(leaf, pin);
                scene.add(hang);
                list.push((t) => {
                    const u = t - at;
                    const fly = 1 - out(u / .55);
                    hang.visible = u > 0;
                    hang.position.set(x + fly * .7, rail[1] - .19 + fly * 1.3, .16 + n * .03 + fly * 1.8);
                    leaf.rotation.set(fly * -1.4, fly * .9, Math.exp(-2.2 * Math.max(u, 0)) * Math.sin(u * 7.5) * -.42 + Math.sin(t * 1.1 + n * 1.9) * .022 + (rand(n + 3) - .5) * .09);
                });
            });
        }
        return {
            scene, frame: !pools ? stood ? [8.8, 4.3] : [5.1, 5.6] : wide ? [long + w + 1.5, 2.15] : [long + .5, 3.6], at: [pools && wide ? .3 : 0, !pools ? stood ? 0 : .05 : wide ? 0 : .15, 0], view: [.12, .04, 1], deep: .45,
            update(t) {
                const k = t / 1.4;
                const kick = hit(t - when);
                rig.visible = t > 0;
                rig.position.set(home[0], home[1] + (1 - land(k)) * 1.6, .5 + Math.sin(t * .8) * .05 - kick * .12);
                rig.rotation.set((1 - out(k)) * -1.3 + Math.sin(t * .6) * .04 + kick * .05, Math.sin(t * .5) * .1, -.03 + kick * .012);
                speak?.(t);
                for (const run of list) run(t);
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

function chat(scene, said, tone, { step, mid = 0, from = 0, gap = .3, edge = 2, cap = 3.5 }) {
    const probe = document.createElement("canvas").getContext("2d");
    const lead = Array.isArray(said[0]) ? said[0][0] : null;
    probe.font = plain.replace("$", 100);
    const list = said.map((one, n) => {
        const [who, word] = Array.isArray(one) ? one : [null, one];
        const right = who ? who !== lead : n % 2;
        const color = right ? tone.type : tone.accent;
        const h = step * .7;
        const w = Math.min(.7 + probe.measureText(word).width / 100 * h * .6, cap);
        const rig = new T.Group();
        const body = cast(new T.Mesh(new T.ExtrudeGeometry(bubble(w, h, right), { depth: .1, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 4, curveSegments: 10 }), new T.MeshPhysicalMaterial({ color, roughness: .4, clearcoat: .6, clearcoatRoughness: .3 })));
        const text = decal(w - .3, h * .74, paint(Math.round((w - .3) * 240), Math.round(h * .74 * 240), (g, cw, ch) => {
            g.fillStyle = dark(color) ? tone.paper : tone.ink;
            write(g, word, { font: plain, size: ch * .56, room: cw, tall: ch * .9, x: cw / 2, align: "center", middle: true });
        }));
        text.position.z = .142;
        rig.add(body, text);
        rig.userData = { x: (right ? 1 : -1) * (edge - w / 2), y: mid + ((said.length - 1) / 2 - n) * step, turn: (rand(n) - .5) * .2 };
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

sets.award = ({ top, award, tint, party }, tone) => {
    const scene = base(tone, { wall: true, reach: 5 });
    const cups = row(scene, top, award, tint, tone, { w: 1.3, h: 3.6 });
    const rain = party ? confetti(scene, tone, .9) : null;
    return {
        scene, frame: [cups.wide + .7, 4.5], at: [0, 0, 0], view: [.1, .05, 1], deep: 1.4, lens: 3,
        update(t) {
            cups.update(t);
            rain?.(t);
        },
    };
};

sets.awards = ({ items, wide }, tone) => {
    const scene = base(tone, { wall: true, reach: 8 });
    const cols = wide ? Math.ceil(items.length / 2) : 3;
    const rows = Math.ceil(items.length / cols);
    const [pitch, rise] = [1.75, 1.8];
    const cups = [...items].sort((a, b) => b.size - a.size).map((one, n) => {
        const line = Math.floor(n / cols);
        const mates = Math.min(cols, items.length - line * cols);
        const cup = prize(one.name, one.award, one.tint, tone, { w: 1.3 * one.size, h: 3.6 * one.size, x: (n % cols - (mates - 1) / 2) * pitch, y: ((rows - 1) / 2 - line) * rise - 1.8 * (1 - one.size), deep: line * 1.5, from: .2 + n * .12, done: true });
        scene.add(cup.rig);
        return cup;
    });
    const rain = confetti(scene, tone, 1, cols * pitch);
    return {
        scene, frame: [cols * pitch + 1.9, 5.1 + (rows - 1) * rise], at: [0, -.1, (rows - 1) * .75], view: [.1, .12, 1], deep: 1.2, lens: 3,
        update(t) {
            for (const cup of cups) cup.update(t);
            rain(t);
        },
    };
};

sets.talk = ({ words: said, name, award, tint, top = [name] }, tone) => {
    if (award && !said.length) return sets.award({ top, award, tint, party: true }, tone);
    const scene = base(tone, { wall: true, reach: 4.5 });
    const step = Math.min(.86, 4.9 / said.length);
    const cups = award ? row(scene, top, award, tint, tone, { w: 1.45, h: 4.1, from: .2 }) : null;
    const edge = cups ? cups.wide / 2 + 2.75 : 2;
    const pop = chat(scene, said, tone, { step, edge, cap: cups ? 2.2 : 3.5, from: cups ? 1 : 0 });
    return {
        scene, frame: [edge * 2 + .3, said.length * step + .3], at: [0, -.1, 0], view: [.1, .04, 1], deep: cups ? 1.5 : .44,
        update(t) {
            pop(t);
            cups?.update(t);
        },
    };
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
        const mark = imprint(stampMap(stamps[book.title], tone), .98, .31, w / 2 - .66, h / 2 - (176 + (n + .5) * row) / ch * h, .09, (x) => .007 + .05 * (x / (w / 2)) ** 2);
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
            marks.forEach((mark, n) => dab(mark, (t - 3 - n * .5) / .6));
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

const fibre = paint(256, 256, (g, w, h) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    for (let n = 0; n < 2600; n++) {
        const [x, y, turn, long] = [rand(n + .4) * w, rand(n + .6) * h, rand(n + .8) * 7, 3 + rand(n + .9) * 9];
        g.strokeStyle = `rgba(${rand(n) < .5 ? "0, 0, 0" : "255, 255, 255"}, ${.05 + rand(n + .2) * .1})`;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(turn) * long, y + Math.sin(turn) * long);
        g.stroke();
    }
});
fibre.wrapS = fibre.wrapT = T.RepeatWrapping;
fibre.repeat.set(3, 1.6);
fibre.colorSpace = T.NoColorSpace;

const blot = paint(128, 128, (g, w, h) => {
    g.shadowColor = "#000";
    g.shadowBlur = 22;
    g.shadowOffsetX = w * 2;
    g.fillRect(-w * 2 + 30, 34, w - 60, h - 68);
});

function noteMap(title, fill, ink, label, seed) {
    const text = { mid: label ? .58 : .5 };
    const map = paint(800, 414, (g, w, h) => {
        g.fillStyle = fill;
        g.fillRect(0, 0, w, h);
        for (let n = 0; n < 8; n++) {
            const [x, y, r] = [rand(seed * 9 + n) * w, rand(seed * 9 + n + .5) * h, 120 + rand(seed * 9 + n + .7) * 200];
            const tint = n % 2 ? "255, 255, 255" : "90, 60, 30";
            const fade = g.createRadialGradient(x, y, 0, x, y, r);
            fade.addColorStop(0, `rgba(${tint}, .07)`);
            fade.addColorStop(1, `rgba(${tint}, 0)`);
            g.fillStyle = fade;
            g.fillRect(0, 0, w, h);
        }
        grain(g, w, h);
        for (const [x0, y0, x1, y1] of [[0, 0, 26, 0], [w, 0, w - 26, 0], [0, 0, 0, 22], [0, h, 0, h - 22]]) {
            const fade = g.createLinearGradient(x0, y0, x1, y1);
            fade.addColorStop(0, "rgba(70, 45, 20, .16)");
            fade.addColorStop(1, "rgba(70, 45, 20, 0)");
            g.fillStyle = fade;
            g.fillRect(0, 0, w, h);
        }
        for (const [from, to, power] of [[w / 2 - 60, w / 2, .13], [w / 2 + 50, w / 2, -.2]]) {
            const fade = g.createLinearGradient(from, 0, to, 0);
            const tint = power > 0 ? "60, 40, 20" : "255, 255, 255";
            fade.addColorStop(0, `rgba(${tint}, 0)`);
            fade.addColorStop(1, `rgba(${tint}, ${Math.abs(power)})`);
            g.fillStyle = fade;
            g.fillRect(Math.min(from, to), 0, Math.abs(to - from), h);
        }
        g.fillStyle = ink;
        if (label) {
            g.globalAlpha = .62;
            write(g, label.toUpperCase(), { font: caps, size: h * .1, room: w * .6, tall: h * .12, x: w * .065, y: h * .085 });
            g.fillRect(w * .065, h * .215, w * .87, 2);
            g.globalAlpha = 1;
        }
        let [size, rows, room] = [h * .235, [], w * .78];
        for (; size > 20; size *= .94) {
            g.font = prose.replace("$", size);
            rows = wrap(g, title, room);
            if (rows.length * size * 1.16 <= h * (label ? .6 : .8) && rows.every((row) => g.measureText(row).width <= room)) break;
        }
        while (room > w * .3 && wrap(g, title, room * .95).length === rows.length) room *= .95;
        rows = wrap(g, title, room);
        g.textAlign = "center";
        g.textBaseline = "alphabetic";
        rows.forEach((row, n) => g.fillText(row, w / 2, h * text.mid + g.measureText("Н").actualBoundingBoxAscent / 2 + (n - (rows.length - 1) / 2) * size * 1.16));
        Object.assign(text, { wide: Math.max(...rows.map((row) => g.measureText(row).width)) / w, tall: rows.length * size * 1.16 / h });
    });
    map.userData = text;
    return map;
}

function slip(w, d, top, back, seed) {
    const shape = new T.BoxGeometry(w, .012, d, 14, 1, 6);
    const spots = shape.attributes.position;
    const edge = solid("#e4dbc6", .9);
    const fold = .03 + rand(seed + .1) * .03;
    const curl = .05 + rand(seed + .2) * .1;
    const [cx, cz] = [rand(seed + .3) < .5 ? -1 : 1, rand(seed + .4) < .5 ? -1 : 1];
    const [skew, taper] = [(rand(seed + .5) - .5) * .05, (rand(seed + .6) - .5) * .05];
    for (let n = 0; n < spots.count; n++) {
        const x = spots.getX(n) / (w / 2);
        const z = spots.getZ(n) / (d / 2);
        spots.setXYZ(n, spots.getX(n) + z * skew, spots.getY(n) + fold * Math.abs(x) + .01 * Math.abs(z) + curl * Math.max(0, x * cx) ** 3 * Math.max(0, z * cz) ** 2, spots.getZ(n) * (1 + taper * x));
    }
    shape.computeVertexNormals();
    return cast(new T.Mesh(shape, [edge, edge, top, back, edge, edge]));
}

function inked(map, trace) {
    const board = map.image;
    const g = board.getContext("2d");
    const clean = document.createElement("canvas");
    let drawn = 0;
    clean.width = board.width;
    clean.height = board.height;
    clean.getContext("2d").drawImage(board, 0, 0);
    return (k) => {
        const step = Math.round(clamp(k) * 36);
        if (step === drawn) return;
        drawn = step;
        g.drawImage(clean, 0, 0);
        if (step) trace(g, board.width, board.height, step / 36);
        map.needsUpdate = true;
    };
}

function lot({ notes, hit, label }, tone) {
    const night = dark(tone.field);
    const scene = base(tone, { reach: 7, shade: night ? .2 : .34 });
    const [w, d] = [1.62, .84];
    const [px, pz, gap] = [w * 1.07, d * 1.13, .6];
    const votes = new Map();
    for (const [title, times] of notes) votes.set(title, (votes.get(title) || 0) + times);
    const packs = [...votes].sort((a, b) => b[1] - a[1]);
    const tints = [tone.hue, tone.ink, tone.sea].filter((color) => color !== tone.field);
    const blank = packs[0][1] < 2 ? tints[0] : tone.field === tone.paper ? "#fffaf0" : tone.paper;
    const field = new T.Color(tone.field);
    const patch = new T.PlaneGeometry(w * 1.3, d * 1.5);
    const list = [];
    const tags = [];
    const bump = (x) => Math.sin(Math.PI * clamp(x)) ** 2;
    const pen = (g, points, k, wide) => {
        g.strokeStyle = tone.jam;
        g.lineCap = "round";
        for (let n = 1; n < Math.max(2, Math.ceil(points.length * k)); n++) {
            g.lineWidth = wide * (.5 + .5 * Math.sin(Math.PI * Math.min(n / points.length * 1.12 + .12, 1)) ** .5);
            g.beginPath();
            g.moveTo(...points[n - 1]);
            g.lineTo(...points[n]);
            g.stroke();
        }
    };
    packs.forEach(([title, times], pack) => {
        const fill = times > 1 ? tints[pack % tints.length] : blank;
        const print = (seed) => noteMap(title, fill, dark(fill) ? tone.paper : tone.ink, label, seed);
        let same = null;
        for (let k = 0; k < times; k++) {
            const n = list.length;
            const map = k < times - 1 ? same ||= print(n + 1) : print(n + 1);
            const top = new T.MeshStandardMaterial({ map, bumpMap: fibre, bumpScale: .5, roughness: .92 });
            const mesh = slip(w, d, top, solid(fill, .95), n + 1);
            const shade = flat(new T.Mesh(patch, new T.MeshBasicMaterial({ map: blot, color: 0, transparent: true, depthWrite: false })), 0, .004, 0);
            scene.add(mesh, shade);
            list.push({ mesh, shade, top, map, pack, n, pale: !dark(fill), won: title === hit && k === times - 1, from: n * .07, side: n % 2 ? 1 : -1, x: 0, y: 0, z: 0, yaw: 0, turn: 0 });
        }
        if (times > 1) {
            const tag = cast(flat(new T.Mesh(new T.CircleGeometry(.33, 48), new T.MeshStandardMaterial({ roughness: .8, map: paint(256, 256, (g, cw) => {
                g.fillStyle = tone.type;
                g.fillRect(0, 0, cw, cw);
                g.fillStyle = g.strokeStyle = tone.field;
                g.lineWidth = cw * .075;
                g.beginPath();
                for (const dir of [1, -1]) {
                    g.moveTo(cw * .2, cw * (.53 - dir * .11));
                    g.lineTo(cw * .42, cw * (.53 + dir * .11));
                }
                g.stroke();
                g.textBaseline = "alphabetic";
                g.scale(.78, 1);
                g.font = caps.replace("$", cw * .6);
                g.fillText(times, cw * .62, cw * .715);
            }) })), 0, 0, 0));
            tag.rotation.z = .16;
            scene.add(tag);
            tags.push({ tag, pack });
        }
    });
    const lead = list.find((one) => one.won);
    const settle = list.length * .07 + .9;
    const hero = { x: 0, y: .6, z: 0, grow: 1.5 };
    const shot = { x: 0, z: 0, zoom: 1 };
    const ghost = lead && flat(decal(w, d, paint(400, 208, (g, cw, ch) => {
        g.strokeStyle = tone.type;
        g.lineWidth = 5;
        g.setLineDash([16, 13]);
        g.strokeRect(8, 8, cw - 16, ch - 16);
    })), 0, .006, 0);
    const ring = lead && inked(lead.map, (g, cw, ch, k) => {
        const points = [];
        const { wide, tall, mid } = lead.map.userData;
        const [rx, ry] = [Math.min(wide / 2 + .1, .465), Math.min(tall / 2 + .11, .385)];
        for (let n = 0; n <= 70; n++) {
            const turn = -2.5 + n / 70 * Math.PI * 2.16;
            points.push([cw * (.5 + (rx + .012 * Math.sin(turn * 2 + 1)) * Math.cos(turn)), ch * (Math.min(mid, .995 - ry) + (ry - n * .0006 + .02 * Math.sin(turn * 3)) * Math.sin(turn))]);
        }
        pen(g, points, k, 13);
    });
    const bits = lead && cast(new T.InstancedMesh(new T.PlaneGeometry(.12, .065), new T.MeshStandardMaterial({ color: "#fff", roughness: .8, side: T.DoubleSide }), 60));
    const spot = new T.Object3D();
    const hops = [];
    if (lead) {
        const beats = [0, .1, .22, .37, .55, .78];
        const hues = [tone.jam, tone.hue, tone.paper, tone.sea].filter((color) => color !== tone.field).map((color) => new T.Color(color));
        let last = -1;
        beats.forEach((beat, j) => {
            let n = j === beats.length - 1 ? lead.n : Math.floor(rand(j * 7 + list.length) * list.length);
            if (n === last || (n === lead.n && j < beats.length - 1)) n = (n + 1 + (lead.n === (n + 1) % list.length)) % list.length;
            hops.push([list[n], settle + .1 + beat]);
            last = n;
        });
        for (let n = 0; n < 60; n++) bits.setColorAt(n, hues[n % hues.length]);
        scene.add(ghost, bits);
    } else {
        for (const one of list) one.strike = inked(one.map, (g, cw, ch, k) => {
            const { wide, tall, mid } = one.map.userData;
            const points = [];
            for (let n = 0; n <= 24; n++) points.push([cw * (.46 - wide / 2 + n / 24 * (wide + .08)), ch * (mid + (.5 - n / 24) * (tall * .62 + .06) + Math.sin(n / 24 * Math.PI) * (rand(one.n + .7) - .5) * .08)]);
            pen(g, points, k, 24);
        });
    }
    const pull = lead ? hops[hops.length - 1][1] : 0;
    const plan = (wide, high, beside) => {
        let best = null;
        for (const down of [true, false]) {
            for (let len = 1; len <= list.length; len++) {
                const cells = [];
                let [line, seat, torn] = [0, 0, 0];
                for (const [, times] of packs) {
                    if (seat && times > 1 && times <= len && seat + times > len) [line, seat] = [line + 1, 0];
                    if (times > len && times % len) torn++;
                    for (let k = 0; k < times; k++, seat++) {
                        if (seat === len) [line, seat] = [line + 1, 0];
                        cells.push(down ? [line, seat] : [seat, line]);
                    }
                }
                const cols = Math.max(...cells.map(([col]) => col)) + 1;
                const rows = Math.max(...cells.map(([, row]) => row)) + 1;
                const [bw, bd] = [(cols - 1) * px + w, (rows - 1) * pz + d];
                const grow = beside ? Math.min(Math.max(bd / d * .8, 1.4), 2) : 1.5;
                const fw = !lead ? bw : beside ? bw + gap + w * grow : Math.max(bw, w * grow);
                const fd = !lead ? bd : beside ? Math.max(bd, d * grow) : bd + gap * 1.3 + d * grow;
                const scale = Math.min(wide / (fw + .5), high / (fd * .82 + .8));
                const score = scale * .86 ** torn;
                if (!best || score > best.score * 1.03) best = { score, scale, cells, bw, bd, fw, fd, grow };
            }
        }
        return best;
    };
    const arrange = (wide, high, beside) => {
        const { scale, cells, bw, bd, fw, fd, grow } = plan(wide, high, beside);
        const [left, back] = [-fw / 2 + (beside ? 0 : (fw - bw) / 2) + w / 2, -fd / 2 + (beside ? (fd - bd) / 2 : 0) + d / 2];
        const mids = packs.map((_, pack) => {
            const own = cells.filter((_, n) => list[n].pack === pack);
            return [own.reduce((sum, [col]) => sum + col, 0) / own.length, own.reduce((sum, [, row]) => sum + row, 0) / own.length];
        });
        list.forEach((one, n) => {
            const [col, row] = cells[n];
            const [mx, mz] = mids[one.pack];
            one.x = left + (col + (mx - col) * .09) * px + (rand(n + .15) - .5) * .07;
            one.z = back + (row + (mz - row) * .1) * pz + (rand(n + .25) - .5) * .06;
            one.y = .012 + cells.slice(0, n).filter((_, k) => list[k].pack === one.pack).length * .028;
            one.yaw = (rand(n + .35) - .5) * .13;
        });
        for (const { tag, pack } of tags) {
            const own = list.filter((one) => one.pack === pack);
            tag.userData = { x: Math.max(...own.map((one) => one.x)) + w / 2 - .1, y: Math.max(...own.map((one) => one.y)) + .2, z: Math.min(...own.map((one) => one.z)) - d / 2 + .12 };
        }
        [...list].sort((a, b) => Math.round((a.z - b.z) * 2) || a.x - b.x).forEach((one, turn) => (one.turn = turn));
        Object.assign(hero, { grow, x: beside ? fw / 2 - w * grow / 2 : 0, z: (beside ? .3 : fd / 2 - d * grow / 2 + .1) });
        Object.assign(shot, { x: left - w / 2 + bw / 2, z: back - d / 2 + bd / 2, zoom: lead ? Math.min(wide / (bw + .5), high / (bd * .82 + .8), scale * 1.3) / scale : 1 });
        return scale;
    };
    let seen = "";
    let scale = arrange(1100, 370, true);
    return {
        scene, frame: [736 / scale, 370 / scale], at: [0, .1, 0], view: [.06, 1, .66], deep: 0, lens: 1.3,
        update(t) {
            const { box, page } = this;
            const key = `${box.offsetWidth} ${box.offsetHeight} ${page.clientWidth}`;
            const roomy = page.clientWidth > box.offsetWidth * 1.3;
            if (key !== seen) {
                seen = key;
                scale = arrange(roomy ? Math.min(page.clientWidth * .8, box.offsetWidth * 1.6) : box.offsetWidth, Math.max(box.offsetHeight, 120), roomy);
            }
            const f = lead ? sway((t - pull) / 1.15) : 0;
            const pan = lead ? 1 - sway((t - pull + .25) / 1.5) : 0;
            const near = scale * (1 + (shot.zoom - 1) * pan);
            const last = list.length - 1;
            this.frame = [box.offsetWidth / near, box.offsetHeight / near];
            this.at = [shot.x * pan, .1, shot.z * pan];
            list.forEach((one, n) => {
                const { mesh, shade, top, side } = one;
                const fall = 1 - out((t - one.from) / 1.1);
                const wait = settle + .1 + one.turn * .36;
                const hope = !lead && one.turn === last ? bump((t - wait - 2.1) / 1.3) : 0;
                const hop = lead ? hops.reduce((sum, [who, at]) => sum + (who === one ? bump((t - at) / .36) : 0), 0) : bump((t - wait) / .5);
                const slump = !lead && one.turn === last ? sway((t - wait - 2.6) / .8) * .22 : 0;
                const mine = one === lead ? f : 0;
                const fade = lead ? one === lead ? 0 : sway((t - pull - .15) / 1) : sway((t - wait - .42) / .7);
                const lift = fall * 3.4 + hop * (lead ? .26 : .32) + hope * .55 + slump * .15 + Math.sin(mine * Math.PI) * .75 + mine * (hero.y + Math.sin(t * 1.1) * .03);
                const x = one.x + fall * side * .45 + Math.sin(fall * 9 + n) * fall * .18 + (hero.x - one.x) * mine;
                const z = one.z - fall * .6 + (hero.z - one.z) * mine;
                mesh.visible = shade.visible = t > one.from;
                mesh.position.set(x, one.y * (1 - mine) + lift, z);
                mesh.rotation.set(fall * side * 1.3 + Math.sin(fall * 7) * fall * .3 - hop * (lead ? .2 : .1) - hope * .3 + mine * (.42 + Math.sin(t * .8) * .025) - Math.sin(mine * Math.PI) * .4, one.yaw * (1 - mine) + slump + fall * side * -.9 + Math.sin(mine * Math.PI) * .45 + mine * (-.04 + Math.sin(t * .6) * .035), fall * side * .5 + Math.sin(mine * Math.PI) * .12 + hope * .1);
                mesh.scale.setScalar(1 + (hero.grow - 1) * mine + hop * .07);
                shade.position.set(x + lift * .42, .004, z - lift * .5);
                shade.scale.setScalar((1 + lift * .45) * (1 + (hero.grow - 1) * mine));
                shade.rotation.z = mesh.rotation.y;
                shade.material.opacity = (night ? .6 : .3) / (1 + lift * 2.4);
                const wash = fade * (!lead ? .07 : one.pale ? .16 : .05);
                top.color.setScalar(1 - wash);
                top.emissive.copy(field).multiplyScalar(wash).addScalar(lead ? hop * .07 : 0);
                one.strike?.((t - wait - .3) / .26);
            });
            for (const { tag } of tags) {
                const k = (t - settle + .25) / .7;
                tag.visible = k > 0;
                tag.position.set(tag.userData.x, tag.userData.y, tag.userData.z);
                tag.scale.setScalar(Math.max(land(k), .001));
            }
            if (!lead) return;
            ghost.position.set(lead.x, .006, lead.z);
            ghost.rotation.z = lead.yaw;
            ghost.material.opacity = f * .55;
            ring(sway((t - pull - .85) / .55));
            this.deep = f * (hero.x * .05 + hero.y * .83 + hero.z * .55);
            for (let n = 0; n < 60; n++) {
                const air = t - pull - 1 - rand(n + .1) * .25;
                const drag = 1 - Math.exp(-1.7 * Math.max(air, 0));
                const turn = rand(n + .2) * 6.28;
                const far = .1 + rand(n + .3) ** 2 * .9;
                const high = Math.max(hero.y + .1 + (1.4 + rand(n + .4) * 1.6) * drag - Math.max(air, 0) * (.9 + rand(n + .5) * .5), .02 + n * .0004);
                const spin = clamp((high - .03) * 4) * air;
                spot.position.set(hero.x + Math.cos(turn) * (w * hero.grow / 2 * (.8 + drag * .2) + far * drag), high, hero.z - .3 + Math.sin(turn) * (d * hero.grow / 2 * (.8 + drag * .2) + far * drag));
                spot.rotation.set(-Math.PI / 2 + spin * (3 + rand(n + .6) * 4), spin * 2, n * 1.7 + spin * 3);
                spot.scale.setScalar(air > 0 ? 1 : 0);
                spot.updateMatrix();
                bits.setMatrixAt(n, spot.matrix);
            }
            bits.instanceMatrix.needsUpdate = true;
        },
    };
}

sets.luck = ({ people, hit }, tone) => {
    const scene = base(tone, { reach: 6 });
    const wide = innerWidth > innerHeight;
    const [long, thick, deep, gap] = [1.45, .42, 1.05, .24];
    const rows = wide ? [people.map((_, n) => n)] : [[1, 0, 2].filter((n) => people[n]), people.map((_, n) => n).slice(3)];
    const deepen = (color, mix) => `#${new T.Color(color).lerp(new T.Color(tone.ink), mix).getHexString()}`;
    const shades = [tone.paper, tone.jam, tone.rose, tone.sea, tone.ink, tone.sun, deepen(tone.sea, .55), deepen(tone.jam, .5)].filter((color) => color !== tone.field);
    const titles = [...new Set(people.flatMap(([, own]) => own))];
    const tints = new Map(titles.map((title) => [title, people.filter(([, own]) => own.includes(title)).length]).sort((a, b) => b[1] - a[1]).map(([title], n) => [title, shades[n % shades.length]]));
    const list = [];
    const cards = [];
    rows.forEach((row, r) => row.forEach((who, c) => {
        const [name, own] = people[who];
        const x = (c - (row.length - 1) / 2) * (long + gap);
        const z = rows.length > 1 ? (r - .5) * 4.4 : 0;
        const fill = name === hit ? tone.ink : tone.paper;
        const edge = solid(fill, .9);
        const card = cast(new T.Mesh(new T.BoxGeometry(long - .1, .42, .014).translate(0, .21, 0), [edge, edge, edge, edge, new T.MeshStandardMaterial({
            roughness: .88,
            map: paint(620, 194, (g, cw, ch) => {
                g.fillStyle = fill;
                g.fillRect(0, 0, cw, ch);
                grain(g, cw, ch);
                g.fillStyle = name === hit ? tone.paper : tone.ink;
                write(g, name, { font: prose, size: 104, room: cw * .68, tall: ch * .8, x: 34, y: ch * .08, middle: true });
                write(g, String(own.length), { font: caps, size: 150, room: 150, tall: ch * .9, x: cw - 34, y: ch * .05, align: "right", middle: true });
            }),
        }), edge]));
        card.userData = { x, z: z + deep / 2 + .95, from: .1 + c * .1 + r * .2, lead: name === hit };
        scene.add(card);
        cards.push(card);
        own.forEach((title, level) => {
            const color = tints.get(title);
            const item = book({ w: thick - .02, h: long, d: deep, color, soft: true, spine: spineMap(title, color, dark(color) ? tone.paper : tone.ink, long, thick, true) });
            item.rotation.z = -Math.PI / 2;
            item.userData = { x: x + (rand(who * 5 + level + 1) - .5) * .03, y: thick * (level + .5), z: z + (rand(who * 3 + level + 2) - .5) * .04, turn: (rand(who * 11 + level + 4) - .5) * .035, from: .55 + level * .6 + c * .09 + r * .25, top: level === own.length - 1 };
            scene.add(item);
            list.push(item);
        });
    }));
    return {
        scene, frame: wide ? [people.length * (long + gap) + .8, 2.8] : [3 * (long + gap) + .2, 5.4], at: wide ? [0, .75, .5] : [0, 0, -.8], view: wide ? [.08, .46, 1] : [.05, .66, 1], deep: .5,
        update(t) {
            for (const item of list) {
                const { x, y, z, turn, from, top } = item.userData;
                const k = (t - from) / .7;
                item.visible = k > 0;
                item.position.set(x, y + 2.2 * (1 - clamp(k) ** 2) + (k > 1 ? Math.abs(Math.sin((k - 1) * 6)) * Math.exp((1 - k) * 4) * .07 : 0), z);
                item.rotation.y = turn + (1 - out(k)) * .4 + (top ? Math.sin(t * .7 + x) * .012 : 0);
            }
            for (const card of cards) {
                const { x, z, from, lead } = card.userData;
                const k = (t - from) / 1;
                const nod = lead ? Math.exp(-3 * Math.max(t - 3.4, 0)) * Math.sin(Math.max(t - 3.4, 0) * 11) : 0;
                card.visible = k > 0;
                card.position.set(x, nod ** 2 * .12, z);
                card.rotation.x = -Math.PI / 2 + land(k) * (Math.PI / 2 - .3) + nod * .25;
            }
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
                if (weight > 0.) sum += textureLod(map, uv, 0.) * weight;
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
        ready(scene, camera) {
            renderer.setRenderTarget(main);
            renderer.compile(scene, camera);
            renderer.setRenderTarget(null);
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
    const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: false });
    const camera = new T.PerspectiveCamera(FOV, 1, .1, 200);
    const mirror = new T.PMREMGenerator(renderer);
    const env = mirror.fromScene(room(), .03).texture;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const tilt = { x: 0, y: 0, tx: 0, ty: 0, rest: null };
    const lens = film(renderer);
    let now = null;
    let live = null;
    let last = 0;
    let sharp = 2;
    let slow = 0;
    let shot = 0;
    await Promise.all([document.fonts.load('italic 600 20px "Literata"', "Клуб"), document.fonts.load('900 20px "Roboto Flex"', "Клуб")]);
    lamps = mirror.fromScene(room([.2, .2, .22], [[14, 12, -17, -10, 14, 3.2], [12, 16, 17, -2, -17, 2.6], [30, 10, 0, 12, -21, 2.4], [6, 22, 14, 6, 16, 3]]), .02).texture;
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
        if (time - shot < 9.5) return;
        shot = time;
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
            lens.ready(set.scene, camera);
            set.scene.traverse((one) => {
                for (const material of [one.material || []].flat()) for (const map of Object.values(material)) if (map?.isTexture) renderer.initTexture(map);
            });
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
