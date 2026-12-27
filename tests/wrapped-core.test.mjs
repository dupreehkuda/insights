import test from "node:test";
import assert from "node:assert/strict";
import { crowd, fillIn, lasts, plural, questions, resolve, tally } from "../static/scripts/wrapped-core.mjs";

const stats = { insights: 173, chars: 36905, hours: Array.from({ length: 24 }, (_, hour) => hour === 19 ? 77 : 1) };

test("picks the Russian plural form", () => {
    const forms = (n) => plural(n, "голос", "голоса", "голосов");
    assert.deepEqual([1, 2, 5, 11, 12, 21, 22, 25, 111, 0].map(forms), ["голос", "голоса", "голосов", "голосов", "голосов", "голос", "голоса", "голосов", "голосов", "голосов"]);
});

test("counts answers that differ only in case, ё and punctuation as one", () => {
    const votes = tally([["hero", "Том Джоуд", 2], ["hero", "Бильбо", 2], ["hero", "том  джоуд!", 1], ["hero", "Ёжик", 1], ["hero", "ежик", 1], ["dish", "Лазанья", 1]]);
    assert.deepEqual(votes.hero, [["Том Джоуд", 3], ["Бильбо", 2], ["Ёжик", 2]]);
    assert.deepEqual(votes.dish, [["Лазанья", 1]]);
});

test("puts live numbers and their word forms into the text", () => {
    assert.equal(fillIn("{insights} {insights:инсайт|инсайта|инсайтов}, {chars} знаков, пик в {peak}:00 — {peakCount}", stats), "173 инсайта, 36 905 знаков, пик в 19:00 — 77");
    assert.equal(fillIn("без подстановок", stats), "без подстановок");
});

test("builds the result screens from votes and drops the ones nobody answered", () => {
    const deck = [
        { kind: "chapter", title: "I" },
        { kind: "winner", poll: "bestClub" },
        { kind: "winner", poll: "worst" },
        { kind: "chapter", title: "II" },
        { kind: "talk", poll: "agree" },
        { kind: "chapter", title: "III" },
        { kind: "plate", poll: "dish" },
        { kind: "credits", poll: "hero", list: true },
        { kind: "card", marks: [["bestClub", "книга года"], ["worst", "не зашла"]], totals: [["инсайтов", "{insights}"]] },
        { kind: "hours", big: "{peak}:00", hours: true },
    ];
    const results = [["bestClub", "Гроздья гнева", 3], ["bestClub", "Голос земли", 3], ["bestClub", "Табия", 1], ["dish", "Голос земли: Тарт с земляникой", 2], ["dish", "Табия: Луковый киш", 1], ["hero", "Бильбо", 1]];
    const out = resolve(deck, { results, answers: { bestClub: "Табия", dish: "Голос земли: Тарт с земляникой" }, stats });

    assert.deepEqual(out.map((story) => story.title || story.poll || story.kind), ["I", "bestClub", "III", "dish", "hero", "card", "hours"]);
    assert.equal(out[1].book, "Гроздья гнева");
    assert.equal(out[1].text, "По 3 голоса из 7.");
    assert.deepEqual(out[1].top, ["Гроздья гнева", "Голос земли"]);
    assert.equal(out[1].note, "Ваш голос: «Табия».");
    assert.equal(out[3].dish, "Тарт с земляникой");
    assert.equal(out[3].text, "Из меню к книге «Голос земли». 2 голоса из 3.");
    assert.equal(out[3].note, "Ваш голос тоже здесь.");
    assert.deepEqual(out[4].names, [["Бильбо", 1]]);
    assert.deepEqual(out[5].stamps, { "Гроздья гнева": "книга года", "Голос земли": "книга года" });
    assert.deepEqual(out[5].totals, [["инсайтов", "173"]]);
    assert.equal(out[6].big, "19:00");
    assert.equal(out[6].hours, stats.hours);
});

test("names people without quotes and keeps an empty poll section out", () => {
    const out = resolve([{ kind: "chapter" }, { kind: "talk", poll: "agree" }, { kind: "chapter" }, { kind: "talk", poll: "disagree" }], { results: [["disagree", "Аня", 1], ["disagree", "Петя", 1]], answers: {}, stats });
    assert.equal(out.length, 2);
    assert.equal(out[1].name, "Аня");
    assert.equal(out[1].text, "1 голос из 2. Столько же голосов: Петя.");
    assert.equal(out[1].note, "");
    const prized = resolve([{ kind: "talk", poll: "disagree", award: "Оппонент года" }], { results: [["disagree", "Аня", 2], ["disagree", "Петя", 2], ["disagree", "Вера", 1]], answers: {}, stats })[0];
    assert.equal(prized.name, "Аня и Петя");
    assert.equal(prized.text, "По 2 голоса из 5.");
    assert.deepEqual(prized.top, ["Аня", "Петя"]);
    const stars = { kind: "talk", poll: "disagree", after: "Аня", award: "Восходящая звезда", words: [] };
    const lead = { results: [["disagree", "Аня", 3], ["disagree", "Петя", 2], ["disagree", "Вера", 2], ["disagree", "Гоша", 1]], answers: { disagree: "Петя" }, stats };
    const next = resolve([stars], lead)[0];
    assert.deepEqual(next.top, ["Петя", "Вера"]);
    assert.equal(next.name, "Петя и Вера");
    assert.equal(next.text, "По 2 голоса из 8.");
    assert.equal(next.note, "");
    assert.equal(resolve([stars], { ...lead, results: [["disagree", "Петя", 3], ["disagree", "Аня", 2]] }).length, 0);
    assert.equal(resolve([stars], { ...lead, results: [["disagree", "Аня", 3]] }).length, 0);
    const tied = { results: [["bestClub", "Гроздья гнева", 3], ["bestClub", "Голос земли", 3], ["bestClub", "Табия", 1], ["hero", "Том Джоуд", 2], ["hero", "Бильбо", 2]], answers: { bestClub: "Табия" }, stats };
    const [book, roll, hero, card] = resolve([
        { kind: "winner", poll: "bestClub", pick: "голос земли", guess: { ask: "?" } },
        { kind: "credits", poll: "hero", list: true },
        { kind: "talk", poll: "hero", pick: "Бильбо", award: "Герой года", words: [] },
        { kind: "card", marks: [["bestClub", "книга года"]], totals: [] },
    ], tied, [{ title: "Гроздья гнева" }, { title: "Голос земли" }]);
    assert.deepEqual([book.book, book.top, book.text], ["Голос земли", ["Голос земли"], "3 голоса из 7."]);
    assert.deepEqual(book.guess.right, ["Голос земли"]);
    assert.deepEqual(roll.names, [["Том Джоуд", 2]]);
    assert.deepEqual([hero.name, hero.text], ["Бильбо", "2 голоса из 4."]);
    assert.deepEqual(card.stamps, { "Голос земли": "книга года" });
    const many = resolve([{ kind: "winner", poll: "worst" }], { results: ["А", "Б", "В", "Г", "Д"].map((title) => ["worst", title, 1]), answers: {}, stats })[0];
    assert.deepEqual(many.top, ["А", "Б", "В", "Г"]);
    assert.equal(many.text, "По 1 голосу из 5. Столько же голосов: «Д».");
});

test("keeps a screen up for as long as its text takes to read", () => {
    const short = lasts({ kind: "quote", quote: "Бабай", by: "Самый короткий инсайт года" });
    const long = lasts({ kind: "quote", quote: "а".repeat(150), by: "«Машина времени»" });
    const reveal = lasts({ kind: "winner", tease: true, setup: "Одну книгу вы назвали любимой чаще остальных", title: "Книга года", text: "4 голоса из 7." });
    assert.equal(short, 9.3);
    assert.ok(long > short + 6 && long < 20);
    assert.equal(reveal, 15.5);
    assert.equal(lasts({ kind: "quote", quote: "Бабай", by: "Самый короткий инсайт года", time: 6.5 }), short);
    assert.equal(lasts({ kind: "card", time: 30 }), 30);
    assert.equal(lasts({ kind: "card", setup: "Весь год на одной карточке", time: 12 }), 16);
    assert.equal(lasts({ kind: "chapter", title: "в которой голосуете вы", host: { time: 12 } }), 14.9);
    assert.equal(lasts({ kind: "chapter", title: "в которой голосуете вы", host: { time: 3 } }), 9.3);
});

test("turns a fact into a guess with the real answer among the options", () => {
    const deck = [
        { kind: "field", big: "{insights}", guess: { ask: "Сколько инсайтов?", options: ["90", "130", "{insights}", "240"], right: "{insights}" } },
        { kind: "winner", poll: "bestClub", tease: true, guess: { ask: "Какую книгу назвали любимой?" } },
        { kind: "talk", poll: "agree", tease: true, guess: { ask: "С кем соглашаются?" } },
    ];
    const state = { stats, answers: {}, people: ["Аня", "Боря", "Вера"], results: [["bestClub", "Гроздья гнева", 3], ["bestClub", "Голос земли", 3], ["bestClub", "Машина времени", 1], ["agree", "Аня", 2]] };
    const [count, book, talk] = resolve(deck, state, [{ title: "Гроздья гнева" }, { title: "Голос земли" }, { title: "Машина времени" }, { title: "Две крепости" }, { title: "Табия тридцать два" }]);
    assert.deepEqual(count.guess, { ask: "Сколько инсайтов?", right: ["173"], options: ["90", "130", "173", "240"] });
    assert.equal(resolve([{ kind: "quote", quote: "Старик - легенда!", guess: { ask: "Про какую книгу?", quote: "Старик - легенда!", options: ["А", "Б"], right: "Б" } }], state)[0].guess.quote, "Старик - легенда!");
    assert.deepEqual(book.guess.right, ["Гроздья гнева", "Голос земли"]);
    assert.deepEqual([...book.guess.options].sort(), ["Голос земли", "Гроздья гнева", "Две крепости", "Машина времени"]);
    assert.equal(book.tease, false);
    assert.deepEqual([...talk.guess.options].sort(), ["Аня", "Боря", "Вера"]);
    assert.equal(resolve([{ kind: "winner", poll: "bestClub", tease: true, guess: { ask: "?" } }], { ...state, results: [["bestClub", "Гроздья гнева", 1]] })[0].tease, true);
});

test("offers heroes from the books of the year and falls back to free text without them", () => {
    const books = [{ title: "Гроздья гнева", heroes: ["Том Джоуд", "Ма Джоуд"] }, { title: "Голос земли" }];
    const pick = (list) => list.find((ask) => ask.id === "hero");
    assert.deepEqual(pick(questions({ books }, [])).casts, [books[0]]);
    assert.equal(pick(questions({ books }, [])).hint, undefined);
    assert.equal(pick(questions({ books: [books[1]] }, [])).hint, "Из любой книги");
});

test("calls the room right when a right option leads the vote", () => {
    assert.deepEqual(crowd([1, 5, 2, 0], [1]), { votes: 8, hits: 5, hit: true });
    assert.deepEqual(crowd([4, 3, 0, 0], [1]), { votes: 7, hits: 3, hit: false });
    assert.deepEqual(crowd([3, 3, 1, 0], [1, 2]), { votes: 7, hits: 4, hit: true });
    assert.deepEqual(crowd([0, 0, 0, 0], [2]), { votes: 0, hits: 0, hit: false });
});
