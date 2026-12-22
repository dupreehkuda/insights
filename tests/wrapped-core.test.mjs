import test from "node:test";
import assert from "node:assert/strict";
import { fillIn, plural, resolve, tally } from "../static/scripts/wrapped-core.mjs";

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
        { scene: "chapter", title: "I" },
        { scene: "shelf", poll: "bestClub" },
        { scene: "shelf", poll: "worst" },
        { scene: "chapter", title: "II" },
        { scene: "talk", poll: "agree" },
        { scene: "chapter", title: "III" },
        { scene: "cloth", poll: "dish" },
        { scene: "reel", poll: "hero", list: true },
        { scene: "card", marks: [["bestClub", "книга года"], ["worst", "не зашла"]], totals: [["инсайтов", "{insights}"]] },
        { scene: "photo", big: "{peak}:00", hours: true },
    ];
    const results = [["bestClub", "Гроздья гнева", 3], ["bestClub", "Голос земли", 3], ["bestClub", "Табия", 1], ["dish", "Голос земли: Тарт с земляникой", 2], ["dish", "Табия: Луковый киш", 1], ["hero", "Бильбо", 1]];
    const out = resolve(deck, { results, answers: { bestClub: "Табия", dish: "Голос земли: Тарт с земляникой" }, stats });

    assert.deepEqual(out.map((story) => story.title || story.poll || story.scene), ["I", "bestClub", "III", "dish", "hero", "card", "photo"]);
    assert.equal(out[1].book, "Гроздья гнева");
    assert.equal(out[1].text, "3 голоса из 7. Столько же голосов: «Голос земли».");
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
    const out = resolve([{ scene: "chapter" }, { scene: "talk", poll: "agree" }, { scene: "chapter" }, { scene: "talk", poll: "disagree" }], { results: [["disagree", "Аня", 1], ["disagree", "Петя", 1]], answers: {}, stats });
    assert.equal(out.length, 2);
    assert.equal(out[1].title, "Аня");
    assert.equal(out[1].text, "1 голос из 2. Столько же голосов: Петя.");
    assert.equal(out[1].note, "");
});
