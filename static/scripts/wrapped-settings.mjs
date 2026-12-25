const KEY = "wrappedSettings";
const defaults = { sound: true, room: true };

export function settings() {
    try {
        return { ...defaults, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
    } catch {
        return { ...defaults };
    }
}

export function setting(name, value) {
    const next = { ...settings(), [name]: value };
    localStorage.setItem(KEY, JSON.stringify(next));
    dispatchEvent(new CustomEvent("wrapped-settings", { detail: next }));
    return next;
}

export function cue(name, detail = {}) {
    dispatchEvent(new CustomEvent("wrapped-cue", { detail: { name, ...detail } }));
}
