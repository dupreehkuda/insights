import { el, plural } from "./wrapped-core.mjs";

const box = document.getElementById("voter");
const key = location.pathname.split("/")[2];
const code = (new URLSearchParams(location.search).get("room") || "").toUpperCase().slice(0, 8);
const api = `/api/wrapped/${encodeURIComponent(key)}`;
const hall = `${api}/room/${encodeURIComponent(code)}`;
const hues = ["sun", "sea", "jam", "rose"];
const notice = el("p", "notice", "Нет связи. Пробуем ещё раз");
const live = {};
const REST = 3000;
let player = localStorage.getItem("wrappedPlayer");
let name = localStorage.getItem("wrappedPlayerName") || "";
let people = [];
let view = null;
let pick = null;
let drawn = "";
let trouble = "";
let lost = false;
let joining = false;
let misses = 0;
let turn = 0;
let timer = 0;
let due = 0;
let shown = null;

if (!player) {
    player = crypto.randomUUID ? crypto.randomUUID() : "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
    localStorage.setItem("wrappedPlayer", player);
}

async function call(method, path, body) {
    const cut = new AbortController();
    const stop = setTimeout(() => cut.abort(), 5000);
    try {
        const res = await fetch(hall + path, { method, signal: cut.signal, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
        if (res.status === 404) lost = true;
        return { status: res.status, body: res.ok ? await res.json() : null, why: res.ok ? "" : await res.text() };
    } catch {
        return { status: 0, body: null };
    } finally {
        clearTimeout(stop);
    }
}

function awake() {
    navigator.wakeLock?.request("screen").catch(() => {});
}

function take(next) {
    view = next;
    due = performance.now() + (next.ask?.left || 0);
    if (pick && (next.phase !== "ask" || next.ask.id !== pick.ask)) pick = null;
    draw();
}

async function poll() {
    const run = ++turn;
    clearTimeout(timer);
    const got = await call("GET", `?player=${player}`);
    if (run !== turn) return;
    misses = got.body ? 0 : misses + 1;
    notice.hidden = misses < 3 || lost;
    if (got.body) take(got.body);
    if (lost) return draw();
    if (got.body && !got.body.me && name && !joining) await join(name);
    if (run === turn) timer = setTimeout(poll, document.hidden ? 4000 : 1000);
}

async function join(as) {
    joining = true;
    const got = await call("POST", "/players", { player, name: as });
    joining = false;
    trouble = got.body ? "" : got.why === "taken" ? "Это имя уже в игре на другом телефоне. Если вас выкинуло, войдите ещё раз через 15 секунд. Иначе выберите другое имя." : got.status === 409 ? "В комнате не осталось мест." : got.status === 400 ? "Имя должно быть от 1 до 24 знаков." : "Не получилось войти. Попробуйте ещё раз.";
    if (got.status === 400 || got.status === 409) name = "";
    if (!got.body) return draw(true);
    localStorage.setItem("wrappedPlayerName", (name = as));
    take(got.body);
}

async function vote(choice) {
    const ask = view.ask.id;
    pick = { ask, choice };
    navigator.vibrate?.(15);
    awake();
    draw();
    while (pick?.ask === ask) {
        const got = await call("PUT", "/vote", { player, ask, choice });
        if (got.body) return take(got.body);
        if (got.status >= 400 && got.status < 500) {
            pick = null;
            return poll();
        }
        await new Promise((done) => setTimeout(done, 1200));
    }
}

function burst(node) {
    for (let k = 0; k < 28; k++) {
        const bit = el("i", "bit");
        bit.style.cssText = `left: ${15 + Math.random() * 70}%; --x: ${(Math.random() - .5) * 340}px; --y: ${-70 - Math.random() * 300}px; --r: ${Math.random() * 720 - 360}deg; --d: ${Math.random() * .12}s`;
        node.append(bit);
    }
}

function frame(skin, mark) {
    const band = el("header", "band");
    band.append(el("b", "", "Книжный клуб 2026"), (live.mark = el("i", "", mark)));
    box.className = "voter";
    box.dataset.skin = skin;
    box.replaceChildren(band);
    box.scrollTop = 0;
}

function shout(text, cls = "") {
    const word = Math.max(...text.split(" ").map((one) => one.length));
    const size = text.length > 70 || word > 13 ? "s" : text.length > 16 || word > 7 ? "m" : "l";
    return el("h1", `shout ${size} ${cls}`, text);
}

function choices(ask, mine) {
    const list = el("div", `opts${ask.options.some((one) => one.length > 6) ? " long" : ""}`);
    ask.options.forEach((option, k) => {
        const one = el("button", `opt${mine === k ? " own" : ""}`, option);
        one.type = "button";
        one.style.setProperty("--n", k);
        one.disabled = mine != null || !!ask.right;
        one.addEventListener("click", () => vote(k));
        if (ask.right) {
            one.classList.toggle("true", ask.right.includes(k));
            one.style.setProperty("--v", ask.tally[k] / Math.max(1, ...ask.tally));
            one.append(el("i", "share"), el("b", "tally", ask.tally[k]));
        }
        list.append(one);
    });
    return list;
}

function standing(me) {
    return `Счёт ${me.score} · место ${me.place} из ${view.players.length}`;
}

const screens = {
    load() {
        frame("ink", code);
        box.append(el("p", "lede", "Открываем комнату…"));
    },
    lost() {
        frame("ink", code);
        box.append(shout("Комнаты нет"), el("p", "lede", "Игра закончилась или код устарел. Наведите камеру на код с большого экрана ещё раз."));
    },
    join() {
        const taken = view.players.map((one) => one.name);
        const chips = el("div", "chips");
        const form = el("form", "entry");
        const input = el("input", "typed");
        const send = el("button", "again", "Войти");
        frame("paper", `комната ${code}`);
        for (const one of people.filter((one) => !taken.includes(one))) {
            const chip = el("button", "chip", one);
            chip.type = "button";
            chip.addEventListener("click", () => {
                awake();
                join(one);
            });
            chips.append(chip);
        }
        input.type = "text";
        input.maxLength = 24;
        input.placeholder = chips.children.length ? "Другое имя" : "Ваше имя";
        input.autocomplete = "off";
        input.enterKeyHint = "go";
        input.setAttribute("aria-label", "Ваше имя");
        form.append(input, send);
        form.addEventListener("submit", (e) => {
            e.preventDefault();
            awake();
            if (input.value.trim()) join(input.value.trim());
        });
        box.append(shout("Кто вы?"), el("p", "lede", trouble || "Имя появится на большом экране, счёт — тоже."), chips, form, ...(taken.length ? [el("p", "tab", "Уже играли? Введите то же имя — счёт вернётся")] : []));
    },
    wait(me) {
        const beacon = el("div", "beacon");
        for (let n = 0; n < 4; n++) beacon.appendChild(el("i")).style.setProperty("--n", n);
        frame("ink", `комната ${code}`);
        box.append(el("p", "kicker", "Вы в игре"), shout(me.name), el("p", "lede", "Смотрите на большой экран. Вопросы появятся здесь сами — отвечайте быстрее всех."), beacon, (live.tab = el("p", "tab")));
    },
    ask(me, mine) {
        const { ask } = view;
        frame(hues[view.done.length % hues.length], "");
        box.append((live.fuse = el("i", "fuse")), el("p", "kicker", `Вопрос ${view.done.length + 1}`), shout(ask.text, ask.quote ? "aside" : ""));
        if (ask.quote) box.append(el("p", "cite", `«${ask.quote}»`));
        box.append(choices(ask, mine), (live.tab = el("p", "tab")));
        box.classList.toggle("picked", mine != null);
    },
    told(me, mine) {
        const { ask } = view;
        const hit = mine != null && ask.right.includes(mine);
        const word = shout(hit ? "Верно!" : mine == null ? "Время вышло" : "Мимо");
        frame(hit ? hues[(view.done.length + 3) % hues.length] : "ink", `комната ${code}`);
        box.classList.add("shown");
        box.append(el("p", "kicker", ask.text), word, choices(ask, mine), el("p", "tab", standing(me)));
        if (hit) burst(word);
        navigator.vibrate?.(hit ? [20, 60, 20] : 60);
    },
    over(me) {
        const top = el("ol", "trio");
        const rank = el("div", "medal");
        const win = me.place <= 3;
        frame(win ? "sun" : "ink", "игра окончена");
        rank.append(el("strong", "", me.place), el("span", "", `место из ${view.players.length}`));
        view.players.slice(0, 3).forEach((one, k) => {
            const row = el("li", k === me.place - 1 ? "you" : "");
            row.append(el("b", "", k + 1), el("span", "", one.name), el("em", "", one.score));
            top.append(row);
        });
        box.append(el("p", "kicker", me.place === 1 ? "Победа!" : win ? "Вы на пьедестале" : "Игра окончена"), rank, el("p", "lede", `${me.name}, у вас ${me.score} ${plural(me.score, "верный ответ", "верных ответа", "верных ответов")} из ${view.done.length}.`), top);
        if (win) burst(rank);
    },
};

function draw(force) {
    const me = view?.me;
    const ask = view?.ask;
    const mine = me?.choice ?? (pick && pick.ask === ask?.id ? pick.choice : null);
    if (view?.phase === "told" && shown?.id !== ask.id) {
        shown = { id: ask.id, at: performance.now() };
        setTimeout(draw, REST + 30);
    }
    const rested = view?.phase === "told" && performance.now() - shown.at >= REST;
    const kind = lost ? "lost" : !view ? "load" : !me ? "join" : view.phase === "lobby" || rested ? "wait" : view.phase;
    const sign = [kind, ask?.id, mine, me?.name, kind === "join" ? people.length : ""].join("|");
    if (sign !== drawn || force) {
        drawn = sign;
        screens[kind](me, mine);
    }
    if (kind === "wait") live.tab.textContent = view.done.length ? standing(me) : `В комнате ${view.players.length}`;
    if (kind !== "ask") return;
    const left = Math.max(0, due - performance.now());
    live.mark.textContent = `${Math.ceil(left / 1000)} с`;
    live.fuse.style.setProperty("--left", left / ask.total);
    live.tab.textContent = mine == null ? "Выберите ответ" : `Ответ принят · ответили ${ask.answered} из ${Math.max(view.active, ask.answered)}`;
}

notice.hidden = true;
document.body.append(notice);
document.addEventListener("visibilitychange", () => {
    if (document.hidden) return;
    awake();
    poll();
});
setInterval(() => view?.phase === "ask" && !lost && draw(), 250);
fetch(api).then((res) => (res.ok ? res.json() : null), () => null).then((got) => {
    people = got?.people || [];
    if (view) draw();
});
draw();
(name ? join(name) : Promise.resolve()).then(poll);
