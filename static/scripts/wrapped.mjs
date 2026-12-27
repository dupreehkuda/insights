import { beatOf, crowd, el, lasts, load, plural, questions, resolve } from "./wrapped-core.mjs";
import { desk } from "./wrapped-host.mjs";
import { cue, setting, settings } from "./wrapped-settings.mjs";
import { soundtrack } from "./wrapped-sound.mjs";

const root = document.documentElement;
const bars = document.getElementById("bars");
const feed = document.getElementById("feed");
const key = location.pathname.split("/")[2];
const admin = new URLSearchParams(location.search).get("admin");
const api = `/api/wrapped/${encodeURIComponent(key)}`;
let respondent = localStorage.getItem("wrappedRespondent");
if (!respondent) localStorage.setItem("wrappedRespondent", (respondent = crypto.randomUUID()));
let studio = null;
let ink = null;
const [content, state] = await Promise.all([
    load(key),
    fetch(`${api}?respondent=${respondent}${admin ? `&admin=${encodeURIComponent(admin)}` : ""}`).then((res) => (res.ok ? res.json() : null), () => null).then((got) => {
        if (got?.results) studio = import("./wrapped-stage.mjs").then((mod) => ((ink = mod.stampArt), mod.studio())).catch(() => null);
        return got;
    }),
    new Promise((done) => (function check() { getComputedStyle(feed).position === "fixed" ? done() : setTimeout(check, 30); })()),
    (async () => {
        for (let tries = 0; tries < 30 && !(await document.fonts.load('900 100px "Roboto Flex"', "Глава 2026")).length; tries++) await new Promise((done) => setTimeout(done, 100));
    })(),
]);
if (!content || !state) {
    feed.append(el("p", "lost", "Страница не открылась. Проверьте, что ссылка скопирована целиком, и обновите страницу."));
    await new Promise(() => {});
}

const answers = state.answers;
const dishes = content.books.flatMap((book) => book.dishes || []);
const asks = questions(content, state.people);
const media = (name) => content.base + name;
const tones = ["sun", "paper", "sea", "jam", "rose"];
const smooth = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
const timed = !!state.results;
const who = { look: "b", hue: "rose", ask: { id: "me", title: "Кто вы?", people: state.people }, note: "Имя нужно, чтобы никто не ответил дважды: пунктиром отмечены те, кто уже ответил. Кто как ответил, не увидит никто." };
const survey = [
    { look: "c", hue: "sun", title: "Чем запомнился 2026", text: `${content.books.length} книг, ${dishes.length} блюд и один проектор. Ответьте на ${asks.length} ${plural(asks.length, "вопрос", "вопроса", "вопросов")}.`, action: "Начать опрос", shelf: true },
    who,
    ...asks.map((ask, n) => ({ look: "b", hue: ["sun", "sea", "jam", "rose"][n % 4], ask })),
    { look: "c", hue: "sun", done: true },
];
const deck = timed ? dress(resolve(content.wrapped, state, content.books)) : survey;
const stage = await studio;
const sets = new Map();
const queue = new Map();
const told = new Set();
const score = { hit: 0, all: 0 };
const room = desk(key);
const holds = new Map();
const notice = el("p", "notice");
let sending = false;
let started = !timed;
let entering = false;
let crowned = false;
let gliding = 0;
let takes = 0;
let sliding = false;
let muted = false;
let sound = null;
let wide = innerWidth;
let at = -1;

function dress(stories) {
    let hue = "mono";
    let turn = 0;
    return stories.map((story) => {
        if (story.kind === "chapter") {
            hue = story.hue;
            turn = 0;
            return { ...story, look: hue === "mono" ? "c" : "a" };
        }
        const looks = hue === "mono" ? "cb" : "bca";
        return { ...story, hue, look: story.look || looks[turn++ % looks.length] };
    });
}

function prized(story) {
    return deck.filter((one) => one.kind === "winner" || one.award).indexOf(story);
}

function art(cls, markup) {
    const box = el("span", cls);
    box.innerHTML = markup;
    return box;
}

function scene(page, kind, data, whole = false) {
    if (!stage) return null;
    const story = deck[pages.indexOf(page)];
    const look = getComputedStyle(page);
    const pick = (name) => look.getPropertyValue(name).trim();
    const tone = Object.fromEntries(["field", "type", "accent", "hue", "ink", "paper", "sun", "sea", "jam", "rose"].map((name) => [name, pick(`--${name}`)]));
    tone.set = ["sun", "paper", "sea", "jam", "rose", "ink"].map((name) => tone[name]).filter((color) => color !== tone.field);
    const set = stage.build(kind, data, tone, parseFloat(page.style.getPropertyValue("--beat")), story ? lasts(story) : 12);
    set.page = page;
    set.box = whole ? page : el("div", "scene");
    sets.set(page, set);
    return set.box;
}

function bubbles(words) {
    const chat = el("div", "chat");
    const lead = Array.isArray(words[0]) ? words[0][0] : null;
    words.forEach((one, n) => {
        const [who, word] = Array.isArray(one) ? one : [null, one];
        const bubble = el("span", `bubble${(who ? who !== lead : n % 2) ? " right" : ""}`, word);
        bubble.style.setProperty("--n", n);
        chat.append(bubble);
    });
    return chat;
}

function cameo(page, host) {
    const box = el("figure", "cameo");
    const video = el("video");
    const line = el("figcaption");
    const track = video.addTextTrack("subtitles", "Русский", "ru");
    video.src = media(host.clip);
    video.playsInline = true;
    video.preload = "auto";
    track.mode = "hidden";
    for (const [from, to, text] of host.lines) track.addCue(new VTTCue(from, to, text));
    track.addEventListener("cuechange", () => { line.textContent = track.activeCues[0]?.text || ""; });
    box.addEventListener("animationstart", (e) => {
        if (e.animationName !== "pop" || !page.classList.contains("live")) return;
        box.classList.remove("off");
        video.muted = muted;
        video.currentTime = 0;
        video.play().catch(() => {
            video.muted = true;
            video.play().catch(() => {});
        });
        cue("talk", { on: true });
    });
    video.addEventListener("ended", () => {
        box.classList.add("off");
        cue("talk", { on: false });
    });
    video.addEventListener("error", () => box.remove());
    box.append(video, line);
    page.append(box);
}

function say(text) {
    notice.textContent = text;
    notice.hidden = !text;
}

function rows(text, count) {
    const words = text.replace(/(^| )(\S{1,2}) (?=\S)/g, "$1$2 ").split(" ");
    let best;
    const walk = (from, left, list) => {
        if (left === 1) {
            const all = [...list, words.slice(from).join(" ")];
            const worst = Math.max(...all.map((row) => row.length));
            if (!best || worst < best.worst) best = { all, worst };
            return;
        }
        for (let to = from + 1; to <= words.length - left + 1; to++) walk(to, left - 1, [...list, words.slice(from, to).join(" ")]);
    };
    walk(0, Math.min(count, words.length), []);
    return best.all;
}

function stretch(line, room) {
    let low = 25;
    let top = 151;
    for (let k = 0; k < 7; k++) {
        const mid = (low + top) / 2;
        line.style.fontStretch = `${mid}%`;
        if (line.offsetWidth > room) top = mid;
        else low = mid;
    }
    line.style.fontStretch = `${low}%`;
    if (line.offsetWidth > room) line.style.fontSize = `${parseFloat(line.style.fontSize) * room / line.offsetWidth}px`;
}

function span(probe, text, wide) {
    probe.textContent = text;
    probe.style.fontSize = "100px";
    probe.style.fontStretch = `${wide}%`;
    return probe.offsetWidth / 100;
}

function fit(box, tall) {
    const room = box.clientWidth;
    const high = innerHeight * tall;
    const cap = innerHeight * .36;
    const probe = el("span");
    let best;
    box.classList.add("fitting");
    box.replaceChildren(probe);
    for (let count = 1; count <= 8; count++) {
        const list = rows(box.dataset.text, count);
        const range = list.map((row) => [Math.min(room / span(probe, row, 151), cap), Math.min(room / span(probe, row, 25), cap)]);
        const sizes = (level) => range.map(([low, top]) => Math.min(Math.max(level, low), top));
        const sum = (level) => sizes(level).reduce((total, size) => total + size * 1.06, 0);
        let low = 0;
        let top = cap;
        for (let k = 0; k < 20; k++) {
            const mid = (low + top) / 2;
            if (sum(mid) > high) top = mid;
            else low = mid;
        }
        const shrink = Math.min(1, high / sum(low));
        const picked = sizes(low).map((size) => size * shrink);
        const total = picked.reduce((all, size) => all + size, 0);
        const score = total * Math.sqrt(Math.min(...picked) / Math.max(...picked) * total / picked.length) * (shrink < 1 ? .5 : 1);
        if (!best || score > best.score) best = { list, picked, score };
        if (list.length < count) break;
    }
    box.replaceChildren(...best.list.map((row, n) => {
        const line = el("span", "", row);
        line.style.setProperty("--n", n);
        line.style.fontSize = `${best.picked[n]}px`;
        return line;
    }));
    for (const line of box.children) stretch(line, room);
    box.classList.remove("fitting");
}

function wall(page, text, tall, tag = "div") {
    const box = el(tag, "wall");
    box.dataset.text = text;
    box.setAttribute("aria-label", text);
    page.append(box);
    fit(box, tall);
    return box;
}

function num(page, text, tall) {
    const node = el("strong", "num", text);
    const style = getComputedStyle(page);
    const room = page.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    node.classList.add("fitting");
    page.append(node);
    node.style.fontSize = `${Math.min(Math.max(innerHeight * tall / .72, room / span(node, text, 151)), room / span(node, text, 25))}px`;
    stretch(node, room);
    node.classList.remove("fitting");
    if (/^\d+$/.test(text)) node.dataset.count = text;
}

function band(page, mark) {
    const box = el("header", "band");
    box.append(el("b", "", "Книжный клуб 2026"), el("i", "", mark));
    page.append(box);
}

function seal(ring, centre) {
    const box = art("seal", `<svg viewBox="0 0 120 120"><path id="ring" d="M60,60 m-45,0 a45,45 0 1,1 90,0 a45,45 0 1,1 -90,0" fill="none"/><text><textPath href="#ring" textLength="276">${ring} ✦ ${ring} ✦</textPath></text></svg>`);
    box.append(centre);
    return box;
}

function stamp(text, line) {
    const box = el("b", line ? "mark" : "stamp");
    box.setAttribute("aria-label", text);
    box.append(ink ? ink(text, getComputedStyle(root).getPropertyValue("--jam").trim(), line) : text);
    return box;
}

function shelf() {
    const row = el("div", "shelf");
    content.books.forEach((book, n) => {
        const spine = el("i", "spine");
        spine.dataset.tone = tones[n % tones.length];
        spine.style.cssText = `--n: ${n}; --h: ${book.tall}; --w: ${book.thick}`;
        spine.append(el("b", "", book.title));
        row.append(spine);
    });
    return row;
}

function view(page, story) {
    const box = el("div", "window");
    const shot = el("i");
    shot.style.backgroundImage = `url("${media(story.photo)}")`;
    box.append(shot);
    page.append(box);
    return box;
}

const kinds = {
    cover(page, story) {
        const box = view(page, { photo: story.poster });
        const video = el("video");
        video.src = media(story.video);
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        box.classList.add("film");
        box.append(video);
        page.append(seal(...story.seal));
        wall(page, story.title, .3, "h1");
        page.append(el("p", "note", story.text));
    },
    shelf(page, story) {
        num(page, story.big, .2);
        page.append(el("p", "note", story.text), scene(page, "shelf", content) || shelf());
    },
    chapter(page, story) {
        scene(page, "swarm", { kind: { sun: "slips", sea: "bubbles", jam: "forks", rose: "hearts" }[story.hue] || "embers" }, true);
        page.append(el("p", "part rise", story.part));
        wall(page, story.title, .6, "h1");
    },
    marquee(page, story) {
        const reel = el("div", "reel");
        const share = Math.ceil(story.ticker.length / 6);
        for (let k = 0; k < 6; k++) {
            const row = el("div", "row");
            const line = `${story.ticker.slice(k * share, (k + 1) * share).join(" ✦ ")} ✦ `;
            row.style.setProperty("--n", k);
            row.append(el("div", "", line + line));
            reel.append(row);
        }
        page.append(reel);
        num(page, story.big, .2);
        page.append(el("p", "note", story.text));
    },
    field(page, story) {
        const total = Math.min(Number(story.big), 600);
        const box = scene(page, "field", { total }) || el("div", "dots");
        page.append(box);
        num(page, story.big, .18);
        page.append(el("p", "note", story.text));
        if (sets.has(page)) return;
        box.style.setProperty("--side", `${Math.floor(Math.sqrt(box.clientWidth * box.clientHeight / total) * .95)}px`);
        for (let n = 0; n < total; n++) box.appendChild(el("i")).style.setProperty("--n", n);
    },
    receipt(page, story) {
        const box = scene(page, "receipt", { books: content.books, time: lasts(story) }) || el("div", "roll");
        const list = el("ul", "bill");
        for (const book of content.books.filter((one) => one.dishes)) {
            list.append(el("li", "head", book.title));
            for (const dish of book.dishes) list.append(el("li", "", dish));
        }
        if (!sets.has(page)) box.append(list);
        page.append(box);
        num(page, story.big, .14);
        page.append(el("p", "note", story.text));
        list.style.setProperty("--from", `${box.clientHeight}px`);
        list.style.setProperty("--to", `${box.clientHeight - list.offsetHeight - 12}px`);
    },
    ring(page, story) {
        const title = story.text.match(/«(.+?)»/)?.[1] || "";
        const tell = (lit) => {
            const node = page.querySelector(".num");
            if (node && node.textContent !== String(lit)) node.textContent = lit;
        };
        const box = scene(page, "ring", { count: Number(story.big), title, author: content.books.find((book) => book.title === title)?.author, shelf: content.books.filter((book) => book.title !== title).slice(3, 5).map((book) => book.title), wide: innerWidth > innerHeight && page.clientWidth / (page.clientWidth - parseFloat(getComputedStyle(page).paddingLeft) - parseFloat(getComputedStyle(page).paddingRight)), tell }) || el("div", "ring");
        page.append(box);
        num(page, story.big, .18);
        if (sets.has(page)) {
            const big = page.querySelector(".num");
            delete big.dataset.count;
            if (innerWidth > innerHeight) big.style.fontSize = `${Math.min(parseFloat(big.style.fontSize), innerHeight * .26)}px`;
        }
        page.append(el("p", "note", story.text));
        if (sets.has(page)) return;
        const disc = view(box, story);
        disc.className = "disc";
        box.style.setProperty("--reach", `${disc.offsetWidth / 2 + Math.max(18, disc.offsetWidth * .11)}px`);
        for (let n = 0; n < Number(story.big); n++) box.appendChild(el("b")).style.cssText = `--n: ${n}; --turn: ${n * 360 / Number(story.big)}deg`;
    },
    year(page, story) {
        const grid = scene(page, "year", story) || el("div", "year");
        let day = 0;
        if (!sets.has(page)) [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31].forEach((count, month) => {
            const row = el("div");
            row.style.setProperty("--n", month);
            row.append(el("span", "", "ЯФМАМИИАСОНД"[month]));
            for (let k = 0; k < 31; k++) {
                day += k < count;
                row.append(el("i", k >= count ? "none" : story.meets.includes(day) ? "met" : day > story.gap[0] && day < story.gap[1] ? "gap" : ""));
            }
            grid.append(row);
        });
        page.append(grid);
        num(page, story.big, .16);
        page.append(el("p", "note", story.text));
    },
    notes(page, story) {
        const votes = new Map();
        const box = scene(page, "notes", story) || el("div", story.chart === "rank" ? "rank" : "cells");
        for (const [title, times] of story.notes) votes.set(title, (votes.get(title) || 0) + times);
        if (!sets.has(page) && story.chart === "rank") {
            const most = Math.max(...votes.values());
            [...votes].sort((a, b) => b[1] - a[1]).forEach(([title, times], n) => {
                const row = el("div", title === story.hit ? "hit" : "");
                const bar = el("i");
                bar.style.cssText = `--v: ${times / most}; --n: ${n}`;
                bar.append(el("b", "", times));
                row.append(el("span", "", title), bar);
                box.append(row);
            });
        } else if (!sets.has(page)) {
            for (const [title, times] of [...votes].sort((a, b) => b[1] - a[1])) {
                const cell = el("span", `cell${title === story.hit ? " hit" : ""}`, title);
                if (times > 1) cell.append(el("b", "", `×${times}`));
                cell.style.setProperty("--n", box.children.length);
                box.append(cell);
            }
        }
        page.append(box);
        num(page, story.big, .15);
        page.append(el("p", "note", story.text));
    },
    luck(page, story) {
        const box = scene(page, "luck", story) || el("div", "luck");
        if (!sets.has(page)) story.people.forEach(([name, list], n) => {
            const row = el("div", name === story.hit ? "hit" : "");
            row.style.setProperty("--n", n);
            row.append(el("span", "", name), ...list.map((title) => el("i", "", title)));
            row.firstChild.append(el("b", "", list.length));
            box.append(row);
        });
        page.append(box);
        num(page, story.big, .15);
        page.append(el("p", "note", story.text));
    },
    slips(page, story) {
        const slip = scene(page, "slips", story) || el("div", "slip rise");
        page.append(slip);
        if (!sets.has(page)) {
            slip.append(el("small", "", story.label), el("span", "", story.slip), stamp(story.stamp));
            slip.lastChild.style.setProperty("--after", story.pools ? "3.4s" : "1.3s");
        }
        if (story.pools && !sets.has(page)) {
            const line = el("div", "line");
            const last = story.pools[story.pools.length - 1][0];
            page.append(line);
            const room = line.clientWidth - 28;
            const spots = story.pools.map(([day]) => day / last * room);
            for (let n = spots.length - 2; n >= 0; n--) spots[n] = Math.min(spots[n], spots[n + 1] - 32);
            story.pools.forEach(([, times], n) => {
                const col = el("i", `col${n === spots.length - 1 ? " won" : ""}`);
                col.style.cssText = `left: ${spots[n]}px; --n: ${n}`;
                for (let k = 0; k < times; k++) col.append(el("b"));
                line.append(col);
            });
            for (const [day, label] of story.years) {
                const tick = el("i", "tick");
                tick.style.left = `${day / last * room}px`;
                tick.append(el("span", "", label));
                line.append(tick);
            }
        }
        if (story.words && !sets.has(page)) page.append(bubbles(story.words));
        if (story.big) num(page, story.big, .15);
        page.append(el("p", "note", story.text));
    },
    dial(page, story) {
        const top = Math.max(...story.hours);
        const at = (hour, reach) => [100 + reach * Math.cos(hour / 12 * Math.PI - Math.PI / 2), 100 + reach * Math.sin(hour / 12 * Math.PI - Math.PI / 2)].map((v) => v.toFixed(1));
        const bars = story.hours.map((value, hour) => {
            const [x1, y1] = at(hour, 37);
            const [x2, y2] = at(hour, 40 + 58 * value / top);
            return `<line class="${value === top ? "peak" : ""}" style="--n: ${hour}" pathLength="1" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
        }).join("");
        const marks = [0, 6, 12, 18].map((hour) => `<text x="${at(hour, 24)[0]}" y="${at(hour, 24)[1]}">${hour}</text>`).join("");
        const peak = story.hours.indexOf(top);
        page.append(scene(page, "dial", story) || art("dial", `<svg viewBox="-10 -10 220 220"><circle cx="100" cy="100" r="34"/>${bars}${marks}<text class="top" x="${at(peak, 106)[0]}" y="${at(peak, 106)[1]}">${top}</text></svg>`));
        num(page, story.big, .15);
        page.append(el("p", "note", story.text));
    },
    photo(page, story) {
        const box = story.shape ? null : view(page, story);
        num(page, story.big, .2);
        if (story.meter) {
            const meter = el("div", "meter");
            for (let n = 0; n < story.meter[1]; n++) meter.appendChild(el("i", n >= story.meter[1] - story.meter[0] ? "lit" : "")).style.setProperty("--n", n);
            page.append(meter);
        }
        page.append(el("p", "note", story.text));
        page.dataset.shape = story.shape || 0;
        if (story.stamp) (box || view(page, story)).append(stamp(story.stamp));
        else if (!box) view(page, story);
    },
    quote(page, story) {
        const shape = story.photo ? story.shape || 0 : 3;
        const short = story.quote.length <= 18;
        const tier = innerHeight * (short ? .07 : story.quote.length > 110 ? .027 : story.quote.length > 44 ? .034 : .046);
        const by = el("p", "by rise", story.by);
        const box = el("blockquote", "quote");
        const text = el("p");
        page.dataset.shape = shape;
        story.quote.split(" ").forEach((word, n) => {
            const part = el("span", "", word);
            part.style.setProperty("--n", n);
            text.append(part, " ");
        });
        box.append(text);
        if (shape === 0) view(page, story).classList.add("real");
        if (shape === 2) {
            const label = el("div", "label");
            view(page, story).classList.add("real");
            label.append(by, box);
            page.append(label);
            text.style.fontSize = `${tier}px`;
            return;
        }
        page.append(by, box);
        if (shape === 1) view(page, story).classList.add("real");
        if (short) {
            box.replaceChildren();
            wall(box, story.quote, .24);
            return;
        }
        if (shape === 3) return void (text.style.fontSize = `${tier * 1.25}px`);
        let low = 16;
        let top = innerHeight * (shape === 3 ? .1 : .056);
        for (let k = 0; k < 8; k++) {
            const mid = (low + top) / 2;
            text.style.fontSize = `${mid}px`;
            if (text.offsetHeight > box.clientHeight || text.scrollWidth > box.clientWidth) top = mid;
            else low = mid;
        }
        text.style.fontSize = `${low}px`;
    },
    plate(page, story) {
        const shot = story.shots?.[story.dish];
        if (shot) {
            view(page, { photo: shot }).classList.add("served");
            page.append(el("p", "by", story.dish));
            wall(page, story.title, .12, "h1");
            page.append(el("p", "note", story.text));
            return;
        }
        const table = scene(page, "plate", story) || el("div", "table");
        const plate = el("div", "plate");
        plate.append(el("span", "", story.dish));
        if (!sets.has(page)) table.append(
            art("fork", `<svg viewBox="0 0 24 160"><path d="M3 3v38M12 3v38M21 3v38" fill="none"/><path d="M3 40c0 13 6 15 6 25v87a3 3 0 0 0 6 0V65c0-10 6-12 6-25z"/></svg>`),
            plate,
            art("knife", `<svg viewBox="0 0 24 160"><path d="M8 3c9 12 12 44 9 73H8z"/><path d="M9 80h8l-1 72a3 3 0 0 1-6 0z"/></svg>`),
        );
        page.append(table);
        wall(page, story.title, .12, "h1");
        page.append(el("p", "note", story.text));
    },
    winner(page, story) {
        const author = content.books.find((book) => book.title === story.book).author;
        const box = scene(page, "winner", { ...story, title: story.book, author, award: story.title, tint: prized(story) }) || el("div", "prize");
        const tome = el("figure", `tome${story.fall ? " off" : ""}`);
        tome.append(el("em", "", author), el("strong", "", story.book));
        if (story.seal) tome.append(seal(...story.seal));
        if (story.scribble) tome.append(art("", `<svg class="scribble" viewBox="0 0 200 300" preserveAspectRatio="none"><path pathLength="1" d="M20,70 C70,10 120,150 60,170 S10,90 110,60 190,170 120,220 30,200 80,130 180,60 170,160 60,290 40,230 150,110 185,250"/></svg>`).firstElementChild);
        if (story.stamp) tome.append(stamp(story.stamp));
        if (!sets.has(page)) box.append(tome);
        page.append(box);
        wall(page, story.title, .13, "h1");
        page.append(el("p", "note", story.text));
    },
    credits(page, story) {
        const box = el("div", "roll");
        const list = el("ul");
        for (const [name, votes] of story.names) {
            const row = el("li", "", name);
            if (votes > 1) row.append(el("small", "", ` ×${votes}`));
            list.append(row);
        }
        box.append(list);
        page.append(box);
        list.style.setProperty("--from", `${box.clientHeight}px`);
        list.style.setProperty("--to", `${Math.min((box.clientHeight - list.offsetHeight) / 2, box.clientHeight - list.offsetHeight - 24)}px`);
    },
    heap(page, story) {
        const pile = scene(page, "heap", story) || el("div", "slabs");
        if (!sets.has(page)) story.names.forEach(([name, votes], n) => {
            const slab = el("i", "slab", votes > 1 ? `${name} ×${votes}` : name);
            if (n % 3 === 1) slab.dataset.tone = page.dataset.hue === "mono" ? "sun" : page.dataset.hue;
            if (n % 3 === 2) slab.dataset.tone = "ink";
            slab.style.cssText = `--n: ${n}; --h: min(52px, ${56 / story.names.length}vh); --x: ${[-3, 4, 0, -5, 3, 1][n % 6]}%`;
            pile.append(slab);
        });
        page.append(pile);
        if (story.text) page.append(el("p", "note", story.text));
    },
    awards(page, story) {
        const items = deck.filter((one) => one.kind === "winner" || one.award).flatMap((one, tint) => one.top.map((name, n) => ({ name, award: one.kind === "winner" ? one.title : one.award, tint: tint + n, size: one.after ? .82 : 1 })));
        page.append(scene(page, "awards", { items, wide: innerWidth > innerHeight }) || el("p", "note", items.map((one) => `${one.name} — ${one.award}`).join(" · ")));
    },
    talk(page, story) {
        page.append(scene(page, "talk", { ...story, tint: prized(story) }) || bubbles(story.words));
        wall(page, story.name, .2, "h1").style.setProperty("--d", story.award && sets.has(page) ? `${2.25 + story.top.length * .45}s` : "0s");
        page.append(el("p", "note", story.text));
    },
    card(page, story) {
        const card = el("figure", "formular");
        const list = el("ol");
        const totals = el("dl");
        content.books.forEach((book, n) => {
            const row = el("li");
            row.style.setProperty("--n", n);
            row.append(el("span", "", `${book.author}. ${book.title}`));
            if (story.stamps?.[book.title]) row.append(stamp(story.stamps[book.title], true));
            list.append(row);
        });
        for (const [label, value] of story.totals) {
            const cell = el("div");
            cell.append(el("dt", "", label), el("dd", "", value));
            totals.append(cell);
        }
        card.append(el("span", "kind", story.label), el("strong", "", story.title), list, totals);
        page.append(scene(page, "card", { ...story, books: content.books }) || card);
    },
    collage(page, story) {
        const grid = el("div", "prints");
        const again = el("button", "again rise", "Посмотреть ещё раз");
        story.photos.forEach((name, n) => {
            const print = el("i");
            print.style.cssText = `background-image: url("${media(name)}"); --n: ${n}`;
            grid.append(print);
        });
        page.append(grid);
        wall(page, story.title, .2, "h1");
        page.append(el("p", "mine score"));
        again.style.setProperty("--d", "1s");
        again.addEventListener("click", () => glide(0));
        page.append(again);
    },
};

function burst(node) {
    for (let k = 0; k < 28; k++) {
        const bit = el("i", "bit");
        bit.style.cssText = `left: ${15 + Math.random() * 70}%; --x: ${(Math.random() - .5) * 340}px; --y: ${-70 - Math.random() * 300}px; --r: ${Math.random() * 720 - 360}deg; --d: ${Math.random() * .12}s`;
        node.append(bit);
    }
}

function ticket() {
    const card = el("figure", "pass");
    card.append(room.qr(), el("strong", "", room.code), el("span", "", room.address()));
    return card;
}

function quiz(page, story) {
    const { ask, options, right, quote } = story.guess;
    const id = String(deck.indexOf(story));
    const keys = options.flatMap((option, k) => (right.includes(option) ? [k] : []));
    const card = el("div", "quiz");
    const picks = el("div", `choices${options.some((one) => one.length > 6) ? " long" : ""}`);
    const say = el("p", "say");
    const hint = el("p", "hint", "Выберите вариант. Правильный ответ покажем сразу после.");
    const live = el("div", "crowd");
    const clock = el("b", "clock");
    const seats = el("div", "seats");
    const count = el("span", "count");
    const show = el("button", "again", "Показать ответ");
    const polls = el("div", "polls");
    let asked = false;
    let closing = false;
    let full = false;
    let seen = 0;
    let last = -1;
    let timer = 0;

    const tell = (own, view) => {
        const tally = view?.ask?.id === id && view.ask.tally;
        const all = tally ? crowd(tally, keys) : { votes: 0 };
        const solo = !all.votes && own != null;
        const hit = all.votes ? all.hit : solo && keys.includes(own);
        if (told.has(story)) return;
        told.add(story);
        clearInterval(timer);
        room.pace(false);
        if (solo) {
            score.all++;
            score.hit += hit;
            picks.children[own].classList.add("own");
            navigator.vibrate?.(15);
        }
        setTimeout(() => {
            [...picks.children].forEach((one, k) => {
                one.classList.toggle("true", keys.includes(k));
                if (!all.votes) return;
                one.style.setProperty("--v", tally[k] / Math.max(...tally));
                one.append(el("i", "share"), el("b", "tally", tally[k]));
            });
            card.classList.add("told");
            card.classList.toggle("polled", !!all.votes);
            say.textContent = all.hit ? `Зал угадал: ${all.hits} из ${all.votes}` : all.hits ? `Угадали ${all.hits} из ${all.votes}` : all.votes ? "Никто не угадал" : !solo ? "Никто не ответил. Смотрите" : hit ? "Точно!" : "Мимо. Смотрите";
            if (all.votes) hint.textContent = view.ask.fast ? `Быстрее всех — ${view.ask.fast[0]}: ${(view.ask.fast[1] / 1000).toFixed(1).replace(".", ",")} с` : "";
            if (hit) burst(picks.children[solo ? own : keys[0]]);
            for (; seen < all.votes; seen++) cue("vote");
            cue("reveal", { hit });
        }, 500);
        setTimeout(() => {
            card.classList.add("gone");
            setTimeout(() => card.remove(), 900);
            if (pages[at] !== page) return;
            root.classList.remove("held");
            start(at);
        }, all.votes ? 6500 : 2300);
    };
    const close = async (own) => {
        if (closing || told.has(story)) return;
        closing = true;
        tell(own, await room.reveal(id, keys) || room.state);
    };
    const tick = () => {
        const now = room.state?.ask;
        if (pages[at] !== page || !card.isConnected || told.has(story)) return clearInterval(timer);
        if (now?.id !== id || closing) return;
        const left = Math.ceil(room.left() / 1000);
        const active = Math.max(room.state.active, now.answered);
        clock.textContent = left;
        live.style.setProperty("--left", room.left() / now.total);
        live.classList.toggle("hurry", left <= 5);
        count.textContent = left || now.answered ? `Ответили ${now.answered} из ${active}` : "Никто не ответил — выберите вариант на экране";
        while (seats.children.length < active) seats.append(el("i"));
        while (seats.children.length > active) seats.lastChild.remove();
        [...seats.children].forEach((seat, k) => seat.classList.toggle("sat", k < now.answered));
        card.classList.toggle("voted", now.answered > 0);
        for (; seen < now.answered; seen++) cue("vote");
        if (left !== last && left > 0 && left <= 5) cue("tick");
        last = left;
        if (now.answered && (!left || now.answered >= active) && !full) {
            full = true;
            setTimeout(close, left ? 800 : 0);
        }
    };
    const open = async () => {
        cue("ask");
        if (!room.on() || told.has(story)) return;
        const view = await room.ask(id, { text: ask, quote, options }, quote ? 30 : 20);
        asked = !!view;
        if (told.has(story)) return void (asked && room.reveal(id, keys));
        if (!view?.players.length) return;
        if (!card.classList.contains("phones")) card.append(ticket());
        card.classList.add("phones");
        room.pace(true);
        clearInterval(timer);
        timer = setInterval(tick, 200);
        tick();
    };

    band(card, "угадайте");
    card.append(el("p", "tag", "Вопрос залу"));
    page.append(card);
    wall(card, ask, quote ? .2 : .28);
    if (quote) card.append(el("p", "cite", `«${quote}»`));
    options.forEach((option, k) => {
        const pick = el("button", "choice", option);
        pick.type = "button";
        pick.style.setProperty("--n", k);
        pick.addEventListener("click", () => {
            if (card.classList.contains("phones")) return void (room.state?.ask?.answered || close(k));
            tell(k);
            if (asked) room.reveal(id, keys);
        });
        picks.append(pick);
    });
    show.type = "button";
    show.addEventListener("click", () => close());
    polls.append(seats, count);
    live.append(clock, polls, show);
    card.append(picks, live, say, hint);
    holds.set(story, { open, close: () => close(), live: () => card.classList.contains("phones") && !told.has(story) });
}

function crown(page, story) {
    const card = holds.get(story)?.card || el("div", "podium");
    const close = () => {
        if (crowned) return;
        crowned = true;
        card.classList.add("gone");
        setTimeout(() => card.remove(), 900);
        if (pages[at] !== page) return;
        root.classList.remove("held");
        start(at);
    };
    const open = async () => {
        if (card.isConnected) return;
        const view = await room.finish() || room.state;
        const steps = el("div", "steps");
        const rest = el("ol", "rest");
        const next = el("button", "again", "Дальше");
        if (card.isConnected || crowned) return;
        card.replaceChildren();
        band(card, "викторина");
        page.append(card);
        wall(card, "Знатоки клуба", .13);
        view.players.forEach((one, k) => {
            const points = `${one.score} из ${view.done.length}`;
            const row = el(k < 3 ? "div" : "li", k < 3 ? "step" : "");
            const block = k < 3 ? el("i") : row;
            row.style.setProperty("--n", k - 3);
            if (k < 3) row.append(el("span", "", one.name), block);
            block.append(el("b", "", k + 1), el("em", "", points));
            if (k >= 3) row.insertBefore(el("span", "", one.name), row.lastChild);
            (k < 3 ? steps : rest).append(row);
        });
        next.type = "button";
        next.addEventListener("click", close);
        card.append(steps, rest, next);
        setTimeout(() => card.isConnected && burst(steps.firstChild), 3300);
        cue("podium");
    };
    if (crowned || !room.on() || !room.state?.players.length || !room.state.done.length) return null;
    holds.set(story, { card, open, close, live: () => card.isConnected });
    return holds.get(story);
}

function prepare(n) {
    const page = pages[n];
    const story = deck[n];
    if (!page || page.dataset.ready) return;
    page.dataset.ready = "1";
    band(page, `№ ${n + 1}`);
    if (story.setup && !story.tease) page.append(el("h2", "lead", story.setup));
    kinds[story.kind](page, story);
    if (story.host) cameo(page, story.host);
    if (story.note) page.append(el("p", "mine", story.note));
    if (story.guess && !told.has(story)) quiz(page, story);
    if (!story.tease) return;
    const card = el("div", "setup");
    card.setAttribute("aria-hidden", "true");
    page.append(card);
    wall(card, story.setup, .62);
}

function refill(match) {
    deck.forEach((story, n) => {
        if (match(story)) form(pages[n], story);
    });
}

function save(id, value) {
    if ((answers[id] || "") === value) return;
    if (value) answers[id] = value;
    else delete answers[id];
    queue.set(id, value);
    if (id === "me") {
        for (const other of ["agree", "disagree"]) if (answers[other] === value) save(other, "");
        feed.classList.remove("anon");
        refill((story) => story.ask?.people && story !== who);
    }
    refill((story) => story.done);
    send();
}

async function send() {
    if (sending) return;
    sending = true;
    while (queue.size) {
        const [question, answer] = queue.entries().next().value;
        const res = await fetch(`${api}/answers`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ respondent, question, answer }) }).catch(() => null);
        if (!res || res.status >= 500) {
            say("Нет связи. Ответы сохранятся, когда она появится.");
            await new Promise((done) => setTimeout(done, 3000));
            continue;
        }
        say("");
        if (queue.get(question) === answer) queue.delete(question);
        if (res.status !== 409) continue;
        if ((await res.text()) === "closed") return location.reload();
        delete answers.me;
        state.taken.push(answer);
        feed.classList.add("anon");
        refill((story) => story === who);
        glide(pages[deck.indexOf(who)].parentElement.offsetTop);
        say("За этого участника уже ответили с другого устройства. Если это были не вы, напишите организатору.");
    }
    sending = false;
}

function wrapUp() {
    const left = asks.filter((ask) => !answers[ask.id]);
    if (!left.length) return { title: "Ответы записаны", text: "Спасибо. Поменять ответы можно по этой же ссылке." };
    return { title: "Почти всё", text: `Без ответа ${plural(left.length, "остался", "остались", "осталось")} ${left.length} ${plural(left.length, "вопрос", "вопроса", "вопросов")}.`, action: "Вернуться к пропущенному", to: left[0] };
}

function options(box, story) {
    const { ask } = story;
    const list = el("div", `options${ask.books ? " books" : ask.people ? " names" : ""}`);
    const taken = (name) => ask.id === "me" && state.taken.includes(name);
    const add = (parent, label, value, mark = {}) => {
        const row = el("label", `option${mark.taken ? " taken" : ""}`);
        const input = el("input");
        input.type = "radio";
        input.name = ask.id;
        input.value = value;
        input.checked = answers[ask.id] === value;
        input.disabled = !!mark.taken;
        if (mark.tone) row.dataset.tone = mark.tone;
        row.append(input, el("span", "", label));
        if (mark.author) row.append(el("em", "", mark.author));
        parent.append(row);
    };
    if (ask.menus || ask.casts) {
        for (const book of ask.menus || ask.casts) {
            const group = el("fieldset", "group");
            group.append(el("legend", "", book.title));
            for (const one of ask.menus ? book.dishes : book.heroes) add(group, one, ask.menus ? `${book.title}: ${one}` : one);
            list.append(group);
        }
    } else if (ask.books) {
        content.books.forEach((book, n) => add(list, book.title, book.title, { tone: tones[n % tones.length], author: book.author }));
    } else {
        for (const name of [...ask.people].sort((a, b) => taken(a) - taken(b))) if (ask.id === "me" || name !== answers.me) add(list, name, name, { taken: taken(name) });
    }
    let tapped = false;
    list.addEventListener("pointerdown", () => { tapped = true; });
    list.addEventListener("change", (e) => {
        save(ask.id, e.target.value);
        if (tapped) setTimeout(() => go(1, story), 280);
        tapped = false;
    });
    box.append(list);
    if (ask.id === "me" && !ask.people.length) box.append(el("p", "text", "Список участников ещё не готов. Загляните чуть позже."));
}

function field(box, story) {
    const { ask } = story;
    const input = el("input", "line");
    const next = el("button", "again", "Дальше");
    const keep = () => save(ask.id, input.value.trim());
    input.type = "text";
    input.maxLength = 120;
    input.placeholder = ask.hint;
    input.value = answers[ask.id] || "";
    input.setAttribute("aria-label", ask.title);
    input.addEventListener("change", keep);
    input.addEventListener("keydown", (e) => {
        if (e.key !== "Enter") return;
        keep();
        go(1, story);
    });
    next.type = "button";
    next.addEventListener("click", () => {
        keep();
        go(1, story);
    });
    box.classList.add("field");
    box.append(input, next);
}

function form(page, given) {
    const story = given.done ? wrapUp() : given;
    const order = asks.indexOf(given.ask);
    page.replaceChildren();
    band(page, order < 0 ? "анкета читателя" : `вопрос ${order + 1} из ${asks.length}`);
    if (story.title) wall(page, story.title, .3, "h1");
    if (given.ask && given !== who) page.append(el("h1", "", given.ask.title));
    if (given === who) wall(page, given.ask.title, .12, "h1");
    if (story.text) page.append(el("p", "text", story.text));
    if (given.ask) (given.ask.hint ? field : options)(page.appendChild(el("div")), given);
    if (story.action) page.appendChild(el("button", "again", story.action)).addEventListener("click", () => (story.to ? glide(pages[deck.findIndex((one) => one.ask === story.to)].parentElement.offsetTop) : go(1, given)));
    if (given.note) page.append(el("p", "note", given.note));
    if (given.shelf) page.append(shelf());
}

function count(node, to, delay) {
    const start = performance.now() + delay * 1000;
    const tick = (now) => {
        const part = Math.min(Math.max((now - start) / 1900, 0), 1);
        node.textContent = Math.round(to * (1 - (1 - part) ** 4));
        if (part < 1 && node.isConnected) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}

function drawBars() {
    const list = timed ? deck : asks;
    const now = timed ? at : asks.indexOf(deck[at].ask);
    bars.hidden = now < 0;
    bars.replaceChildren(...list.map((story, n) => {
        const bar = el("i", `${n < now || (n === now && !timed) ? "done" : n === now ? "now" : ""}${story.kind === "chapter" ? " head" : ""}`);
        bar.append(el("b"));
        return bar;
    }));
}

function start(n) {
    const tally = pages[n].querySelector(".score");
    pages[n].classList.add("live");
    stage?.show(sets.get(pages[n]), pages[n]);
    for (const node of pages[n].querySelectorAll("[data-count]")) count(node, Number(node.dataset.count), beatOf(deck[n]));
    pages[n].querySelector(".window video")?.play().catch(() => {});
    if (deck[n].tease) cue("roll", { beat: beatOf(deck[n]) });
    if (!tally) return;
    const best = crowned && room.state.players[0];
    tally.hidden = !score.all && !best;
    tally.textContent = best ? `Первое место — ${best.name}: ${best.score} из ${room.state.done.length}` : `Угадано ${score.hit} из ${score.all}`;
}

function activate(n) {
    if (n === at || n < 0) return;
    const old = pages[at];
    const story = deck[n];
    old?.querySelector(".cameo video")?.pause();
    at = n;
    cue("page", { n, kind: story.kind, hue: story.hue, chapter: deck.slice(0, n + 1).filter((item) => item.kind === "chapter").length });
    if (timed) {
        for (const near of [n, n + 1, n + 2]) prepare(near);
        root.style.setProperty("--time", `${lasts(story)}s`);
        old?.classList.remove("asking");
        const hold = story.guess && !told.has(story) ? holds.get(story) : n === deck.length - 1 ? crown(pages[n], story) : null;
        root.classList.toggle("held", !!hold);
        if (hold) {
            pages[n].classList.add("asking");
            stage?.show(undefined, pages[n]);
            hold.open();
        } else {
            start(n);
        }
        if (old) setTimeout(() => { if (pages[at] !== old) old.classList.remove("live"); }, 1000);
    } else if (old?.contains(document.activeElement)) {
        document.activeElement.blur();
    }
    drawBars();
    history.replaceState(null, "", `#${n}`);
}

function glide(top) {
    const from = feed.scrollTop;
    const begun = performance.now();
    const run = ++gliding;
    const tick = (now) => {
        const part = Math.min((now - begun) / 1300, 1);
        if (run !== gliding) return;
        feed.scrollTop = from + (top - from) * (part < .5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2);
        if (part < 1) return requestAnimationFrame(tick);
        halt();
    };
    if (smooth === "auto" || document.hidden) {
        feed.scrollTop = top;
        return locate();
    }
    sliding = true;
    feed.style.scrollSnapType = "none";
    requestAnimationFrame(tick);
}

function halt() {
    gliding++;
    sliding = false;
    feed.style.scrollSnapType = "";
    locate();
}

function go(step, from) {
    const slot = pages[(from ? deck.indexOf(from) : at) + step]?.parentElement;
    if (slot) glide(slot.offsetTop);
}

function player(loud) {
    return soundtrack(content.music, media, loud);
}

function peek() {
    const veil = el("div", "peek");
    if (!room.on() || document.querySelector(".peek")) return;
    veil.append(ticket(), el("p", "", "Наведите камеру на код или откройте адрес и введите имя"));
    veil.addEventListener("click", () => veil.remove());
    document.body.append(veil);
}

function gear() {
    const box = el("div", "gear");
    const knob = art("", `<button class="cog" type="button" aria-label="Настройки" aria-expanded="false"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1"/></svg></button>`).firstElementChild;
    const panel = el("div", "prefs");
    const flip = (label, on, act) => {
        const row = el("button", "flip", label);
        row.type = "button";
        row.setAttribute("role", "switch");
        row.setAttribute("aria-checked", String(on));
        row.append(el("i"));
        row.addEventListener("click", () => {
            act(!on);
            draw();
        });
        return row;
    };
    const draw = () => {
        const now = settings();
        const more = el("button", "flip", `Показать QR · ${room.code}`);
        panel.replaceChildren(
            flip("Звук", now.sound, (on) => {
                setting("sound", on);
                muted = !on;
                sound?.mute(muted);
                for (const video of feed.querySelectorAll(".cameo video")) video.muted = muted;
            }),
            flip("Голосование с телефонов", now.room, (on) => {
                setting("room", on);
                if (on && started && !room.alive) room.open().then((ok) => ok && (draw(), peek()));
            }),
        );
        more.type = "button";
        more.addEventListener("click", () => {
            shut();
            peek();
        });
        if (room.on()) panel.append(more);
    };
    const shut = () => {
        panel.hidden = true;
        knob.setAttribute("aria-expanded", "false");
    };
    panel.hidden = true;
    knob.addEventListener("click", () => {
        if (!panel.hidden) return shut();
        draw();
        panel.hidden = false;
        knob.setAttribute("aria-expanded", "true");
    });
    document.addEventListener("pointerdown", (e) => box.contains(e.target) || shut());
    document.addEventListener("keydown", (e) => {
        if (e.key !== "Escape") return;
        shut();
        document.querySelector(".peek")?.remove();
    });
    box.append(panel, knob);
    return box;
}

function launch(box) {
    if (started) return;
    started = true;
    box.classList.add("off");
    setTimeout(() => box.remove(), 900);
    deck.forEach((story, n) => room.state?.done.includes(String(n)) && told.add(story));
    room.pace(false);
    locate();
}

function lobby(box) {
    const hall = el("div", "hall");
    const head = el("p", "joined");
    const crew = el("div", "crew");
    const go = el("button", "again", "Начать");
    const anew = el("button", "quiet", "Начать новую игру");
    const enter = (e) => e.key === "Enter" && leave();
    const draw = (view) => {
        view.players.forEach((one, k) => {
            const chip = crew.children[k] || crew.appendChild(el("b"));
            chip.textContent = one.name;
            chip.style.setProperty("--r", `${k * 37 % 9 - 4}deg`);
        });
        while (crew.children.length > view.players.length) crew.lastChild.remove();
        head.textContent = view.players.length ? `В игре ${view.players.length}` : "Ждём первого игрока";
        anew.hidden = !room.kept;
    };
    const fill = () => {
        box.querySelector(".pass")?.remove();
        box.insertBefore(ticket(), hall);
        draw(room.state);
    };
    const quit = room.watch(draw);
    let mending = false;
    const mend = setInterval(async () => {
        if (room.alive || mending) return;
        mending = true;
        if (await room.open()) {
            fill();
            room.pace(true);
        }
        mending = false;
    }, 2000);
    const leave = () => {
        document.removeEventListener("keydown", enter);
        clearInterval(mend);
        quit();
        launch(box);
    };
    for (const node of [...box.children]) if (!node.matches(".stage, .band")) node.remove();
    box.classList.add("lobby");
    box.append(hall);
    fill();
    wall(hall, "Доставайте телефоны", .26, "h1");
    go.type = anew.type = "button";
    go.addEventListener("click", leave);
    anew.addEventListener("click", () => room.open(true).then((ok) => ok && fill()));
    hall.append(el("p", "text", "Наведите камеру на код. Вопросы придут на телефон — отвечать будет весь зал."), head, crew, go, anew);
    document.addEventListener("keydown", enter);
    if (room.state.phase !== "lobby") room.lobby();
    room.pace(true);
}

function begin(box, loud) {
    if (entering) return;
    entering = true;
    sound = content.music ? player(loud) : null;
    muted = !loud;
    setting("sound", loud);
    stage?.wake();
    if (!settings().room || innerWidth < 640) return launch(box);
    Promise.race([room.open(), new Promise((done) => setTimeout(done, 2500))]).then((ok) => (ok ? lobby(box) : launch(box)));
}

function invite() {
    const box = el("section", "page look-b gate live");
    const mins = Math.round(deck.reduce((sum, story) => sum + lasts(story) + (story.guess ? 8 : 0), 0) / 60);
    box.style.setProperty("--beat", ".2s");
    document.body.append(box);
    band(box, "итоги года");
    wall(box, "Итоги года готовы", .34, "h1");
    box.append(el("p", "text", `${deck.length} ${plural(deck.length, "обложка", "обложки", "обложек")}, около ${mins} ${plural(mins, "минуты", "минут", "минут")}.${content.music ? " Со звуком лучше." : ""}`));
    box.appendChild(el("button", "again", content.music ? "Смотреть со звуком" : "Смотреть")).addEventListener("click", () => begin(box, !!content.music));
    if (content.music) box.appendChild(el("button", "quiet", "Смотреть без звука")).addEventListener("click", () => begin(box, false));
    if (content.credit) box.append(el("p", "credit", content.credit));
    scene(box, "swarm", { kind: "books", books: content.books }, true);
    stage?.show(sets.get(box), box);
    document.body.append(gear());
}

function pause(on, away = false) {
    if (away) sound?.hold(on);
    root.classList.toggle("paused", on);
    for (const video of pages[at]?.querySelectorAll("video") || []) {
        if (on) video.pause();
        else if (video.loop || (video.currentTime > 0 && !video.ended)) video.play().catch(() => {});
    }
}

function locate() {
    const middle = feed.scrollTop + feed.clientHeight / 2;
    if (!started || sliding) return;
    activate(pages.findIndex(({ parentElement: slot }) => slot.offsetTop <= middle && middle < slot.offsetTop + slot.offsetHeight));
}

root.classList.toggle("timed", timed);
feed.classList.toggle("anon", !timed && !answers.me);
document.body.append(notice);
say(timed && !state.published ? "Предпросмотр: участники этого пока не видят" : "");
const pages = deck.map((story) => {
    const slot = el("div", `slot${story.done || (story.ask && story !== who) ? " gated" : ""}`);
    const page = el("section", `page ${timed ? "timed" : "ask live"} look-${story.look}`);
    page.dataset.kind = story.kind || "ask";
    page.dataset.hue = story.hue;
    page.style.setProperty("--beat", `${timed ? beatOf(story) : .2}s`);
    slot.append(page);
    feed.append(slot);
    return page;
});
if (!timed) deck.forEach((story, n) => form(pages[n], story));

if (timed) document.body.append(art("halted", `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5v14M17 5v14"/></svg><span>Пауза</span>`));
bars.addEventListener("animationend", () => go(1));
feed.addEventListener("scroll", locate, { passive: true });
feed.addEventListener("pointerdown", (e) => {
    if (sliding) halt();
    if (timed && !e.target.closest("button, a")) pause(true);
});
feed.addEventListener("wheel", () => sliding && halt(), { passive: true });
for (const type of ["pointerup", "pointercancel", "pointerleave"]) feed.addEventListener(type, () => pause(false));
document.addEventListener("keydown", (e) => {
    if (e.target.matches?.("input") || !started) return;
    if (["ArrowDown", "ArrowRight", "PageDown"].includes(e.key)) {
        e.preventDefault();
        go(1);
    }
    if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(-1);
    }
    if (/^[1-4]$/.test(e.key)) pages[at]?.querySelectorAll(".quiz:not(.told) .choice")[e.key - 1]?.click();
    if ([" ", "Enter"].includes(e.key) && holds.get(deck[at])?.live()) {
        e.preventDefault();
        return holds.get(deck[at]).close();
    }
    if (e.key === " " && timed) {
        e.preventDefault();
        pause(!root.classList.contains("paused"));
    }
});
document.addEventListener("visibilitychange", () => {
    if (timed) pause(document.hidden, true);
});
async function rehearse() {
    const run = ++takes;
    for (let n = 0; n < pages.length && run === takes; n++) {
        await new Promise((done) => setTimeout(done, 160));
        while (sliding || root.classList.contains("paused")) await new Promise((done) => setTimeout(done, 300));
        if (run !== takes) return;
        prepare(n);
    }
}

addEventListener("resize", () => {
    if (innerWidth === wide) return;
    const seen = at;
    wide = innerWidth;
    sets.clear();
    for (const page of pages) {
        page.replaceChildren();
        delete page.dataset.ready;
    }
    if (!timed) return deck.forEach((story, n) => form(pages[n], story));
    at = -1;
    activate(seen);
    if (stage && innerWidth >= 640) rehearse();
});

feed.scrollTop = pages[Math.min(Number(location.hash.slice(1)) || 0, pages.length - 1)].parentElement.offsetTop;
if (timed) invite();
else locate();
if (timed && stage && innerWidth >= 640) rehearse();
