const key = new URLSearchParams(location.search).get("k") || location.pathname.split("/").filter(Boolean).pop();
const base = `https://s3.twcstorage.ru/41a2b926-guideleas/wrapped/${encodeURIComponent(key)}/`;
const content = await new Promise((done) => {
    const tag = document.createElement("script");
    tag.src = `${base}content.js`;
    tag.onload = () => done(window.wrappedContent);
    tag.onerror = () => done(null);
    document.head.append(tag);
});
if (!content) {
    document.getElementById("feed").append(el("p", "lost", "Страница не открылась. Проверьте, что ссылка скопирована целиком."));
    await new Promise(() => {});
}

const root = document.documentElement;
const scenery = document.getElementById("scenery");
const bars = document.getElementById("bars");
const feed = document.getElementById("feed");
const store = "wrapped2026";
const answers = JSON.parse(localStorage.getItem(store) || "{}");
const books = content.books.map((book) => book.title);
const menus = content.books.filter((book) => book.dishes);
const dishes = menus.flatMap((book) => book.dishes);
const others = () => content.people.filter((name) => name !== answers.me);
const media = (name) => base + name;
const tones = ["coral", "light", "wax", "lilac", "wine"];
const tone = (n) => tones[n % tones.length];
const flat = ["coral", "light", "wax", "lilac", "wine"];
const spots = [[6, 31, -5], [50, 27, 4], [22, 42, 3], [56, 46, -4], [8, 55, 5], [44, 61, -3]];
const tilts = [[-14, -22, -7], [12, -8, 5], [-6, 8, -3], [16, 16, 8], [-10, 26, -5], [4, 34, 3]];
const smooth = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";

const survey = [
    { scene: "shelf", title: "Чем запомнился 2026", text: `${books.length} книг, ${dishes.length} блюд и один проектор. Ответьте на восемь вопросов — итоги соберём из ваших ответов и покажем всем сразу.`, action: "Начать опрос" },
    { scene: "lilac", kind: "choice", id: "me", title: "Кто вы?", options: () => content.people },
    { scene: "coral", kind: "choice", id: "bestClub", question: true, title: "Любимая книга клуба за год", options: () => books },
    { scene: "light", kind: "text", id: "bestEver", question: true, title: "Любимая книга вообще", hint: "Автор и название" },
    { scene: "wine", kind: "choice", id: "worst", question: true, title: "Какая книга разочаровала, взбесила или не зашла", options: () => books },
    { scene: "wax", kind: "text", id: "hero", question: true, title: "Любимый герой", hint: "Из любой книги" },
    { scene: "lilac", kind: "choice", id: "hardest", question: true, title: "На каком обсуждении было сложнее всего", options: () => books },
    { scene: "wine", kind: "choice", id: "dish", question: true, title: "Любимая еда клуба за год", groups: menus },
    { scene: "coral", kind: "choice", id: "disagree", question: true, title: "С кем вы чаще не согласны на встречах", options: others },
    { scene: "light", kind: "choice", id: "agree", question: true, title: "С кем вы чаще согласны", options: others },
    { scene: "beam", title: "Ответы записаны", text: "Их можно менять, пока итоги не открыты.", link: { text: "Посмотреть черновик итогов", href: "?itogi" }, note: "Прототип: ответы пока хранятся только в этом браузере." },
];

const timed = new URLSearchParams(location.search).has("itogi");
const deck = timed ? content.wrapped : survey;
const questions = survey.filter((story) => story.question);
let at = -1;
let layer;

function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
}

function art(cls, markup) {
    const box = el("span", cls);
    box.innerHTML = markup;
    return box.firstElementChild.tagName === "svg" && !cls ? box.firstElementChild : box;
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

function motes(box) {
    for (let n = 0; n < 16; n++) {
        const mote = el("i", "mote");
        mote.style.cssText = `--x: ${(n * 61) % 100}%; --y: ${40 + (n * 37) % 55}%; --s: ${2 + (n * 7) % 4}px; --t: ${9 + (n * 5) % 8}s; --w: ${-((n * 13) % 9)}s`;
        box.append(mote);
    }
}

function save(id, value) {
    if (value) answers[id] = value;
    else delete answers[id];
    if (id === "me") {
        for (const key of ["agree", "disagree"]) if (answers[key] === value) delete answers[key];
        pages.forEach((page, n) => { if (["agree", "disagree"].includes(deck[n].id)) fill(page, deck[n]); });
    }
    localStorage.setItem(store, JSON.stringify(answers));
}

function plate() {
    const roses = Array.from({ length: 14 }, (_, n) => `<g transform="rotate(${n * 360 / 14} 200 200)"><ellipse cx="182" cy="31" rx="12" ry="5" fill="#7fa36b" transform="rotate(-28 182 31)"/><ellipse cx="218" cy="31" rx="12" ry="5" fill="#7fa36b" transform="rotate(28 218 31)"/><circle cx="200" cy="29" r="12" fill="#e58a9c"/><circle cx="200" cy="29" r="6.5" fill="#c95f78"/><circle cx="197.500" cy="26.500" r="2.4" fill="#f8cdd5"/></g>`).join("");
    const box = art("plate", `<svg viewBox="0 0 400 400"><defs><radialGradient id="well"><stop offset=".6" stop-color="#fffaf0"/><stop offset=".69" stop-color="#eadcc0"/><stop offset=".73" stop-color="#fffaf0"/></radialGradient></defs><circle cx="200" cy="200" r="198" fill="url(#well)"/><circle cx="200" cy="200" r="194" fill="none" stroke="#c9a45c" stroke-width="3"/><circle cx="200" cy="200" r="146" fill="none" stroke="#c9a45c" stroke-width="1.5"/>${roses}</svg>`);
    box.append(el("span"));
    return box;
}

function rosette() {
    const burst = Array.from({ length: 36 }, (_, n) => {
        const reach = n % 2 ? 51 : 59;
        const turn = n * Math.PI / 18;
        return `${(60 + reach * Math.cos(turn)).toFixed(1)},${(60 + reach * Math.sin(turn)).toFixed(1)}`;
    }).join(" ");
    return art("rosette", `<svg viewBox="0 0 120 120"><polygon points="${burst}" fill="#f5b83d"/><circle cx="60" cy="60" r="43" fill="#fff3dc"/><circle cx="60" cy="60" r="24" fill="none" stroke="currentColor" stroke-width="1.2"/><g class="spin"><path id="ring" d="M60,60 m-30,0 a30,30 0 1,1 60,0 a30,30 0 1,1 -60,0" fill="none"/><text><textPath href="#ring" textLength="186">книга года ✦ книга года ✦</textPath></text></g><text class="one" x="60" y="69" text-anchor="middle">№1</text></svg>`);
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
        box.append(plate());
    },
    talk(box, story) {
        story.words.forEach((word, n) => {
            const bubble = el("span", "bubble", word);
            bubble.dataset.tone = tone(n + (story.tone === "lilac" ? 4 : 0));
            bubble.style.cssText = `--x: ${spots[n][0]}%; --y: ${spots[n][1]}%; --a: ${spots[n][2]}deg; --d: ${.5 + n * .3}s`;
            box.append(bubble);
        });
    },
    slips(box, story) {
        const pile = el("div", "pile");
        for (let n = 0; n < story.count; n++) {
            const slip = el("div", "slip");
            slip.style.cssText = `--x: ${tilts[n % tilts.length][0]}px; --y: ${tilts[n % tilts.length][1]}px; --a: ${tilts[n % tilts.length][2]}deg; --d: ${.5 + n * .27}s`;
            slip.append(el("small", "", `№ ${n + 1}`), el("span", "", story.slip));
            pile.append(slip);
        }
        pile.append(el("b", "stamp", story.stamp));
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
                chit.style.cssText = `--a: ${tilts[n % tilts.length][2] * .6}deg; --d: ${.4 + n * .13}s`;
                pile.append(chit);
                n++;
            }
        }
        box.append(pile);
    },
    beam(box) {
        box.append(el("i", "candle"), el("i", "candle"), el("i", "candle"));
        box.append(art("", `<svg class="cat" viewBox="0 0 130 140"><path class="tail" d="M96,132 C126,134 134,104 118,90" fill="none" stroke="#f4ead6" stroke-width="10" stroke-linecap="round"/><path d="M28,140 C12,112 20,74 42,60 C37,48 39,36 47,29 L43,8 L60,22 C64,21 68,21 72,22 L89,8 L85,29 C93,36 95,48 90,60 C112,74 120,112 104,140 Z" fill="#f4ead6"/></svg>`));
    },
    photo(box, story) {
        box.style.backgroundImage = `url("${media(story.photo)}")`;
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
    const key = story.scene + (story.tone || "") + (story.photo || "") + (story.ticker ? "t" : "") + (flat.includes(story.tone || story.scene) ? n : "");
    if (layer?.dataset.key === key) return dress(layer, story);
    const old = layer;
    layer = el("div", `scene ${story.scene} ${story.tone || ""} pat${n % 5}`);
    layer.dataset.key = key;
    layer.style.setProperty("--time", time);
    scenes[story.scene]?.(layer, story);
    if (["shelf", "beam"].includes(story.scene) || story.tone === "dark") motes(layer);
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
    quote.split(" ").forEach((word, n) => {
        const part = el("span", "", word);
        part.style.setProperty("--n", n);
        box.append(part, " ");
    });
    return box;
}

const kinds = {
    choice(box, story) {
        const list = el("div", "options");
        const add = (parent, label, value = label) => {
            const row = el("label", "option");
            const input = el("input");
            input.type = "radio";
            input.name = story.id;
            input.value = value;
            input.checked = answers[story.id] === value;
            row.append(input, el("span", "", label));
            parent.append(row);
        };
        if (story.groups) {
            for (const book of story.groups) {
                const group = el("fieldset", "group");
                group.append(el("legend", "", book.title));
                for (const dish of book.dishes) add(group, dish, `${book.title}: ${dish}`);
                list.append(group);
            }
        } else {
            for (const option of story.options()) add(list, option);
        }
        let tapped = false;
        list.addEventListener("pointerdown", () => { tapped = true; });
        list.addEventListener("change", (e) => {
            save(story.id, e.target.value);
            if (tapped) setTimeout(() => go(1, story), 280);
            tapped = false;
        });
        box.append(list);
    },
    text(box, story) {
        const input = el("input", "line");
        const next = el("button", "again", "Дальше");
        input.type = "text";
        input.maxLength = 120;
        input.placeholder = story.hint;
        input.value = answers[story.id] || "";
        input.setAttribute("aria-label", story.title);
        input.addEventListener("input", () => save(story.id, input.value.trim()));
        input.addEventListener("keydown", (e) => { if (e.key === "Enter") go(1, story); });
        next.type = "button";
        next.addEventListener("click", () => go(1, story));
        box.classList.add("field");
        box.append(input, next);
    },
};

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
    return story.beat ?? (story.lead ? 2.1 : .3);
}

function fill(page, story) {
    const beat = beatOf(story);
    const add = (node, delay, reveal = "r") => {
        if (reveal) node.classList.add(reveal);
        node.style.setProperty("--d", `${delay}s`);
        page.append(node);
        return node;
    };
    page.replaceChildren();
    if (story.lead) page.append(kinetic(el("p", "lead", story.lead), .3, 45));
    if (story.big) {
        const big = add(el("h1", "huge", story.big), beat, "");
        if (/^\d+$/.test(story.big)) count(big, Number(story.big), beat);
        else big.classList.add("wide");
        big.dataset.len = story.big.length;
        if (story.fill) {
            big.classList.add("fill");
            big.style.setProperty("--fill", `url("${media(story.fill)}")`);
        }
    }
    if (story.title) {
        const title = el("h1", "", story.title);
        if (story.kind || story.title.length > 22) title.dataset.long = "";
        page.append(kinetic(title, beat, 80));
    }
    if (story.book) add(cover(story), beat, "");
    if (story.quote) add(beam(story.quote), .2, "");
    if (story.text) page.append(kinetic(el("p", "text", story.text), beat + .7, 28));
    if (story.kind) kinds[story.kind](add(el("div"), beat + .3), story);
    if (story.action) add(el("button", "again", story.action), beat + 1).addEventListener("click", () => go(1, story));
    if (story.link) add(el("a", "more", story.link.text), beat + 1).href = story.link.href;
    if (story.again) add(el("button", "again", "Посмотреть ещё раз"), beat + 1).addEventListener("click", () => pages[0].scrollIntoView({ behavior: smooth }));
    if (story.note) add(el("p", "note", story.note), beat + 1.2);
}

function drawBars() {
    const list = timed ? deck : questions;
    const now = timed ? at : questions.indexOf(deck[at]);
    bars.hidden = now < 0;
    bars.replaceChildren(...list.map((_, n) => {
        const bar = el("i", n < now || (n === now && !timed) ? "done" : n === now ? "now" : "");
        bar.append(el("b"));
        return bar;
    }));
}

function activate(n) {
    if (n === at || n < 0) return;
    const old = pages[at];
    const story = deck[n];
    const time = `${story.time || (story.lead ? 7.5 : 6)}s`;
    at = n;
    root.dataset.scene = story.tone || story.scene;
    root.style.setProperty("--time", time);
    root.style.setProperty("--beat", `${beatOf(story)}s`);
    setScene(story, time, n);
    if (timed) {
        fill(pages[n], story);
        if (old) setTimeout(() => { if (pages[at] !== old) old.replaceChildren(); }, 600);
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
const pages = deck.map((story) => {
    const page = el("section", `page ${timed ? "timed" : "ask"}${story.low ? " low" : ""}${story.split ? " split" : ""}`);
    feed.append(page);
    if (!timed) fill(page, story);
    return page;
});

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
