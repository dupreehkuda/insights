import test from "node:test";
import assert from "node:assert/strict";
import { soundtrack } from "../static/scripts/wrapped-sound.mjs";

function room(t, fixed, apis = ["setInterval"]) {
    const bus = new EventTarget();
    const made = [];
    t.mock.timers.enable({ apis });
    globalThis.addEventListener = (type, fn) => bus.addEventListener(type, fn);
    globalThis.Audio = class extends EventTarget {
        dataset = {};
        paused = true;
        muted = false;
        currentTime = 0;
        plays = 0;
        level = 1;
        constructor(src = "") {
            super();
            this.src = src;
            made.push(this);
        }
        get volume() {
            return fixed ? 1 : this.level;
        }
        set volume(v) {
            this.level = v;
        }
        get readyState() {
            return this.src && !this.src.includes("nope") ? 4 : 0;
        }
        load() {}
        play() {
            this.paused = false;
            this.plays++;
            return this.readyState ? Promise.resolve() : Promise.reject(new Error("no source"));
        }
        pause() {
            this.paused = true;
        }
    };
    return {
        made,
        cue: (name, detail = {}) => bus.dispatchEvent(new CustomEvent("wrapped-cue", { detail: { name, ...detail } })),
        set: (detail) => bus.dispatchEvent(new CustomEvent("wrapped-settings", { detail })),
        wait: (ms = 1600) => {
            for (let done = 0; done < ms; done += 40) t.mock.timers.tick(40);
        },
        live: () => made.filter((one) => !one.paused).map((one) => `${one.src}@${one.volume}`),
    };
}

const cues = { tick: "tick", reveal: "reveal", miss: "miss", podium: "podium", vote: "vote" };

test("crossfades to the chapter's track and leaves it alone inside the chapter", (t) => {
    const { made, cue, wait, live } = room(t);
    soundtrack({ tracks: ["m0", "m1", "m2"] }, (name) => name, true);
    assert.ok(!made[0].paused && made[0].volume < .1);
    wait();
    assert.deepEqual(live(), ["m0@1"]);
    assert.equal(made[1].src, "m1");
    cue("page", { chapter: 1 });
    wait(80);
    assert.deepEqual(live().map((one) => one.slice(0, 5)), ["m0@0.", "m1@0."]);
    wait();
    assert.deepEqual(live(), ["m1@1"]);
    cue("page", { chapter: 1 });
    cue("page", { chapter: 1 });
    wait();
    assert.equal(made[1].plays, 1);
    assert.equal(made[0].src, "m2");
});

test("finishes one crossfade before starting the next", (t) => {
    const { cue, wait, live } = room(t);
    soundtrack({ tracks: ["m0", "m1", "m2"] }, (name) => name, true);
    wait();
    cue("page", { chapter: 1 });
    wait(400);
    cue("page", { chapter: 2 });
    assert.deepEqual(live().map((one) => one.slice(0, 2)), ["m0", "m1"]);
    wait(4000);
    assert.deepEqual(live(), ["m2@1"]);
});

test("keeps the previous track where a chapter has none or its file does not load", (t) => {
    const { cue, wait, live } = room(t);
    soundtrack({ tracks: ["m0", , "nope", "m3"] }, (name) => name, true);
    for (const chapter of [1, 2]) {
        cue("page", { chapter });
        wait();
        assert.deepEqual(live(), ["m0@1"]);
    }
    cue("page", { chapter: 3 });
    wait(4000);
    assert.deepEqual(live(), ["m3@1"]);
});

test("plays one track through every chapter when the music is a single file", (t) => {
    const { made, cue, wait, live } = room(t);
    soundtrack("music", (name) => name, true);
    for (const chapter of [1, 3, 0]) cue("page", { chapter });
    wait();
    assert.deepEqual(live(), ["music@1"]);
    assert.equal(made[0].plays, 1);
});

test("ducks under a question, rings the cues and comes back on the reveal", (t) => {
    const { made, cue, wait, live } = room(t);
    const rung = () => Object.fromEntries(made.filter((one) => one.plays && cues[one.src]).map((one) => [one.src, one.plays]));
    soundtrack({ tracks: ["m0"], cues: { ...cues, podium: "nope" } }, (name) => name, true);
    wait();
    cue("ask");
    for (let n = 0; n < 15; n++) cue("vote");
    cue("tick");
    cue("tick");
    wait();
    assert.deepEqual(live().filter((one) => one.startsWith("m0")), ["m0@0.3"]);
    cue("reveal", { hit: true });
    cue("reveal", { hit: false });
    cue("podium");
    wait();
    assert.deepEqual(live().filter((one) => one.startsWith("m0")), ["m0@1"]);
    assert.deepEqual(rung(), { tick: 2, reveal: 1, miss: 1, vote: 1 });
    cue("ask");
    wait();
    cue("page", { chapter: 0 });
    wait();
    assert.deepEqual(live().filter((one) => one.startsWith("m0")), ["m0@1"]);
});

test("drops under the host within half a second and comes back when he stops", (t) => {
    const { cue, wait, live } = room(t);
    soundtrack({ tracks: ["m0"] }, (name) => name, true);
    wait();
    cue("talk", { on: true });
    wait(400);
    assert.deepEqual(live(), ["m0@0.12"]);
    cue("talk", { on: false });
    wait();
    assert.deepEqual(live(), ["m0@1"]);
    cue("talk", { on: true });
    wait(400);
    cue("page", { chapter: 0 });
    wait();
    assert.deepEqual(live(), ["m0@1"]);
});

test("switches tracks without a fade where the volume cannot be set", (t) => {
    const { cue, live } = room(t, true);
    soundtrack({ tracks: ["m0", "m1"] }, (name) => name, true);
    cue("page", { chapter: 1 });
    assert.deepEqual(live(), ["m1@1"]);
});

test("holds, resumes and mutes by the caller and by the sound setting", (t) => {
    const { made, cue, set, wait, live } = room(t);
    const sound = soundtrack({ tracks: ["m0", "m1"], cues }, (name) => name, false);
    const muted = () => made.filter((one) => one.muted).map((one) => one.src);
    wait();
    assert.deepEqual(muted(), ["m0", "m1"]);
    sound.mute(false);
    assert.deepEqual(muted(), []);
    set({ sound: false });
    cue("tick");
    assert.deepEqual(muted(), ["m0", "m1", "tick"]);
    set({ sound: true });
    sound.hold(true);
    cue("page", { chapter: 1 });
    wait();
    assert.deepEqual(live().filter((one) => one.startsWith("m")), []);
    sound.hold(false);
    assert.deepEqual(live().filter((one) => one.startsWith("m")), ["m1@1"]);
    assert.deepEqual(muted(), ["tick"]);
});

test("rolls the drum into a reveal with the music held low and drops it when the page changes", (t) => {
    const { made, cue, wait, live } = room(t, false, ["setInterval", "setTimeout"]);
    const music = () => live().filter((one) => one.startsWith("m0"));
    soundtrack({ tracks: ["m0"], cues: { ...cues, roll: "roll" }, roll: 3 }, (name) => name, true);
    const drum = made.find((one) => one.src === "roll");
    wait();
    cue("page", { chapter: 0 });
    cue("roll", { beat: 6.5 });
    wait(3460);
    assert.equal(drum.plays, 0);
    assert.deepEqual(music(), ["m0@0.3"]);
    wait(80);
    assert.equal(drum.plays, 1);
    wait(3440);
    assert.deepEqual(music(), ["m0@0.3"]);
    wait(1700);
    assert.deepEqual(music(), ["m0@1"]);
    cue("roll", { beat: 6.5 });
    cue("page", { chapter: 0 });
    wait(6000);
    assert.equal(drum.plays, 1);
    assert.ok(drum.paused);
    assert.deepEqual(music(), ["m0@1"]);
});
