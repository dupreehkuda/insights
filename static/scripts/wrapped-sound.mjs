const step = 60 / 104 / 4;
const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const moods = {
    mono: { chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 64]], kick: [0, 10], clap: [], hat: [4, 12], bass: [0, 8, 14], stab: [], arp: [0, 3, 6, 9, 12] },
    sun: { chords: [[60, 64, 67], [57, 60, 64], [53, 57, 60], [55, 59, 62]], kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 6, 10, 14], bass: [0, 3, 6, 8, 11, 14], stab: [2, 10], arp: [0, 2, 4, 6, 8, 10, 12, 14] },
    sea: { chords: [[62, 65, 69, 72], [58, 62, 65, 69], [55, 58, 62, 65], [57, 61, 64, 67]], kick: [0, 7, 10], clap: [4, 12], hat: [2, 6, 10, 14, 15], bass: [0, 3, 7, 10], stab: [6, 14], arp: [0, 6, 12] },
    jam: { chords: [[53, 57, 60, 64], [50, 53, 57, 60], [55, 58, 62, 65], [48, 52, 55, 58]], kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 3, 6, 10, 11, 14], bass: [0, 2, 6, 8, 10, 14], stab: [3, 6, 11, 14], arp: [0, 4, 8, 12] },
    rose: { chords: [[64, 67, 71, 74], [60, 64, 67, 71], [55, 59, 62, 67], [62, 66, 69, 74]], kick: [0, 4, 8, 12], clap: [4, 12], hat: [2, 6, 10, 14], bass: [0, 2, 4, 6, 8, 10, 12, 14], stab: [2, 6, 10, 14], arp: [0, 3, 6, 8, 11, 14] },
};

export function engine(ctx) {
    const master = new GainNode(ctx, { gain: .7 });
    const squash = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 4 });
    const hiss = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const grain = hiss.getChannelData(0);
    let now = null;
    for (let n = 0; n < grain.length; n++) grain[n] = Math.random() * 2 - 1;
    master.connect(squash).connect(ctx.destination);

    const tone = (out, at, note, type, peak, hold, cutoff) => {
        const osc = new OscillatorNode(ctx, { type, frequency: hz(note) });
        const filter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: cutoff });
        const gain = new GainNode(ctx, { gain: 0 });
        gain.gain.setValueAtTime(0, at);
        gain.gain.linearRampToValueAtTime(peak, at + .012);
        gain.gain.exponentialRampToValueAtTime(.001, at + hold);
        osc.connect(filter).connect(gain).connect(out);
        osc.start(at);
        osc.stop(at + hold + .05);
        return osc;
    };
    const noise = (out, at, type, frequency, peak, hold) => {
        const source = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true });
        const filter = new BiquadFilterNode(ctx, { type, frequency });
        const gain = new GainNode(ctx, { gain: 0 });
        gain.gain.setValueAtTime(peak, at);
        gain.gain.exponentialRampToValueAtTime(.001, at + hold);
        source.connect(filter).connect(gain).connect(out);
        source.start(at);
        source.stop(at + hold + .05);
    };
    const kick = (out, at, peak) => {
        const osc = tone(out, at, 45, "sine", peak, .3, 2000);
        osc.frequency.setValueAtTime(190, at);
        osc.frequency.exponentialRampToValueAtTime(52, at + .11);
    };
    const rise = (out, at, lead) => {
        const source = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true });
        const filter = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 300, Q: 1.4 });
        const gain = new GainNode(ctx, { gain: 0 });
        filter.frequency.setValueAtTime(300, at);
        filter.frequency.exponentialRampToValueAtTime(5200, at + lead);
        gain.gain.setValueAtTime(.001, at);
        gain.gain.exponentialRampToValueAtTime(.2, at + lead);
        gain.gain.setValueAtTime(0, at + lead + .01);
        source.connect(filter).connect(gain).connect(out);
        source.start(at);
        source.stop(at + lead + .05);
        for (const back of [8, 6, 4, 3, 2, 1]) noise(out, at + lead - back * step, "bandpass", 1800, .11, .08);
    };
    const fill = (cue, until) => {
        const mood = moods[cue.hue];
        for (; cue.start + cue.n * step < until; cue.n++) {
            const at = cue.start + cue.n * step;
            const pos = cue.n % 16;
            const chord = mood.chords[Math.floor(cue.n / 16) % 4];
            if (cue.n === 0) {
                kick(cue.bus, at, .8);
                noise(cue.bus, at, "highpass", 5000, cue.calm ? .08 : .2, 1.3);
                for (const note of chord) tone(cue.bus, at, note + 12, "sawtooth", .06, 1.1, 2400);
            }
            if (!cue.calm && cue.n && mood.kick.includes(pos)) kick(cue.bus, at, .7);
            if (!cue.calm && mood.clap.includes(pos)) noise(cue.bus, at, "bandpass", 1600, .24, .16);
            if (mood.hat.includes(pos)) noise(cue.bus, at, "highpass", 7500, cue.calm ? .03 : .08, .05);
            if (mood.bass.includes(pos)) tone(cue.bus, at, chord[0] - (cue.hue === "rose" && pos % 4 ? 0 : 12), "sawtooth", .17, step * 1.8, 460);
            if (!cue.calm && mood.stab.includes(pos)) for (const note of chord) tone(cue.bus, at, note, "sawtooth", .045, .22, 1500);
            if (pos === 0) for (const note of chord) tone(cue.bus, at, note, "triangle", cue.calm ? .07 : .04, step * 15.5, 2200);
            if (mood.arp.includes(pos)) tone(cue.bus, at, chord[(cue.n >> 1) % chord.length] + 12, "triangle", .06, .3, 3000);
        }
    };

    return {
        cue(hue, lead, calm) {
            const at = ctx.currentTime + .03;
            const bus = new GainNode(ctx, { gain: 1 });
            if (now) now.bus.gain.setTargetAtTime(0, at, .03);
            bus.connect(master);
            now = { hue: moods[hue] ? hue : "mono", calm, bus, start: at + lead, n: 0 };
            if (lead > 1) rise(bus, at, lead);
            fill(now, at + .3);
        },
        tick(until = ctx.currentTime + .3) {
            if (now) fill(now, until);
        },
        level(value) {
            master.gain.setTargetAtTime(value, ctx.currentTime, .02);
        },
    };
}
