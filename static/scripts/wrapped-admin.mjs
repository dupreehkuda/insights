import { el, load, plural, questions, tally } from "./wrapped-core.mjs";

const [, , key, , token] = location.pathname.split("/");
const app = document.getElementById("app");
const api = `/api/wrapped/${encodeURIComponent(key)}`;
const content = await load(key);
let state;
let names;

function button(text, cls, act) {
    const node = el("button", cls, text);
    node.type = "button";
    node.addEventListener("click", act);
    return node;
}

function section(title, ...parts) {
    const box = el("section");
    box.append(el("h2", "", title), ...parts);
    return box;
}

async function refresh() {
    const res = await fetch(`${api}?admin=${encodeURIComponent(token)}`).catch(() => null);
    if (!content || !res?.ok) return app.replaceChildren(el("p", "lost", "Страница не открылась. Проверьте, что ссылка скопирована целиком, и обновите страницу."));
    state = await res.json();
    draw();
}

async function change(method, path, body) {
    const res = await fetch(`${api}/admin/${encodeURIComponent(token)}${path}`, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) }).catch(() => null);
    if (!res?.ok) return alert("Не сохранилось. Проверьте связь и попробуйте ещё раз.");
    await refresh();
}

function settings(patch) {
    return change("POST", "", { people: state.people, published: state.published, ...patch });
}

function status(answered) {
    const box = el("header");
    const total = state.people.length;
    const open = () => confirm("Открыть итоги всем? Опрос закроется: менять ответы будет нельзя.") && settings({ published: true });
    const close = () => confirm("Закрыть итоги и снова открыть опрос?") && settings({ published: false });
    box.append(
        el("h1", "", "Книжный клуб 2026"),
        el("p", "state", state.published ? "Итоги открыты. По ссылке участников сейчас идёт показ итогов, ответы менять нельзя." : `Идёт опрос. ${plural(answered, "Ответил", "Ответили", "Ответили")} ${answered} из ${total}.`),
        state.published ? button("Закрыть итоги и вернуть опрос", "ghost", close) : button("Открыть итоги всем", "main", open),
    );
    return box;
}

function links() {
    const url = `${location.origin}/wrapped/${key}`;
    const field = el("input");
    const copy = button("Скопировать", "ghost", async () => {
        await navigator.clipboard.writeText(url);
        copy.textContent = "Скопировано";
    });
    const row = el("div", "row");
    const preview = el("a", "", state.published ? "Посмотреть итоги" : "Посмотреть итоги до открытия");
    field.readOnly = true;
    field.value = url;
    field.setAttribute("aria-label", "Ссылка для участников");
    preview.href = state.published ? url : `${url}?admin=${encodeURIComponent(token)}`;
    preview.target = "_blank";
    row.append(field, copy);
    return section("Ссылка для участников", row, el("p", "hint", "Одна ссылка на всё: пока идёт опрос, по ней отвечают, после открытия — смотрят итоги."), preview);
}

function people(named) {
    const silent = state.people.filter((name) => !named.some((one) => one.name === name));
    const save = button("Сохранить список", "ghost", () => settings({ people: names.value.split("\n") }));
    const parts = [];
    names = el("textarea");
    names.rows = Math.max(6, state.people.length + 1);
    names.value = state.people.join("\n");
    names.placeholder = "По одному имени в строке";
    names.setAttribute("aria-label", "Список участников");
    parts.push(names, save, el("p", "hint", "Имена появятся в вопросах «Кто вы?», «С кем согласны» и «С кем не согласны»."));
    if (state.respondents.length) {
        const table = el("table");
        for (const one of state.respondents) {
            const row = el("tr");
            const cell = el("td");
            const name = one.name || "без имени";
            cell.append(button("Удалить ответы", "link", () => confirm(`Удалить ответы участника «${name}»? Опрос можно будет пройти заново.`) && change("DELETE", `/answers/${one.respondent}`)));
            row.append(el("th", "", name), el("td", "", `${one.answered} из ${asks.length}`), el("td", "", one.updated), cell);
            table.append(row);
        }
        parts.push(el("h3", "", "Ответили"), table);
    }
    if (silent.length) parts.push(el("h3", "", "Ещё не ответили"), el("p", "", silent.join(", ")));
    return section("Участники", ...parts);
}

function answers() {
    const votes = tally(state.results);
    const parts = [el("p", "hint", "Здесь только общий счёт. Кто как ответил, не видит никто.")];
    for (const ask of asks) {
        const list = votes[ask.id] || [];
        const chart = el("ol", "votes");
        for (const [answer, count] of list) {
            const row = el("li");
            row.style.setProperty("--part", count / list[0][1]);
            row.append(el("span", "", answer), el("b", "", count));
            chart.append(row);
        }
        parts.push(el("h3", "", ask.title), list.length ? chart : el("p", "none", "Ответов пока нет."));
    }
    return section("Ответы", ...parts);
}

function draw() {
    const named = state.respondents.filter((one) => one.name);
    app.replaceChildren(status(named.length), links(), people(named), answers());
}

const asks = content ? questions(content, []) : [];
document.addEventListener("visibilitychange", () => {
    if (!document.hidden && state && names.value === state.people.join("\n")) refresh();
});
refresh();
