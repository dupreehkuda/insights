import { el, load, plural, questions, resolve } from "./wrapped-core.mjs";

const root = document.documentElement;
const scenery = document.getElementById("scenery");
const bars = document.getElementById("bars");
const feed = document.getElementById("feed");
const key = location.pathname.split("/")[2];
const admin = new URLSearchParams(location.search).get("admin");
const api = `/api/wrapped/${encodeURIComponent(key)}`;
let respondent = localStorage.getItem("wrappedRespondent");
if (!respondent) localStorage.setItem("wrappedRespondent", (respondent = crypto.randomUUID()));
const [content, state] = await Promise.all([
    load(key),
    fetch(`${api}?respondent=${respondent}${admin ? `&admin=${encodeURIComponent(admin)}` : ""}`).then((res) => (res.ok ? res.json() : null), () => null),
    new Promise((done) => (function check() { getComputedStyle(feed).position === "fixed" ? done() : setTimeout(check, 30); })()),
    (async () => {
        for (let tries = 0; tries < 30 && !(await document.fonts.load('400 100px "Dela Gothic One"', "Глава 2026")).length; tries++) await new Promise((done) => setTimeout(done, 100));
    })(),
]);
if (!content || !state) {
    feed.append(el("p", "lost", "Страница не открылась. Проверьте, что ссылка скопирована целиком, и обновите страницу."));
    await new Promise(() => {});
}

const answers = state.answers;
const books = content.books.map((book) => book.title);
const dishes = content.books.flatMap((book) => book.dishes || []);
const asks = questions(content, state.people);
const media = (name) => content.base + name;
const tones = ["coral", "light", "wax", "lilac", "wine"];
const flats = [...tones, "blue", "pink"];
const tone = (n) => tones[n % tones.length];
const spots = [[6, 31, -5], [50, 27, 4], [22, 42, 3], [56, 46, -4], [8, 55, 5], [44, 61, -3]];
const tilts = [[-14, -22, -7], [12, -8, 5], [-6, 8, -3], [16, 16, 8], [-10, 26, -5], [4, 34, 3]];
const smooth = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
const timed = !!state.results;
const who = { scene: "lilac", ask: { id: "me", title: "Кто вы?", people: state.people }, note: "Имя нужно, чтобы никто не ответил дважды: пунктиром отмечены те, кто уже ответил. Кто как ответил, не увидит никто — в итогах только общий счёт." };
const survey = [
    { scene: "shelf", title: "Чем запомнился 2026", text: `${books.length} книг, ${dishes.length} блюд и один проектор. Ответьте на восемь вопросов — из ответов соберутся итоги года.`, action: "Начать опрос" },
    who,
    ...asks.map((ask, n) => ({ scene: ["coral", "light", "wine", "wax", "lilac", "wine", "coral", "light"][n], ask, digit: n + 1 })),
    { scene: "beam", done: true },
];
const deck = timed ? resolve(content.wrapped, state) : survey;
const queue = new Map();
const notice = el("p", "notice");
let sending = false;
let at = -1;
let layer;

function art(cls, markup) {
    const box = el("span", cls);
    box.innerHTML = markup;
    return box.firstElementChild.tagName === "svg" && !cls ? box.firstElementChild : box;
}

function say(text) {
    notice.textContent = text;
    notice.hidden = !text;
}

function kinetic(node, delay, step) {
    const parts = node.textContent.split(" ");
    node.setAttribute("aria-label", node.textContent);
    node.textContent = "";
    node.classList.add("k");
    node.style.setProperty("--d", `${delay}s`);
    node.style.setProperty("--step", `${step}ms`);
    parts.forEach((part, n) => {
        const word = el("span", "w");
        const inner = el("i", "", part);
        inner.style.setProperty("--n", n);
        word.append(inner);
        node.append(word, " ");
    });
    return node;
}

function block(text, target, tag = "div") {
    const box = el(tag, "fit");
    const lines = [];
    for (const word of text.replace(/(^| )(\S{1,2}) (?=\S)/g, "$1$2\u00a0").split(" ")) {
        const last = lines[lines.length - 1];
        if (last && `${last} ${word}`.length <= target) lines[lines.length - 1] = `${last} ${word}`;
        else lines.push(word);
    }
    box.setAttribute("aria-label", text);
    lines.forEach((line, n) => {
        const row = el("span");
        const inner = el("i", "", line);
        inner.style.setProperty("--n", n);
        row.append(inner);
        box.append(row);
    });
    return box;
}

function size(box, cap, tall) {
    let total = 0;
    for (const row of box.children) {
        const px = Math.min(100 * box.clientWidth / row.offsetWidth, innerHeight * cap);
        row.style.fontSize = `${px}px`;
        total += px * 1.12;
    }
    const part = Math.min(1, innerHeight * tall / total);
    for (const row of box.children) row.style.fontSize = `${parseFloat(row.style.fontSize) * part}px`;
}

function motes(box) {
    for (let n = 0; n < 16; n++) {
        const mote = el("i", "mote");
        mote.style.cssText = `--x: ${(n * 61) % 100}%; --y: ${40 + (n * 37) % 55}%; --s: ${2 + (n * 7) % 4}px; --t: ${9 + (n * 5) % 8}s; --w: ${-((n * 13) % 9)}s`;
        box.append(mote);
    }
}

function refill(match) {
    deck.forEach((story, n) => {
        if (match(story)) fill(pages[n], story);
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
        refill((story) => story.ask?.people && story.ask.id !== "me");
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
        pages[deck.indexOf(who)].scrollIntoView();
        say("За этого участника уже ответили с другого устройства. Если это были не вы, напишите организатору.");
    }
    sending = false;
}

function wrapUp() {
    const left = asks.filter((ask) => !answers[ask.id]);
    if (!left.length) return { title: "Ответы записаны", text: "Их можно менять, пока итоги не открыты. Когда откроются, эта же ссылка покажет итоги года." };
    return { title: "Почти всё", text: `Без ответа ${plural(left.length, "остался", "остались", "осталось")} ${left.length} ${plural(left.length, "вопрос", "вопроса", "вопросов")}. Итоги соберутся и так, но с вашим голосом они точнее.`, action: "Вернуться к пропущенному", to: left[0] };
}

function plate() {
    const roses = Array.from({ length: 14 }, (_, n) => `<g transform="rotate(${n * 360 / 14} 200 200)"><ellipse cx="182" cy="31" rx="12" ry="5" fill="#7fa36b" transform="rotate(-28 182 31)"/><ellipse cx="218" cy="31" rx="12" ry="5" fill="#7fa36b" transform="rotate(28 218 31)"/><circle cx="200" cy="29" r="12" fill="#e58a9c"/><circle cx="200" cy="29" r="6.5" fill="#c95f78"/><circle cx="197.500" cy="26.500" r="2.4" fill="#f8cdd5"/></g>`).join("");
    const box = art("plate", `<svg viewBox="0 0 400 400"><defs><radialGradient id="well"><stop offset=".6" stop-color="#fffaf0"/><stop offset=".69" stop-color="#eadcc0"/><stop offset=".73" stop-color="#fffaf0"/></radialGradient></defs><circle cx="200" cy="200" r="198" fill="url(#well)"/><circle cx="200" cy="200" r="194" fill="none" stroke="#c9a45c" stroke-width="3"/><circle cx="200" cy="200" r="146" fill="none" stroke="#c9a45c" stroke-width="1.5"/>${roses}</svg>`);
    box.append(el("span"));
    return box;
}

function rosette(ring = "книга года", centre = "№1") {
    const burst = Array.from({ length: 36 }, (_, n) => {
        const reach = n % 2 ? 51 : 59;
        const turn = n * Math.PI / 18;
        return `${(60 + reach * Math.cos(turn)).toFixed(1)},${(60 + reach * Math.sin(turn)).toFixed(1)}`;
    }).join(" ");
    return art("rosette", `<svg viewBox="0 0 120 120"><polygon points="${burst}" fill="#f5b83d"/><circle cx="60" cy="60" r="43" fill="#fff3dc"/><circle cx="60" cy="60" r="24" fill="none" stroke="currentColor" stroke-width="1.2"/><g class="spin"><path id="ring" d="M60,60 m-30,0 a30,30 0 1,1 60,0 a30,30 0 1,1 -60,0" fill="none"/><text><textPath href="#ring" textLength="186">${ring} ✦ ${ring} ✦</textPath></text></g><text class="one" x="60" y="69" text-anchor="middle">${centre}</text></svg>`);
}

const scenes = {
    shelf(box) {
        const row = el("div", "spines");
        content.books.forEach((book, n) => {
            const spine = el("i", "spine");
            const label = el("span");
            spine.dataset.tone = tone(n);
            spine.style.cssText = `--n: ${n}; --h: ${book.tall}; --w: ${book.thick}`;
            label.append(el("em", "", book.author), el("b", "", book.title));
            spine.append(label);
            row.append(spine);
        });
        box.append(row, el("div", "plank"));
    },
    feast(box, story) {
        const items = story.ticker || dishes;
        const half = Math.ceil(items.length / 2);
        for (const part of [items.slice(0, half), items.slice(half)]) {
            const line = `${part.join(" ✦ ")} ✦ `;
            const ticker = el("div", "ticker");
            ticker.append(el("div", "run", line + line));
            box.append(ticker);
        }
    },
    cloth(box) {
        box.append(
            art("", `<svg class="fork" viewBox="0 0 40 300"><path d="M6,4 V70 M20,4 V70 M34,4 V70" fill="none" stroke="#e9dcc3" stroke-width="5" stroke-linecap="round"/><path d="M6,66 C6,100 14,104 15,120 L13,286 C13,296 27,296 27,286 L25,120 C26,104 34,100 34,66 Z" fill="#e9dcc3"/></svg>`),
            plate(),
            art("", `<svg class="knife" viewBox="0 0 40 300"><path d="M14,4 C32,30 34,110 26,150 H14 Z" fill="#f4ead6"/><path d="M13,154 H27 L26,286 C26,296 14,296 14,286 Z" fill="#e9dcc3"/></svg>`),
        );
    },
    talk(box, story) {
        story.words.forEach((word, n) => {
            const bubble = el("span", "bubble", word);
            bubble.dataset.tone = tones.filter((one) => one !== story.tone)[n % 4];
            bubble.style.cssText = `--x: ${spots[n][0]}%; --y: ${spots[n][1]}%; --a: ${spots[n][2]}deg; --d: ${n * .3}s`;
            box.append(bubble);
        });
    },
    slips(box, story) {
        const pile = el("div", "pile");
        for (let n = 0; n < story.count; n++) {
            const slip = el("div", "slip");
            slip.style.cssText = `--x: ${tilts[n % tilts.length][0]}px; --y: ${tilts[n % tilts.length][1]}px; --a: ${tilts[n % tilts.length][2]}deg; --d: ${n * .27}s`;
            slip.append(el("small", "", `№ ${n + 1}`), el("span", "", story.slip));
            pile.append(slip);
        }
        pile.append(el("b", "stamp", story.stamp));
        pile.style.setProperty("--after", `${story.count * .27 + .4}s`);
        box.append(pile);
    },
    hours(box, story) {
        const top = Math.max(...story.hours);
        const chart = el("div", "chart");
        story.hours.forEach((value, hour) => {
            const bar = el("i", value === top ? "peak" : "");
            bar.style.cssText = `--v: ${value / top}; --n: ${hour}`;
            if (value === top || (hour % 6 === 0 && story.hours[hour + 1] !== top)) bar.dataset.hour = hour;
            chart.append(bar);
        });
        box.append(chart);
    },
    pool(box, story) {
        const pile = el("div", "chits");
        let n = 0;
        for (const [title, times] of story.notes) {
            for (let k = 0; k < times; k++) {
                const chit = el("span", `chit${title === story.hit ? " hit" : ""}`, title);
                chit.style.cssText = `--a: ${tilts[n % tilts.length][2] * .6}deg; --d: ${n * .13}s`;
                pile.append(chit);
                n++;
            }
        }
        box.append(pile);
    },
    heap(box, story) {
        const pile = el("div", "tomes");
        story.names.forEach(([name, votes], n) => {
            const tome = el("i", "tome", votes > 1 ? `${name} ×${votes}` : name);
            tome.dataset.tone = tone(n + 1);
            tome.style.cssText = `--h: min(46px, ${56 / story.names.length}vh); --w: ${[84, 70, 92, 76, 88, 66][n % 6]}%; --x: ${[-3, 4, 0, -5, 3, 1][n % 6]}%; --a: ${[-.8, .6, 0, 1.1, -.5, .3][n % 6]}deg; --d: ${n * .18}s`;
            pile.append(tome);
        });
        box.append(pile, el("div", "plank"));
    },
    chapter(box, story) {
        const steps = el("div", "steps");
        tones.filter((one) => one !== story.tone).slice(0, 3).forEach((one, n) => {
            const step = el("i");
            step.dataset.tone = one;
            step.style.setProperty("--n", n);
            steps.append(step);
        });
        if (story.numeral) box.append(el("b", "numeral", story.numeral));
        box.append(steps);
    },
    beam(box) {
        box.append(el("i", "candle"), el("i", "candle"), el("i", "candle"));
        box.append(art("", `<svg class="cat" viewBox="0 0 130 140"><path class="tail" d="M96,132 C126,134 134,104 118,90" fill="none" stroke="#f4ead6" stroke-width="10" stroke-linecap="round"/><path d="M28,140 C12,112 20,74 42,60 C37,48 39,36 47,29 L43,8 L60,22 C64,21 68,21 72,22 L89,8 L85,29 C93,36 95,48 90,60 C112,74 120,112 104,140 Z" fill="#f4ead6"/></svg>`));
    },
    shot(box, story) {
        const snap = el("i", "snap");
        snap.style.backgroundImage = `url("${media(story.photo)}")`;
        box.append(snap);
    },
    say(box, story) {
        scenes.shot(box, story);
    },
    video(box, story) {
        const video = el("video");
        video.src = media(story.video);
        video.poster = media(story.poster);
        video.muted = true;
        video.loop = true;
        video.playsInline = true;
        video.autoplay = true;
        box.append(video);
    },
    collage(box, story) {
        story.photos.forEach((name, n) => {
            const print = el("i", "print");
            print.style.cssText = `background-image: url("${media(name)}"); --a: ${tilts[n % tilts.length][2]}deg; --d: ${.3 + n * .22}s`;
            box.append(print);
        });
    },
};

function dress(box, story) {
    box.querySelector(".spines")?.classList.toggle("short", !!story.book);
    for (const spine of box.querySelectorAll(".spine")) {
        const mine = spine.querySelector("b").textContent === story.book;
        spine.classList.toggle("picked", mine && !story.fall);
        spine.classList.toggle("dropped", mine && !!story.fall);
        spine.classList.toggle("dim", !!story.book && !mine);
    }
    const dish = box.querySelector(".plate span");
    if (dish) dish.textContent = story.dish || "";
}

function setScene(story, time, n) {
    const flat = flats.includes(story.tone || story.scene);
    const name = [story.scene, story.tone, story.photo, story.ticker && "t", story.part, flat && n].join("|");
    const old = layer;
    if (old?.dataset.key !== name) layer = el("div", `scene ${story.scene} ${story.tone || ""}${flat ? " flat" : ""} pat${n % 5} wipe${n % 3}`);
    layer.style.setProperty("--beat", `${beatOf(story)}s`);
    if (layer === old) return dress(layer, story);
    layer.dataset.key = name;
    layer.style.setProperty("--time", time);
    scenes[story.scene]?.(layer, story);
    if (story.digit) layer.append(el("b", "digit", story.digit));
    if (["shelf", "beam", "reel"].includes(story.scene)) motes(layer);
    dress(layer, story);
    scenery.append(layer);
    layer.offsetWidth;
    layer.classList.add("on");
    if (old) {
        old.classList.remove("on");
        setTimeout(() => old.remove(), 1200);
    }
}

function cover(story) {
    const n = books.indexOf(story.book);
    const card = el("figure", `cover${story.fall ? " off" : ""}`);
    card.dataset.tone = tone(n);
    card.append(el("span", "author", content.books[n].author), el("strong", "", story.book), el("span", "club", "Книжный клуб, 2026"));
    if (story.badge === "rosette") card.append(rosette());
    if (story.badge === "scribble") card.append(art("", `<svg class="scribble" viewBox="0 0 200 300" preserveAspectRatio="none"><path pathLength="1" d="M20,70 C70,10 120,150 60,170 S10,90 110,60 190,170 120,220 30,200 80,130 180,60 170,160 60,290 40,230 150,110 185,250"/></svg>`));
    if (story.stamp) card.append(el("b", "stamp", story.stamp));
    return card;
}

function beam(quote) {
    const box = el("blockquote", "quote");
    if (quote.length > 90) box.dataset.long = "";
    box.dataset.size = quote.length > 110 ? "l" : quote.length > 44 ? "m" : "s";
    quote.split(" ").forEach((word, n) => {
        const part = el("span", "", word);
        part.style.setProperty("--n", n);
        box.append(part, " ");
    });
    return box;
}

function credits(story) {
    const box = el("div", "roll");
    const list = el("ul");
    for (const [name, votes] of story.names) {
        const row = el("li", "", name);
        if (votes > 1) row.append(el("small", "", ` ×${votes}`));
        list.append(row);
    }
    box.append(list);
    return box;
}

function formular(story) {
    const card = el("figure", "formular");
    const list = el("ol");
    const totals = el("dl");
    content.books.forEach((book, n) => {
        const row = el("li");
        row.style.setProperty("--n", n);
        row.append(el("span", "", `${book.author}. ${book.title}`));
        if (story.stamps?.[book.title]) row.append(el("b", "mark", story.stamps[book.title]));
        list.append(row);
    });
    for (const [label, value] of story.totals) {
        const cell = el("div");
        cell.append(el("dt", "", label), el("dd", "", value));
        totals.append(cell);
    }
    card.append(el("span", "kind", story.kind), el("strong", "", story.title), list, totals);
    return card;
}

function options(box, story) {
    const { ask } = story;
    const list = el("div", `options${ask.books ? " books" : ask.people ? " names" : ""}`);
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
    if (ask.menus) {
        for (const book of ask.menus) {
            const group = el("fieldset", "group");
            group.append(el("legend", "", book.title));
            for (const dish of book.dishes) add(group, dish, `${book.title}: ${dish}`);
            list.append(group);
        }
    } else if (ask.books) {
        content.books.forEach((book, n) => add(list, book.title, book.title, { tone: tone(n), author: book.author }));
    } else {
        const taken = (name) => ask.id === "me" && state.taken.includes(name);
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

function count(node, to, delay) {
    const start = performance.now() + delay * 1000;
    const tick = (now) => {
        const part = Math.min(Math.max((now - start) / 1400, 0), 1);
        node.textContent = Math.round(to * (1 - (1 - part) ** 3));
        if (part < 1 && node.isConnected) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
}

function beatOf(story) {
    return story.beat ?? (story.lead ? 2.3 : .3);
}

function fill(page, given) {
    const story = given.done ? wrapUp() : given;
    const beat = beatOf(story);
    const heading = story.ask?.title || story.title;
    const add = (node, delay, reveal = "r") => {
        if (reveal) node.classList.add(reveal);
        node.style.setProperty("--d", `${delay}s`);
        page.append(node);
        return node;
    };
    const poster = (text, target, delay, cap, tall, tag = "h1") => {
        const title = block(text, target, tag);
        title.classList.add("pop");
        title.style.setProperty("--d", `${delay}s`);
        page.append(title);
        size(title, cap, tall);
    };
    const tease = timed && story.lead && beat >= 1.8;
    page.replaceChildren();
    if (story.scene === "chapter") {
        add(el("p", "part", story.part), .35);
        poster(story.title, 10, .5, .2, .56);
        return;
    }
    if (tease) {
        const card = el("div", "tease");
        const text = block(story.lead, 11);
        card.setAttribute("aria-hidden", "true");
        card.append(text);
        page.append(card);
        size(text, .2, .62);
    }
    if (story.lead && story.scene === "say") add(el("p", "tag", story.lead), .2);
    else if (story.lead) page.append(kinetic(el("p", "lead", story.lead), tease ? beat : .3, 45));
    if (story.big) {
        const big = el("h1", "huge", story.big);
        const box = add(el("div", "figure"), beat, "");
        const room = page.clientWidth - parseFloat(getComputedStyle(page).paddingLeft) - parseFloat(getComputedStyle(page).paddingRight);
        big.style.setProperty("--d", `${beat}s`);
        if (story.fill) {
            big.classList.add("fill");
            big.style.setProperty("--fill", `url("${media(story.fill)}")`);
        }
        box.append(big);
        big.style.fontSize = "100px";
        big.style.fontSize = `${Math.min(100 * room / big.offsetWidth, innerHeight * (story.split ? .36 : .25))}px`;
        if (/^\d+$/.test(story.big)) count(big, Number(story.big), beat);
        if (story.stamp) box.append(el("b", "stamp", story.stamp));
    }
    if (heading && story.scene !== "card" && timed && heading.length <= 22) {
        poster(heading, 10, beat, .22, .44);
    } else if (heading && story.scene !== "card") {
        const title = el("h1", "", heading);
        if (story.ask || heading.length > 22) title.dataset.long = "";
        page.append(kinetic(title, beat, 80));
    }
    if (story.seal) add(rosette(...story.seal), beat, "");
    if (story.book) add(cover(story), beat, "");
    if (story.quote && story.scene === "say" && story.quote.length <= 18) poster(story.quote, 9, beat, .2, .4, "blockquote");
    else if (story.quote) add(beam(story.quote), .2, "");
    if (story.scene === "card") add(formular(story), .3, "");
    if (story.scene === "reel") {
        const box = add(credits(story), 0, "");
        const list = box.firstChild;
        list.style.setProperty("--from", `${box.clientHeight}px`);
        list.style.setProperty("--to", `${Math.min((box.clientHeight - list.offsetHeight) / 2, box.clientHeight - list.offsetHeight - 24)}px`);
    }
    if (story.text) page.append(kinetic(el("p", "text", story.text), beat + .7, 28));
    if (story.ask) (story.ask.hint ? field : options)(add(el("div"), beat + .3), story);
    if (story.action) add(el("button", "again", story.action), beat + 1).addEventListener("click", () => (story.to ? pages[deck.findIndex((one) => one.ask === story.to)].scrollIntoView({ behavior: smooth }) : go(1, given)));
    if (story.again) add(el("button", "again", "Посмотреть ещё раз"), beat + 1).addEventListener("click", () => pages[0].scrollIntoView({ behavior: smooth }));
    if (story.note) add(el("p", "note", story.note), beat + 1.2);
}

function drawBars() {
    const list = timed ? deck : asks;
    const now = timed ? at : asks.indexOf(deck[at].ask);
    bars.hidden = now < 0;
    bars.replaceChildren(...list.map((story, n) => {
        const bar = el("i", `${n < now || (n === now && !timed) ? "done" : n === now ? "now" : ""}${story.scene === "chapter" ? " head" : ""}`);
        bar.append(el("b"));
        return bar;
    }));
}

function activate(n) {
    if (n === at || n < 0) return;
    const old = pages[at];
    const story = deck[n];
    const time = `${story.time || (story.lead ? 7.8 : 6)}s`;
    at = n;
    root.dataset.scene = story.tone || story.scene;
    root.style.setProperty("--time", time);
    root.style.setProperty("--beat", `${beatOf(story)}s`);
    setScene(story, time, n);
    if (timed) {
        fill(pages[n], story);
        if (old) setTimeout(() => { if (pages[at] !== old) old.replaceChildren(); }, 600);
    } else if (old?.contains(document.activeElement)) {
        document.activeElement.blur();
    }
    drawBars();
    history.replaceState(null, "", `#${n}`);
}

function go(step, from) {
    const base = from ? deck.indexOf(from) : at;
    pages[base + step]?.scrollIntoView({ behavior: smooth, block: "start" });
}

function pause(on) {
    root.classList.toggle("paused", on);
    const video = layer?.querySelector("video");
    if (video && on) video.pause();
    if (video && !on) video.play().catch(() => {});
}

function locate() {
    const middle = feed.scrollTop + feed.clientHeight / 2;
    activate(pages.findIndex((page) => page.offsetTop <= middle && middle < page.offsetTop + page.offsetHeight));
}

root.classList.toggle("timed", timed);
feed.classList.toggle("anon", !timed && !answers.me);
document.body.append(notice);
say(timed && !state.published ? "Предпросмотр: участники этого пока не видят" : "");
const pages = deck.map((story) => {
    const page = el("section", `page ${timed ? "timed" : "ask"}${story.low ? " low" : ""}${story.split ? " split" : ""}${story.done || (story.ask && story !== who) ? " gated" : ""}`);
    page.dataset.scene = story.scene;
    feed.append(page);
    return page;
});
if (!timed) deck.forEach((story, n) => fill(pages[n], story));

bars.addEventListener("animationend", () => go(1));
feed.addEventListener("scroll", locate, { passive: true });
feed.addEventListener("pointerdown", (e) => {
    if (timed && !e.target.closest("button, a")) pause(true);
});
for (const type of ["pointerup", "pointercancel", "pointerleave"]) feed.addEventListener(type, () => pause(false));
document.addEventListener("keydown", (e) => {
    if (e.target.matches?.("input")) return;
    if (["ArrowDown", "ArrowRight", "PageDown"].includes(e.key)) {
        e.preventDefault();
        go(1);
    }
    if (["ArrowUp", "ArrowLeft", "PageUp"].includes(e.key)) {
        e.preventDefault();
        go(-1);
    }
    if (e.key === " " && timed) {
        e.preventDefault();
        pause(!root.classList.contains("paused"));
    }
});
document.addEventListener("visibilitychange", () => {
    if (timed) pause(document.hidden);
});

feed.scrollTop = pages[Math.min(Number(location.hash.slice(1)) || 0, pages.length - 1)].offsetTop;
locate();
