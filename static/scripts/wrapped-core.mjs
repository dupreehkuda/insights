export function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
}

export function load(key) {
    const base = `https://s3.twcstorage.ru/41a2b926-guideleas/wrapped/${encodeURIComponent(key)}/`;
    return new Promise((done) => {
        const tag = document.createElement("script");
        tag.src = `${base}content.js`;
        tag.onload = () => done({ ...window.wrappedContent, base });
        tag.onerror = () => done(null);
        document.head.append(tag);
    });
}

export function plural(n, one, few, many) {
    if (n % 100 > 10 && n % 100 < 20) return many;
    return [many, one, few, few, few][n % 10] || many;
}

export function questions(content, people) {
    const books = content.books.map((book) => book.title);
    const casts = content.books.filter((book) => book.heroes);
    return [
        { id: "bestClub", title: "Любимая книга клуба за год", books },
        { id: "worst", title: "Какая книга разочаровала, взбесила или не зашла", books },
        { id: "hero", title: "Любимый герой", ...(casts.length ? { casts } : { hint: "Из любой книги" }) },
        { id: "hardest", title: "На каком обсуждении было сложнее всего", books },
        { id: "dish", title: "Любимая еда клуба за год", menus: content.books.filter((book) => book.dishes) },
        { id: "disagree", title: "С кем вы чаще не согласны на встречах", people },
        { id: "agree", title: "С кем вы чаще согласны", people },
    ];
}

export function beatOf(story) {
    return story.beat ?? (story.tease ? 4.5 : story.setup ? 1 : .3);
}

export function lasts(story) {
    const said = [story.tease ? "" : story.setup, story.title, story.text, story.note, story.quote, story.by].join("").length;
    const rows = (story.names || story.notes || []).length;
    const extra = { card: 6, receipt: 5, credits: 3, winner: 2 }[story.kind] || 0;
    const host = story.host ? beatOf(story) + story.host.time + 2.6 : 0;
    return Math.max(story.time || 0, host, beatOf(story) + Math.max(9, 5 + said / 14 + rows * .3) + extra);
}

const fold = (text) => text.toLowerCase().replace(/ё/g, "е").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export function tally(rows) {
    const out = {};
    for (const [question, answer, votes] of rows) {
        const list = (out[question] ||= []);
        const same = list.find((one) => fold(one[0]) === fold(answer));
        if (same) same[1] += votes;
        else list.push([answer, votes]);
    }
    for (const list of Object.values(out)) list.sort((a, b) => b[1] - a[1]);
    return out;
}

export function fillIn(text, stats) {
    const peak = stats.hours.indexOf(Math.max(...stats.hours));
    const values = { ...stats, peak, peakCount: stats.hours[peak] };
    return text.replace(/\{(\w+)(?::([^}]+))?\}/g, (_, name, forms) => forms ? plural(values[name], ...forms.split("|")) : values[name].toLocaleString("ru-RU"));
}

export function crowd(tally, right) {
    const votes = tally.reduce((sum, one) => sum + one, 0);
    const hits = right.reduce((sum, k) => sum + tally[k], 0);
    return { votes, hits, hit: votes > 0 && right.some((k) => tally[k] === Math.max(...tally)) };
}

function mixed(list, seed) {
    const rank = (text) => [...seed + text].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) % 1000003, 7);
    return [...list].sort((a, b) => rank(a) - rank(b));
}

function leaders(list = []) {
    return list.filter((one) => one[1] === list[0][1]).map((one) => one[0]);
}

function verdict(story, list, mine, pool, all = list) {
    const short = (answer) => story.kind === "plate" ? answer.split(": ").pop() : answer;
    const name = (answer) => story.kind === "talk" ? answer : `«${short(answer)}»`;
    const chosen = story.pick && (list.find((one) => fold(one[0]) === fold(story.pick)) || [story.pick, 0]);
    const top = chosen ? [chosen[0]] : leaders(list);
    const count = chosen ? chosen[1] : list[0][1];
    const total = all.reduce((sum, one) => sum + one[1], 0);
    const shown = story.kind === "winner" || story.award ? 4 : 1;
    const each = top.length > 1 && shown > 1;
    const votes = `${each ? "По " : ""}${count} ${plural(count, each ? "голосу" : "голос", "голоса", "голосов")} из ${total}.`;
    const tie = top.length > shown ? ` Столько же голосов: ${top.slice(shown).map(name).join(", ")}.` : "";
    const own = !mine ? "" : top.some((one) => fold(one) === fold(mine)) ? "Ваш голос тоже здесь." : `Ваш голос: ${name(mine)}.`;
    const out = { ...story, text: votes + tie, note: own, top: top.slice(0, shown) };
    const picks = [...new Set([...top.map(short), ...list.map((one) => short(one[0])), ...pool])].slice(0, 4);
    out.guess = story.guess && picks.length > 1 ? { ask: story.guess.ask, right: top.map(short), options: mixed(picks, story.poll) } : null;
    out.tease = story.tease && !out.guess;
    if (story.kind === "winner") out.book = top[0];
    if (story.kind === "talk") out.name = new Intl.ListFormat("ru").format(out.top);
    if (story.kind === "plate") {
        out.dish = short(top[0]);
        out.text = `Из меню к книге «${top[0].split(": ")[0]}». ${out.text}`;
    }
    return out;
}

export function resolve(deck, { results, answers, stats, people = [] }, books = []) {
    const votes = tally(results);
    const picks = Object.fromEntries(deck.filter((story) => story.pick).map((story) => [story.poll, story.pick]));
    const tops = (poll) => (picks[poll] ? [(votes[poll] || []).find((one) => fold(one[0]) === fold(picks[poll]))?.[0] || picks[poll]] : leaders(votes[poll]));
    const pools = { talk: people, plate: books.flatMap((book) => book.dishes || []), winner: books.map((book) => book.title) };
    const stories = deck.map((story) => {
        const out = { ...story };
        for (const field of ["setup", "big", "title", "text"]) if (out[field]) out[field] = fillIn(out[field], stats);
        if (out.hours) out.hours = stats.hours;
        if (out.totals) out.totals = out.totals.map(([label, value]) => [label, fillIn(value, stats)]);
        if (out.marks) out.stamps = Object.fromEntries(out.marks.flatMap(([poll, label]) => tops(poll).map((title) => [title, label])));
        if (out.guess && !out.poll) {
            out.guess = { ...out.guess, ask: fillIn(out.guess.ask, stats), right: [fillIn(out.guess.right, stats)], options: out.guess.options.map((one) => fillIn(one, stats)) };
            out.tease = false;
        }
        if (!out.poll) return out;
        if (!votes[out.poll]) return null;
        if (out.list) return { ...out, names: votes[out.poll].filter((one) => fold(one[0]) !== fold(picks[out.poll] || "")) };
        if (!out.after) return verdict(out, votes[out.poll], answers[out.poll], pools[out.kind] || []);
        const rest = votes[out.poll].filter((one) => one[1] < votes[out.poll][0][1]);
        return rest.length && leaders(votes[out.poll]).includes(out.after) ? verdict(out, rest, null, [], votes[out.poll]) : null;
    }).filter(Boolean);
    return stories.filter((story, n) => story.kind !== "chapter" || (stories[n + 1] && stories[n + 1].kind !== "chapter"));
}
