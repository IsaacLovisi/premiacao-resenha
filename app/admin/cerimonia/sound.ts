// Everything here is synthesized with the Web Audio API: no audio files, no licensing.
// Browsers only allow sound after a user gesture, so nothing plays until unlock() runs.

export type Sfx =
  | "whoosh"
  | "boing"
  | "rise"
  | "choir"
  | "chime"
  | "glitch"
  | "sparkle"
  | "pluck"
  | "trombone"
  | "slow"
  | "clicks"
  | "chick"
  | "ironpig"
  | "forest"
  | "sneak"
  | "npc"
  | "spray";

const freq = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// Fmaj7 · Dm7 · Gm7 · C7, one bar each: a laid-back "awards night" loop.
const CHORDS = [
  { root: 41, notes: [53, 57, 60, 64] },
  { root: 38, notes: [50, 53, 57, 60] },
  { root: 43, notes: [55, 58, 62, 65] },
  { root: 36, notes: [48, 52, 55, 58] },
];
const BPM = 92;
const SIXTEENTH = 60 / BPM / 4;

class SoundEngine {
  private ctx?: AudioContext;
  private master?: GainNode;
  private musicBus?: GainNode;
  private sfxBus?: GainNode;
  private noise?: AudioBuffer;
  private timer?: ReturnType<typeof setInterval>;
  private nextTime = 0;
  private fileUrls: Record<string, string> = {};
  private files = new Map<string, AudioBuffer>();
  private step = 0;
  enabled = true;

  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.enabled ? 0.9 : 0;
      this.master.connect(this.ctx.destination);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.45;
      this.musicBus.connect(this.master);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.connect(this.master);
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let k = 0; k < len; k++) d[k] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    this.startMusic();
    this.loadFiles();
  }

  /** Organizer-uploaded files that replace a synthesized sound (e.g. "porco"). */
  setFiles(urls: Record<string, string>) {
    this.fileUrls = urls;
    this.loadFiles();
  }

  private loadFiles() {
    if (!this.ctx) return;
    for (const [name, url] of Object.entries(this.fileUrls)) {
      if (this.files.has(name)) continue;
      fetch(url)
        .then((r) => r.arrayBuffer())
        .then((buf) => this.ctx!.decodeAudioData(buf))
        .then((audio) => this.files.set(name, audio))
        .catch(() => {});
    }
  }

  private playFile(name: string, t: number, gain = 0.9) {
    const buffer = this.files.get(name);
    if (!buffer) return false;
    const src = this.ctx!.createBufferSource();
    src.buffer = buffer;
    const g = this.ctx!.createGain();
    g.gain.value = gain;
    src.connect(g).connect(this.sfxBus!);
    src.start(t);
    return true;
  }

  setEnabled(on: boolean) {
    this.enabled = on;
    if (this.ctx && this.master) this.master.gain.setTargetAtTime(on ? 0.9 : 0, this.ctx.currentTime, 0.05);
  }

  /** Lowers the music under the drumroll / reveal, then brings it back. */
  duck(on: boolean) {
    if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(on ? 0.08 : 0.45, this.ctx.currentTime, 0.25);
  }

  fadeOutMusic() {
    if (this.ctx && this.musicBus) this.musicBus.gain.setTargetAtTime(0, this.ctx.currentTime, 1.2);
  }

  /* ---------- building blocks ---------- */

  private get ready() {
    return !!this.ctx && this.ctx.state === "running";
  }

  private tone(
    f: number,
    t: number,
    dur: number,
    { type = "sine", gain = 0.2, attack = 0.005, bus = this.sfxBus, glideTo, filter }: {
      type?: OscillatorType;
      gain?: number;
      attack?: number;
      bus?: AudioNode;
      glideTo?: number;
      filter?: number;
    } = {},
  ) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let node: AudioNode = o;
    if (filter) {
      const lp = c.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = filter;
      o.connect(lp);
      node = lp;
    }
    node.connect(g).connect(bus!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  private hiss(
    t: number,
    dur: number,
    { gain = 0.2, type = "highpass", f = 6000, q = 0.7, sweepTo, bus = this.sfxBus }: {
      gain?: number;
      type?: BiquadFilterType;
      f?: number;
      q?: number;
      sweepTo?: number;
      bus?: AudioNode;
    } = {},
  ) {
    const c = this.ctx!;
    const src = c.createBufferSource();
    src.buffer = this.noise!;
    const flt = c.createBiquadFilter();
    flt.type = type;
    flt.frequency.setValueAtTime(f, t);
    if (sweepTo) flt.frequency.exponentialRampToValueAtTime(sweepTo, t + dur);
    flt.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + Math.min(0.02, dur / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(flt).connect(g).connect(bus!);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  /* ---------- soundtrack ---------- */

  private startMusic() {
    if (this.timer || !this.ctx) return;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  private schedule() {
    const c = this.ctx!;
    while (this.nextTime < c.currentTime + 0.12) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += SIXTEENTH;
      this.step = (this.step + 1) % 64;
    }
  }

  private playStep(step: number, t: number) {
    const bus = this.musicBus!;
    const chord = CHORDS[Math.floor(step / 16)];
    const s = step % 16;
    if (s === 0)
      for (const n of chord.notes)
        this.tone(freq(n), t, SIXTEENTH * 16, { type: "sawtooth", gain: 0.035, attack: 0.25, bus, filter: 900 });
    if ([0, 6, 8, 14].includes(s)) this.tone(freq(chord.root), t, SIXTEENTH * 2.5, { type: "triangle", gain: 0.22, bus });
    if (s === 0 || s === 8) this.tone(110, t, 0.25, { gain: 0.35, glideTo: 45, bus });
    if (s === 4 || s === 12) this.hiss(t, 0.12, { gain: 0.06, type: "bandpass", f: 1800, q: 0.8, bus });
    if (s % 2 === 0) this.hiss(t, 0.04, { gain: s % 4 === 2 ? 0.05 : 0.025, f: 8000, bus });
    if (s % 2 === 1 && step >= 32) {
      const n = chord.notes[(s >> 1) % 4] + 12;
      this.tone(freq(n), t, 0.18, { type: "triangle", gain: 0.03, bus });
    }
  }

  /* ---------- ceremony moments ---------- */

  /** Snare roll with a timpani swell; returns a function that stops it early. */
  drumroll(seconds: number) {
    if (!this.ready) return () => {};
    const c = this.ctx!;
    const roll = c.createGain();
    roll.connect(this.sfxBus!);
    const t0 = c.currentTime;
    let t = t0;
    while (t < t0 + seconds) {
      const p = (t - t0) / seconds;
      this.hiss(t, 0.06, { gain: 0.12 + p * 0.45, type: "bandpass", f: 2600, q: 0.9, bus: roll });
      t += 0.065 - p * 0.03;
    }
    this.tone(65, t0, seconds, { gain: 0.35, attack: seconds * 0.9, bus: roll });
    return () => roll.gain.setTargetAtTime(0, c.currentTime, 0.02);
  }

  /** Party-popper "pop" followed by a little shower of twinkles (the confetti). */
  confettiPop() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    this.hiss(t, 0.09, { gain: 0.22, type: "bandpass", f: 1400, q: 1.1 });
    this.tone(160, t, 0.14, { gain: 0.25, glideTo: 70 });
    const pent = [84, 86, 88, 91, 93, 96, 98];
    for (let k = 0; k < 12; k++)
      this.tone(freq(pent[Math.floor(Math.random() * pent.length)]), t + 0.08 + k * 0.07 + Math.random() * 0.03, 0.35, {
        type: "triangle",
        gain: 0.035,
      });
  }

  private chirp(t: number, gain = 0.1) {
    this.tone(2300, t, 0.09, { gain, glideTo: 3600 });
    this.tone(3400, t + 0.1, 0.07, { gain: gain * 0.8, glideTo: 2600 });
  }

  fanfare() {
    if (!this.ready) return;
    const t = this.ctx!.currentTime + 0.05;
    [72, 76, 79].forEach((n, k) => this.brass(n, t + k * 0.12, 0.22));
    for (const n of [72, 76, 79, 84]) this.brass(n, t + 0.36, 1.4);
  }

  private brass(n: number, t: number, dur: number) {
    for (const det of [-6, 6]) {
      const f = freq(n) * 2 ** (det / 1200);
      this.tone(f, t, dur, { type: "sawtooth", gain: 0.06, attack: 0.03, filter: 2600 });
    }
  }

  tick() {
    if (!this.ready) return;
    this.tone(1400 + Math.random() * 400, this.ctx!.currentTime, 0.04, { type: "square", gain: 0.03 });
  }

  // Formant-filtered sawtooth gliding in pitch: a cartoon pig squeal.
  private squeal(t: number, from: number, to: number, dur: number) {
    const c = this.ctx!;
    const o = c.createOscillator();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    const bp = c.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = 1300;
    bp.Q.value = 2;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(bp).connect(g).connect(this.sfxBus!);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  play(fx: Sfx) {
    if (!this.ready) return;
    const t = this.ctx!.currentTime;
    switch (fx) {
      case "whoosh":
        return this.hiss(t, 0.45, { gain: 0.25, type: "bandpass", f: 300, sweepTo: 3500, q: 1.2 });
      case "boing":
        return this.tone(140, t, 0.55, { type: "triangle", gain: 0.35, glideTo: 620 });
      case "rise":
        return this.tone(180, t, 1.2, { type: "sawtooth", gain: 0.08, glideTo: 900, filter: 1800, attack: 0.2 });
      case "slow":
        return this.tone(320, t, 2.4, { type: "triangle", gain: 0.2, glideTo: 110, attack: 0.1 });
      case "choir":
        for (const n of [60, 64, 67, 72])
          for (const f of [800, 1150]) {
            const c = this.ctx!;
            const o = c.createOscillator();
            o.type = "sawtooth";
            o.frequency.value = freq(n);
            const bp = c.createBiquadFilter();
            bp.type = "bandpass";
            bp.frequency.value = f;
            bp.Q.value = 6;
            const g = c.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(0.09, t + 0.6);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 2.6);
            o.connect(bp).connect(g).connect(this.sfxBus!);
            o.start(t);
            o.stop(t + 2.7);
          }
        return;
      case "chime":
        for (const [n, d] of [
          [88, 0],
          [95, 0.15],
        ] as const)
          for (const h of [1, 2.76, 5.4]) this.tone(freq(n) * h, t + d, 1.6 / h, { gain: 0.08 / h });
        return;
      case "sparkle":
        for (let k = 0; k < 7; k++) this.tone(freq(84 + Math.floor(Math.random() * 14)), t + k * 0.09, 0.5, { gain: 0.06 });
        return;
      case "glitch":
        for (let k = 0; k < 9; k++)
          this.tone(200 + Math.random() * 1600, t + k * 0.06, 0.05, { type: "square", gain: 0.05 });
        return;
      case "pluck":
        // Quick guitar strum: Karplus-Strong style decaying notes.
        [40, 45, 50, 55, 59, 64].forEach((n, k) =>
          this.tone(freq(n), t + k * 0.035, 1.8, { type: "sawtooth", gain: 0.07, filter: 1800 }),
        );
        return;
      case "trombone":
        [55, 54, 53].forEach((n, k) => this.tone(freq(n), t + k * 0.45, 0.42, { type: "sawtooth", gain: 0.12, filter: 900, attack: 0.05 }));
        return this.tone(freq(52), t + 1.35, 1.3, { type: "sawtooth", gain: 0.12, filter: 700, attack: 0.05, glideTo: freq(50) });
      case "chick":
        // "piu piu" in time with the chick hopping (see .fx-chick)
        for (const d of [0.95, 1.25, 1.9, 2.2]) this.chirp(t + d, 0.11);
        return;
      case "ironpig": {
        // Metal clang when the word lands…
        const ct = t + 0.5;
        for (const [h, g] of [
          [1, 0.12],
          [2.76, 0.08],
          [5.4, 0.05],
          [8.93, 0.03],
        ])
          this.tone(330 * h, ct, 1.6 / Math.sqrt(h), { gain: g, type: "triangle" });
        this.hiss(ct, 0.15, { gain: 0.25, f: 3000 });
        // …then a blocky-game pig squeals and goes "poof".
        const pt = t + 2.0;
        if (this.playFile("porco", pt)) return;
        for (const [d, from, to, dur] of [
          [0, 520, 820, 0.16],
          [0.2, 560, 860, 0.16],
          [0.45, 760, 260, 0.55],
        ])
          this.squeal(pt + d, from, to, dur);
        this.hiss(pt + 1.0, 0.35, { gain: 0.12, type: "lowpass", f: 900 });
        return;
      }
      case "forest":
        // footsteps while the explorer walks through the word, leaves rustling, birds taking off
        for (let k = 0; k < 11; k++) this.hiss(t + 0.7 + k * 0.33, 0.07, { gain: 0.12, type: "lowpass", f: 500 });
        for (const d of [1.0, 1.6, 2.3, 3.0, 3.6]) this.hiss(t + d, 0.28, { gain: 0.09, type: "bandpass", f: 3200, q: 0.6 });
        for (const d of [1.1, 1.35, 2.0, 2.25]) this.chirp(t + d, 0.07);
        return;
      case "sneak":
        // cartoon tiptoe: soft alternating plucks, one per step of the word (.fx-sneak)
        for (let k = 0; k < 12; k++) this.tone(freq(k % 2 ? 47 : 52), t + k * 0.225, 0.12, { type: "triangle", gain: 0.16 });
        return this.tone(freq(59), t + 3.4, 0.18, { type: "triangle", gain: 0.14, glideTo: freq(55) });
      case "npc":
        // one dialogue blip per typed character (Npc balloon types from 0.8s, 45ms per char)
        for (let k = 0; k < 34; k++) this.tone(k % 3 ? 620 : 700, t + 0.3 + k * 0.045, 0.03, { type: "square", gain: 0.04 });
        return;
      case "spray":
        this.hiss(t + 0.45, 0.25, { gain: 0.1, f: 4500 });
        this.hiss(t + 0.8, 0.35, { gain: 0.1, f: 4500 });
        for (let k = 0; k < 7; k++) this.tone(freq(88 + ((k * 5) % 12)), t + 1.2 + k * 0.1, 0.5, { gain: 0.05 });
        return;
      case "clicks":
        for (let k = 0; k < 6; k++) this.tone(900 + k * 120, t + k * 0.12, 0.05, { type: "square", gain: 0.06 });
        return this.tone(300, t + 0.8, 0.15, { type: "square", gain: 0.12, glideTo: 150 });
    }
  }
}

export const sound = new SoundEngine();
