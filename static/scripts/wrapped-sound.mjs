import { settings } from "./wrapped-settings.mjs";

const FADE = 1500;
const STEP = 40;
const DUCK = .3;
const HUSH = .12;
const GAP = 300;

export function soundtrack(music, media, loud) {
    const tracks = typeof music === "string" ? [music] : music.tracks || [];
    const decks = [new Audio(), new Audio()];
    const fx = Object.fromEntries(Object.entries(music.cues || {}).map(([name, file]) => [name, new Audio(media(file))]));
    const spots = {};
    const lead = music.roll || 1.7;
    const probe = new Audio();
    let now = decks[0];
    let next = null;
    let chapter = 0;
    let off = !loud;
    let quiet = !settings().sound;
    let held = false;
    let asking = false;
    let talking = false;
    let rolling = false;
    let drum = 0;
    let timer = 0;
    let voted = -GAP;
    probe.volume = .5;
    const fixed = probe.volume !== .5;
    const idle = () => decks.find((one) => one !== now);
    const pick = (k) => tracks.slice(0, k + 1).reverse().find(Boolean);

    function put(one, file) {
        if (!file || one.dataset.file === file) return;
        if (one.dataset.file) spots[one.dataset.file] = one.currentTime;
        one.dataset.file = file;
        one.src = media(file);
    }

    function fade() {
        const want = pick(chapter);
        const turn = want && want !== now.dataset.file;
        let busy = false;
        for (const one of decks) {
            const to = one !== now ? 0 : talking ? HUSH : asking || rolling ? DUCK : 1;
            const gap = to - one.volume;
            const pace = (talking ? 5 : 1) * STEP / FADE;
            if (!fixed && gap) one.volume = Math.abs(gap) > pace ? one.volume + Math.sign(gap) * pace : to;
            if (!fixed && one.volume !== to) busy = true;
            else if (one !== now && !one.paused) one.pause();
        }
        if (busy && !timer) timer = setInterval(fade, STEP);
        if (!busy && timer) timer = clearInterval(timer);
        if (!fixed && idle().volume) return;
        next = turn ? idle() : null;
        put(idle(), turn ? want : pick(chapter + 1) !== now.dataset.file && pick(chapter + 1));
        if (turn && next.readyState > 2) flip();
    }

    function flip() {
        now = next;
        next = null;
        now.muted = off || quiet;
        if (!held) now.play().catch(() => {});
        fade();
    }

    function ring(name) {
        const one = fx[name];
        if (!one) return;
        one.muted = off || quiet;
        one.currentTime = 0;
        one.play().catch(() => {});
    }

    function hush() {
        for (const one of decks) one.muted = off || quiet;
    }

    for (const one of decks) {
        one.loop = true;
        one.preload = "auto";
        if (!fixed) one.volume = 0;
        one.addEventListener("loadedmetadata", () => {
            if (spots[one.dataset.file]) one.currentTime = spots[one.dataset.file];
        });
        one.addEventListener("canplay", () => {
            if (one === next) flip();
        });
    }
    for (const one of [...decks, ...Object.values(fx)]) one.load();
    addEventListener("wrapped-cue", ({ detail }) => {
        const { name } = detail;
        if (name === "page") {
            asking = false;
            talking = false;
            rolling = false;
            clearTimeout(drum);
            fx.roll?.pause();
            chapter = detail.chapter;
        }
        if (name === "roll" && fx.roll) {
            rolling = true;
            drum = setTimeout(() => {
                ring("roll");
                drum = setTimeout(() => {
                    rolling = false;
                    fade();
                }, (lead + .5) * 1000);
            }, Math.max(detail.beat - lead, 0) * 1000);
        }
        if (name === "ask") asking = true;
        if (name === "talk") talking = detail.on;
        if (name === "reveal") {
            asking = false;
            ring(detail.hit === false ? "miss" : "reveal");
        }
        if (name === "tick" || name === "podium") ring(name);
        if (name === "vote" && performance.now() - voted > GAP) {
            voted = performance.now();
            ring("vote");
        }
        fade();
    });
    addEventListener("wrapped-settings", ({ detail }) => {
        quiet = !detail.sound;
        hush();
    });
    put(now, pick(0));
    hush();
    now.play().catch(() => {});
    fade();
    return {
        hold(on) {
            held = on;
            if (on) for (const one of decks) one.pause();
            else now.play().catch(() => {});
        },
        mute(on) {
            off = on;
            hush();
        },
    };
}
