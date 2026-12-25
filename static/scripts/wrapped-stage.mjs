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

const leaves = paint(64, 64, (g) => {
    g.fillStyle = "#f1e9d6";
    g.fillRect(0, 0, 64, 64);
    for (let y = 1; y < 64; y += 2) {
        g.fillStyle = `rgba(60, 40, 20, ${.08 + rand(y) * .16})`;
        g.fillRect(0, y, 64, 1);
    }
});

function book({ w, h, d, color, spine, front }) {
    const group = new T.Group();
    const coat = { roughness: .5, clearcoat: .55, clearcoatRoughness: .3 };
    const skin = new T.MeshPhysicalMaterial({ color, ...coat });
    const paper = new T.MeshStandardMaterial({ map: leaves, roughness: .95 });
    const board = .045;
    const inset = .05;
    const face = (map) => new T.MeshPhysicalMaterial({ map, ...coat });
    const side = (dir) => {
        const mesh = cast(new T.Mesh(new T.BoxGeometry(board, h, d), [front && dir > 0 ? face(front) : skin, skin, skin, skin, skin, skin]));
        mesh.position.x = dir * (w / 2 - board / 2);
        return mesh;
    };
    const hinge = cast(new T.Mesh(new T.BoxGeometry(w - board * 2, h, board), [skin, skin, skin, skin, spine ? face(spine) : skin, skin]));
    const block = cast(new T.Mesh(new T.BoxGeometry(w - board * 2, h - inset * 2, d - board - inset), paper));
    hinge.position.z = d / 2 - board / 2;
    block.position.z = -inset / 2;
    group.add(side(1), side(-1), hinge, block);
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
        const scene = base(tone, { reach: 5 });
        const thick = Math.min(.62, 4.6 / names.length);
        const list = names.map(([name, votes], n) => {
            const color = tone.set[(n * 2 + 1) % tone.set.length];
            const long = 3.5 + rand(n + 2) * .5;
            const item = book({ w: thick - .03, h: long, d: 2.1, color, spine: spineMap(votes > 1 ? `${name} ×${votes}` : name, color, dark(color) ? tone.paper : tone.ink, long, thick, true) });
            item.rotation.z = -Math.PI / 2;
            item.userData = { x: (rand(n + 5) - .5) * .5, y: thick * (n + .5), turn: (rand(n + 9) - .5) * .24 };
            scene.add(item);
            return item;
        });
        return {
            scene, frame: [4.9, thick * names.length + 1], at: [0, thick * names.length / 2 + .1, 0], view: [.2, .3, 1],
            update(t) {
                list.forEach((item, n) => {
                    const k = (t - n * .24) / 1.1;
                    const { x, y, turn } = item.userData;
                    item.visible = k > 0;
                    item.position.set(x + Math.sin(t * .8 + n * .9) * .05 * n / list.length, y + (1 - land(k)) * 3.4, 0);
                    item.rotation.y = turn + (1 - out(k)) * .5 + Math.sin(t * .6 + n * 1.3) * .06;
                });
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

    ring({ count, title }, tone) {
        const scene = base(tone, { reach: 4, night: true });
        const table = cast(new T.Mesh(new T.CylinderGeometry(1.5, 1.5, .14, 96), new T.MeshPhysicalMaterial({ color: "#3a2f28", roughness: .3, clearcoat: .8, clearcoatRoughness: .2 })));
        const tome = book({
            w: .2, h: 1.15, d: .82, color: tone.type,
            front: paint(328, 460, (g, cw, ch) => {
                g.fillStyle = tone.type;
                g.fillRect(0, 0, cw, ch);
                g.fillStyle = tone.accent;
                g.fillRect(0, ch * .82, cw, ch * .18);
                g.fillStyle = tone.field;
                g.fillRect(0, ch * .82 - 4, cw, 8);
                write(g, title.toUpperCase(), { font: caps, size: ch * .15, room: cw * .8, tall: ch * .6, x: cw * .1, y: ch * .1, gap: .96 });
            }),
        });
        const lay = new T.Group();
        const lamp = new T.PointLight(0xffb45a, 0, 12, 1.6);
        const halo = paint(128, 128, (g) => {
            const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
            fade.addColorStop(0, "rgba(255, 214, 140, 1)");
            fade.addColorStop(.3, "rgba(255, 170, 70, .4)");
            fade.addColorStop(1, "rgba(255, 140, 40, 0)");
            g.fillStyle = fade;
            g.fillRect(0, 0, 128, 128);
        });
        const tall = .62;
        const stick = new T.CylinderGeometry(.05, .06, tall, 24).translate(0, tall / 2, 0);
        const fire = new T.LatheGeometry([[0, 0], [.03, .03], [.04, .08], [.026, .15], [0, .23]].map(([x, y]) => new T.Vector2(x, y)), 16);
        table.position.y = .07;
        tome.rotation.z = Math.PI / 2;
        lay.rotation.y = -Math.PI / 2;
        lay.position.set(0, .24, .05);
        lay.add(tome);
        lamp.position.set(0, 1.6, 0);
        scene.add(table, lay, lamp);
        const list = Array.from({ length: count }, (_, n) => {
            const turn = (n + .5) / count * Math.PI * 2;
            const wax = cast(new T.Mesh(stick, new T.MeshStandardMaterial({ color: tone.paper, roughness: .6, emissive: 0xff9a3c, emissiveIntensity: 0 })));
            const flame = new T.Mesh(fire, new T.MeshBasicMaterial({ color: new T.Color(3, 2.1, 1) }));
            const glow = new T.Sprite(new T.SpriteMaterial({ map: halo, blending: T.CustomBlending, blendSrc: T.SrcAlphaFactor, blendDst: T.OneFactor, blendSrcAlpha: T.OneFactor, blendDstAlpha: T.OneFactor, depthWrite: false, transparent: true }));
            wax.position.set(Math.sin(turn) * 1.26, .14, -Math.cos(turn) * 1.26);
            flame.position.set(wax.position.x, .14 + tall + .015, wax.position.z);
            glow.position.copy(flame.position).setY(flame.position.y + .1);
            scene.add(wax, flame, glow);
            return { wax, flame, glow };
        });
        return {
            scene, frame: [3.5, 2.7], at: [0, .42, 0], view: [0, .6, 1],
            update(t) {
                let lit = 0;
                list.forEach(({ wax, flame, glow }, n) => {
                    const k = out((t - .7 - n * .15) / .7);
                    const flick = 1 + Math.sin(t * 9 + n * 2.1) * .06 + Math.sin(t * 23 + n) * .03;
                    lit += k;
                    wax.visible = t > 0;
                    wax.scale.y = out((t - n * .04) / .8) || .001;
                    flame.visible = k > 0;
                    flame.scale.set(k, k * flick, k);
                    glow.scale.setScalar(k * (.4 + flick * .12));
                    glow.material.opacity = k * .6;
                    wax.material.emissiveIntensity = k * .22;
                });
                lamp.intensity = lit * .28 * (1 + Math.sin(t * 7) * .03);
                table.visible = lay.visible = t > 0;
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
