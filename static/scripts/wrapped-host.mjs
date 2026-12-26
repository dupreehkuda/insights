import QrCreator from "./vendor/qr-creator.min.js";
import { settings } from "./wrapped-settings.mjs";

export function desk(key) {
    const api = `/api/wrapped/${encodeURIComponent(key)}/room`;
    const store = `wrappedRoom:${key}`;
    const fans = new Set();
    const room = { code: "", secret: "", state: null, alive: false };
    let due = 0;
    let fast = false;
    let turn = 0;
    let timer = 0;

    async function call(method, path, body) {
        const cut = new AbortController();
        const stop = setTimeout(() => cut.abort(), 4000);
        try {
            const res = await fetch(api + path, { method, signal: cut.signal, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
            if ((res.status === 404 || res.status === 403) && path) room.alive = false;
            return res.ok ? await res.json() : null;
        } catch {
            return null;
        } finally {
            clearTimeout(stop);
        }
    }

    function take(view) {
        if (!view) return false;
        room.state = view;
        room.alive = true;
        due = performance.now() + (view.ask?.left || 0);
        for (const fan of fans) fan(view);
        return true;
    }

    function look() {
        return call("GET", `/${room.code}?host=${room.secret}`);
    }

    async function poll() {
        const run = ++turn;
        clearTimeout(timer);
        if (!room.alive) return;
        take(await look());
        if (run === turn) timer = setTimeout(poll, fast ? 900 : 5000);
    }

    async function host(path, body) {
        const send = () => call("PUT", `/${room.code}/${path}`, { secret: room.secret, ...body });
        const view = room.alive ? await send() || (room.alive ? await send() : null) : null;
        take(view);
        return view;
    }

    return Object.assign(room, {
        on: () => room.alive && settings().room,
        left: () => Math.max(0, due - performance.now()),
        link: () => `${location.origin}/wrapped/${key}?room=${room.code}`,
        address: () => `${location.host}/room/${room.code}`,
        watch: (fan) => (fans.add(fan), () => fans.delete(fan)),
        ask: (id, guess, seconds) => host("ask", { id, ...guess, seconds }),
        reveal: (id, right) => host("reveal", { id, right }),
        finish: () => host("finish"),
        lobby: () => host("lobby"),
        pace(on) {
            fast = on;
            poll();
        },
        async open(fresh) {
            let kept = null;
            try {
                kept = fresh ? null : JSON.parse(localStorage.getItem(store));
            } catch {}
            if (kept?.code) {
                Object.assign(room, kept);
                if (take(await look())) return (room.kept = true);
            }
            const made = await call("POST", "");
            if (!made) return (room.alive = false);
            Object.assign(room, made, { state: null, kept: false });
            localStorage.setItem(store, JSON.stringify(made));
            return take(await look());
        },
        qr() {
            const canvas = document.createElement("canvas");
            QrCreator.render({ text: room.link(), radius: 0, ecLevel: "M", fill: "#18142c", background: null, size: 720 }, canvas);
            return canvas;
        },
    });
}
