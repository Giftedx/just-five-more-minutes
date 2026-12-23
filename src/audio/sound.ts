/**
 * Everything you can hear, made on the spot. The bedroom is one bus and
 * Mudwick is another: sit back and Mudwick is a small tinny box across the
 * desk; lean in and it is the whole world, with your mother in the walls.
 */
import { hummed, rests, STEP_SECONDS, STEPS, TUNE, VERSE } from './tune';

type Bus = 'room' | 'pc';
interface Tone { type?: OscillatorType; at?: number; dur?: number; gain?: number; to?: number; attack?: number; bus?: Bus; pan?: number }
interface Hiss { at?: number; dur?: number; gain?: number; freq?: number; q?: number; to?: number; type?: BiquadFilterType; bus?: Bus; pan?: number }

const VOWELS: Readonly<Record<string, readonly [number, number]>> = {
  a: [780, 1300], e: [520, 1900], i: [360, 2300], o: [480, 950], u: [380, 1100], y: [380, 2100],
};

const HUM = 0.06;

/** Ears are not linear and neither are sliders. */
const loudness = (v: number): number => v ** 1.5 * 4.5;

/** Untouched up to three quarters; never quite 1. */
const soften = (v: number): number => (Math.abs(v) < 0.75 ? v : Math.sign(v) * (0.75 + 0.24 * Math.tanh((Math.abs(v) - 0.75) / 0.24)));

export class Sound {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private roomIn!: GainNode;
  private roomFilter!: BiquadFilterNode;
  private pcIn!: GainNode;
  private pcFull!: GainNode;
  private pcTinny!: GainNode;
  private musicGain!: GainNode;
  private voicePan!: StereoPannerNode;
  private voiceFilter!: BiquadFilterNode;
  private noise!: AudioBuffer;
  private volume = 0.6;
  private step = 0;
  private pass = 0;
  private nextStepAt = 0;
  private music = false;
  private hushed = false;
  private lastSyllable = 0;
  private humGain!: GainNode;
  private hummer: { night: number; verses: number; on: boolean; from: number; start: () => void } | null = null;
  private nextTickAt = 0;
  private nextHouseAt = 6;
  private suspended = false;
  /** It has to be raining before anybody has unlocked the sound of it. */
  outside: 'still' | 'rain' | 'wind' = 'still';
  /** Semitones up or down from the one on the box. */
  tuning = 0;
  private readonly wake = (): void => this.unlock();

  constructor() {
    document.addEventListener('pointerdown', this.wake);
    document.addEventListener('keydown', this.wake);
  }

  // ----- plumbing ------------------------------------------------------------

  /** Browsers will not make a sound until somebody has touched something. */
  unlock(): void {
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext();
      } catch {
        return;
      }
      this.wire(this.ctx);
    }
    if (this.ctx.state === 'suspended' && !this.suspended) void this.ctx.resume();
  }

  private wire(ctx: AudioContext): void {
    const gain = (v: number): GainNode => new GainNode(ctx, { gain: v });
    this.master = gain(loudness(this.volume));
    const limit = new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 5, attack: 0.004, release: 0.18 });
    // And whatever still gets past that is leaned on, not cut off. With the volume all the way up, Mum gets past that.
    const lean = new WaveShaperNode(ctx, { curve: Float32Array.from({ length: 1025 }, (_, i) => soften(i / 256 - 2)) });
    this.master.connect(limit).connect(gain(0.5)).connect(lean).connect(ctx.destination);

    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    // A small carpeted room.
    const impulse = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 0.32), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = impulse.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3.2;
    }
    const reverb = new ConvolverNode(ctx, { buffer: impulse });
    this.roomIn = gain(1);
    this.roomFilter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 16000, Q: 0.4 });
    this.roomIn.connect(this.roomFilter).connect(this.master);
    this.roomFilter.connect(reverb).connect(gain(0.2)).connect(this.master);

    this.voiceFilter = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 9000 });
    this.voicePan = new StereoPannerNode(ctx, { pan: 0 });
    this.voiceFilter.connect(this.voicePan).connect(this.roomIn);

    this.pcIn = gain(1);
    this.pcFull = gain(0);
    this.pcTinny = gain(0.5);
    const lo = new BiquadFilterNode(ctx, { type: 'highpass', frequency: 520 });
    const hi = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 3300 });
    this.pcIn.connect(this.pcFull).connect(this.master);
    this.pcIn.connect(lo).connect(hi).connect(this.pcTinny).connect(this.roomIn);
    this.musicGain = gain(0);
    this.musicGain.connect(this.pcIn);
    this.humGain = gain(1);
    this.humGain.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 640, Q: 0.8 })).connect(new StereoPannerNode(ctx, { pan: -0.3 })).connect(this.roomIn);

    // One beige tower, humming to itself.
    const fan = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true });
    fan.connect(new BiquadFilterNode(ctx, { type: 'bandpass', frequency: 210, Q: 0.7 })).connect(gain(0.014)).connect(this.roomIn);
    fan.start();
    const hum = new OscillatorNode(ctx, { frequency: 100, type: 'triangle' });
    hum.connect(gain(0.003)).connect(this.roomIn);
    hum.start();
    // And the evening, being outside.
    const air = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true, playbackRate: 0.5 });
    air.connect(new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 420 })).connect(gain(0.008)).connect(this.roomIn);
    air.start();
    if (this.outside === 'still') return;
    const window = new StereoPannerNode(ctx, { pan: 0.55 });
    window.connect(this.roomIn);
    const noise = (rate: number, type: BiquadFilterType, frequency: number, Q: number, level: number): [BiquadFilterNode, GainNode] => {
      const src = new AudioBufferSourceNode(ctx, { buffer: this.noise, loop: true, playbackRate: rate });
      const filter = new BiquadFilterNode(ctx, { type, frequency, Q });
      const g = gain(level);
      src.connect(filter).connect(g).connect(window);
      src.start();
      return [filter, g];
    };
    const sway = (hz: number, depth: number, to: AudioParam): void => {
      const lfo = new OscillatorNode(ctx, { frequency: hz });
      lfo.connect(gain(depth)).connect(to);
      lfo.start();
    };
    if (this.outside === 'rain') {
      const [, patter] = noise(1, 'bandpass', 3400, 0.5, 0.016);
      noise(0.7, 'lowpass', 700, 0.4, 0.014);
      sway(0.11, 0.004, patter.gain);
    } else {
      const [howl, g] = noise(0.8, 'bandpass', 360, 2.2, 0.03);
      sway(0.09, 0.02, g.gain);
      sway(0.053, 150, howl.frequency);
    }
  }

  /** For anybody who would rather read it. */
  heard: ((what: string) => void) | null = null;

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.ctx) this.master.gain.setTargetAtTime(loudness(this.volume), this.ctx.currentTime, 0.02);
  }

  getVolume(): number {
    return this.volume;
  }

  pause(on: boolean): void {
    this.suspended = on;
    if (on) void this.ctx?.suspend();
    else void this.ctx?.resume();
  }

  private get now(): number | null {
    // A breath ahead: anything scheduled for this exact instant has already missed it.
    return this.ctx && this.ctx.state === 'running' ? this.ctx.currentTime + 0.012 : null;
  }

  private out(bus: Bus, pan: number): AudioNode {
    const to = bus === 'pc' ? this.pcIn : this.roomIn;
    if (!pan) return to;
    const p = new StereoPannerNode(this.ctx!, { pan: Math.max(-1, Math.min(1, pan)) });
    p.connect(to);
    return p;
  }

  private tone(freq: number, o: Tone = {}): void {
    const now = this.now;
    if (now === null) return;
    const t = now + (o.at ?? 0);
    const dur = o.dur ?? 0.1;
    const osc = new OscillatorNode(this.ctx!, { type: o.type ?? 'sine', frequency: freq });
    if (o.to) {
      osc.frequency.setValueAtTime(freq, t);
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.to), t + dur);
    }
    const g = new GainNode(this.ctx!, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain ?? 0.15, t + (o.attack ?? 0.004));
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    osc.connect(g).connect(this.out(o.bus ?? 'room', o.pan ?? 0));
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  private hiss(o: Hiss = {}): void {
    const now = this.now;
    if (now === null) return;
    const t = now + (o.at ?? 0);
    const dur = o.dur ?? 0.1;
    const src = new AudioBufferSourceNode(this.ctx!, { buffer: this.noise, loop: true });
    const f = new BiquadFilterNode(this.ctx!, { type: o.type ?? 'bandpass', frequency: o.freq ?? 1000, Q: o.q ?? 1 });
    if (o.to) {
      f.frequency.setValueAtTime(o.freq ?? 1000, t);
      f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
    }
    const g = new GainNode(this.ctx!, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(o.gain ?? 0.15, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0006, t + dur);
    src.connect(f).connect(g).connect(this.out(o.bus ?? 'room', o.pan ?? 0));
    src.start(t, Math.random());
    src.stop(t + dur + 0.03);
  }

  // ----- the continuous mix -----------------------------------------------------

  /**
   * `lean` 0..1 is how close his nose is to the glass; `immersion` how much of
   * the house he has stopped hearing; `mumPan` where she is, -1..1. While
   * anybody is `talking`, the flute has the manners to step back a bit.
   */
  mix(lean: number, immersion: number, mumPan: number, playing: boolean, talking = false): void {
    const now = this.now;
    if (now === null) return;
    const deaf = immersion * lean;
    this.roomFilter.frequency.setTargetAtTime(16000 * 0.045 ** deaf, now, 0.12);
    this.roomIn.gain.setTargetAtTime(1 - deaf * 0.45, now, 0.12);
    this.pcFull.gain.setTargetAtTime(lean * lean * 1.3, now, 0.08);
    this.pcTinny.gain.setTargetAtTime(0.62 * (1 - lean) + 0.12, now, 0.08);
    this.voicePan.pan.setTargetAtTime(mumPan * 0.75, now, 0.06);
    this.musicGain.gain.setTargetAtTime(playing ? (talking ? 0.12 : 0.21) : 0, now, playing && !talking ? 0.8 : 0.15);
    this.humGain.gain.setTargetAtTime(talking || !playing ? 0 : 1, now, 0.12);
    this.hushed = talking;
    if (playing !== this.music) {
      this.music = playing;
      this.nextStepAt = now + 0.1;
    }
    if (this.music) this.playAhead(now);
    if (now > this.nextTickAt) {
      this.nextTickAt = Math.max(this.nextTickAt + 1, now + 0.2);
      this.hiss({ freq: 3900, q: 9, dur: 0.02, gain: 0.018, pan: -0.5 });
    }
    if (now > this.nextHouseAt) {
      this.nextHouseAt = now + 9 + Math.random() * 16;
      this.house();
    }
  }

  private playAhead(now: number): void {
    if (this.nextStepAt < now - 0.5) this.nextStepAt = now;
    while (this.nextStepAt < now + 0.25) {
      const at = this.nextStepAt - now;
      if (this.step % VERSE === 0) this.verse();
      for (const n of TUNE) {
        if (n.step !== this.step) continue;
        if (!rests(n, this.pass)) this.note(n.voice, n.midi, at, n.length * STEP_SECONDS);
        if (n.voice === 'flute' && this.hummer?.on) this.mmm(hummed(n, this.hummer.night), at, n.length * STEP_SECONDS);
      }
      this.step = (this.step + 1) % STEPS;
      if (this.step === 0) this.pass++;
      this.nextStepAt += STEP_SECONDS;
    }
  }

  private pitch(midi: number): number {
    return 440 * 2 ** ((midi + this.tuning - 69) / 12);
  }

  private note(voice: string, midi: number, at: number, length: number): void {
    const f = this.pitch(midi);
    const now = this.now! + at;
    const play = (type: OscillatorType, freq: number, peak: number, attack: number, dur: number, vibrato = 0): void => {
      const osc = new OscillatorNode(this.ctx!, { type, frequency: freq });
      if (vibrato) {
        const lfo = new OscillatorNode(this.ctx!, { frequency: 5.2 });
        const depth = new GainNode(this.ctx!, { gain: 0 });
        depth.gain.setValueAtTime(0, now + 0.18);
        depth.gain.linearRampToValueAtTime(vibrato, now + 0.5);
        lfo.connect(depth).connect(osc.detune);
        lfo.start(now);
        lfo.stop(now + dur + 0.1);
      }
      const g = new GainNode(this.ctx!, { gain: 0 });
      g.gain.setValueAtTime(0, now);
      g.gain.linearRampToValueAtTime(peak, now + attack);
      if (vibrato) g.gain.setValueAtTime(peak * 0.8, now + Math.max(attack, dur - 0.07));
      g.gain.exponentialRampToValueAtTime(0.0005, now + dur);
      osc.connect(g).connect(this.musicGain);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    };
    if (voice === 'flute') {
      play('triangle', f, 0.13, 0.03, length * 0.96, 14);
      play('sine', f * 2, 0.02, 0.05, length * 0.9, 14);
    } else if (voice === 'harp') {
      play('triangle', f, 0.055, 0.004, 0.62);
      play('sine', f * 3, 0.012, 0.002, 0.18);
    } else if (voice === 'bass') play('triangle', f, 0.11, 0.012, length * 0.95);
    else if (midi < 45) this.tone(96, { at, to: 50, dur: 0.14, gain: 0.09, bus: 'pc' });
    else this.hiss({ at, freq: 5200, dur: 0.05, gain: 0.018, bus: 'pc', type: 'highpass' });
  }

  /**
   * She can hear it through the ceiling every night of the week. At the next
   * verse she joins in, and `start` is told. Not over anybody talking.
   */
  hum(night: number, verses: number, start: () => void): void {
    this.hummer = { night, verses, on: false, from: 0, start };
    // If it is not playing yet, it will be starting from the top. So will she.
    if (!this.music) this.step = this.pass = 0;
  }

  private verse(): void {
    const h = this.hummer;
    if (!h) return;
    if (h.on) {
      if (--h.verses <= 0) this.hummer = null;
    } else if (!this.hushed) {
      h.on = true;
      h.start();
    }
  }

  private mmm(midi: number, at: number, length: number): void {
    const h = this.hummer!;
    const f = this.pitch(midi);
    const t = this.now! + at + 0.03;
    const osc = new OscillatorNode(this.ctx!, { type: 'sawtooth', frequency: f });
    // Nobody hums in steps. She slides there from wherever she was.
    osc.frequency.setValueAtTime(h.from || f * 0.94, t);
    osc.frequency.exponentialRampToValueAtTime(f, t + 0.09);
    h.from = f;
    const g = new GainNode(this.ctx!, { gain: 0 });
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(HUM, t + 0.07);
    g.gain.setValueAtTime(HUM, t + Math.max(0.08, length - 0.06));
    g.gain.linearRampToValueAtTime(0, t + length + 0.02);
    osc.connect(g).connect(this.humGain);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  /** A house with a mother in it is never actually silent. */
  private house(): void {
    const pick = Math.floor(Math.random() * 4);
    const pan = -0.35;
    if (pick === 0) for (let i = 0; i < 3; i++) this.tone(1500 + Math.random() * 900, { at: i * 0.11 + Math.random() * 0.04, dur: 0.12, gain: 0.012, type: 'triangle', pan });
    else if (pick === 1) {
      // Gary, the radiator.
      this.tone(310, { dur: 0.16, gain: 0.03, type: 'triangle', pan: 0.6 });
      this.tone(268, { at: 0.42, dur: 0.2, gain: 0.02, type: 'triangle', pan: 0.6 });
    } else if (pick === 2) this.hiss({ freq: 220, to: 420, dur: 3.2, gain: 0.03, q: 0.6, pan: 0.7 });
    else for (let i = 0; i < 4; i++) this.tone(2900 + (i % 2) * 500, { at: 0.13 * i, dur: 0.07, gain: 0.006, to: 3600, pan: 0.8 });
  }

  // ----- voices -------------------------------------------------------------------

  /** One letter of somebody talking. Vowels sing; the rest is consonants. */
  letter(who: 'mum' | 'mike', letter: string, muffled: boolean, offstage: boolean): void {
    const now = this.now;
    if (now === null || now - this.lastSyllable < 0.062) return;
    const l = letter.toLowerCase();
    const vowel = VOWELS[l];
    if (!vowel) {
      if ('sftchkpx'.includes(l)) this.hiss({ freq: 'sx'.includes(l) ? 5200 : 2600, dur: 0.03, gain: offstage || muffled ? 0.006 : 0.016 });
      return;
    }
    this.lastSyllable = now;
    const ctx = this.ctx!;
    const mum = who === 'mum';
    const wander = Math.sin(now * 2.7) * 0.09 + (Math.random() - 0.5) * 0.12;
    // He is thirteen. Every so often the voice goes looking for a different key.
    const crack = !mum && Math.random() < 0.08 ? 1.55 : 1;
    const pitch = (mum ? 232 : 176) * (1 + wander) * crack * (letter !== l ? 1.22 : 1);
    const dur = 0.105;
    const osc = new OscillatorNode(ctx, { type: 'sawtooth', frequency: pitch });
    osc.frequency.exponentialRampToValueAtTime(pitch * (0.9 + Math.random() * 0.16), now + dur);
    const env = new GainNode(ctx, { gain: 0 });
    env.gain.setValueAtTime(0, now);
    env.gain.linearRampToValueAtTime(offstage ? 1 : 1.3, now + 0.014);
    env.gain.exponentialRampToValueAtTime(0.001, now + dur);
    const shift = mum ? 1.08 : 1;
    vowel.forEach((f, i) => {
      const band = new BiquadFilterNode(ctx, { type: 'bandpass', frequency: f * shift, Q: i ? 9 : 6 });
      const g = new GainNode(ctx, { gain: i ? 0.42 : 0.8 });
      osc.connect(band).connect(g).connect(env);
    });
    this.voiceFilter.frequency.setTargetAtTime(muffled ? 380 : offstage ? 1500 : 9000, now, 0.01);
    env.connect(this.voiceFilter);
    osc.start(now);
    osc.stop(now + dur + 0.03);
  }

  // ----- the bedroom -----------------------------------------------------------------

  stair(i = 0): void {
    this.tone(88 + (i % 2) * 9, { dur: 0.13, to: 46, gain: 0.2, type: 'triangle', pan: -0.3 });
    this.hiss({ freq: 240, dur: 0.09, gain: 0.07, pan: -0.3 });
    if (i === 3) this.tone(420, { at: 0.05, dur: 0.22, to: 560, gain: 0.012, type: 'sawtooth', pan: -0.3 });
  }

  /** Mum, on her way up. The fourth stair creaks. She has never fixed it. She has never needed to. */
  footsteps(): void {
    this.heard?.('Footsteps on the stairs');
    for (let i = 0; i < 4; i++) window.setTimeout(() => this.stair(i), i * 330);
  }

  step1(mine: boolean, pan = 0): void {
    this.hiss({ freq: mine ? 330 : 420, dur: 0.08, gain: mine ? 0.035 : 0.05, pan });
    this.tone(mine ? 74 : 96, { dur: 0.07, to: 50, gain: mine ? 0.04 : 0.07, pan });
  }

  door(opening: boolean): void {
    this.heard?.(opening ? 'The door opens' : 'The door closes');
    this.hiss({ freq: 900, dur: 0.05, gain: 0.07, pan: -0.4 });
    for (let i = 0; i < 5; i++) this.tone(340 + i * 34 + Math.random() * 30, { at: 0.05 + i * 0.07, dur: 0.09, to: 400 + i * 40, gain: opening ? 0.008 : 0.005, type: 'sawtooth', pan: -0.4 });
    if (!opening) this.tone(130, { at: 0.75, dur: 0.12, to: 70, gain: 0.12, type: 'triangle', pan: -0.4 });
  }

  knock(): void {
    this.heard?.('You knock');
    for (const at of [0, 0.17, 0.42]) {
      this.tone(185, { at, dur: 0.09, to: 120, gain: 0.2, type: 'triangle' });
      this.hiss({ at, freq: 950, dur: 0.03, gain: 0.09 });
    }
  }

  chair(down: boolean): void {
    this.tone(down ? 260 : 190, { dur: 0.3, to: down ? 170 : 290, gain: 0.018, type: 'sawtooth' });
    this.hiss({ freq: 500, dur: 0.28, gain: 0.07, at: down ? 0.35 : 0.02 });
  }

  pickUp(kind: string): void {
    if (kind === 'mugs') this.tone(1250, { dur: 0.13, gain: 0.05, type: 'triangle' });
    else if (kind === 'wrappers') for (let i = 0; i < 4; i++) this.hiss({ at: i * 0.035, freq: 3800 + Math.random() * 2500, dur: 0.05, gain: 0.05, q: 2 });
    else this.hiss({ freq: 700, dur: 0.16, gain: 0.06, q: 0.6 });
  }

  putDown(kind: string): void {
    if (kind === 'mugs') {
      this.tone(940, { dur: 0.16, gain: 0.08, type: 'triangle' });
      this.tone(1410, { at: 0.012, dur: 0.1, gain: 0.04, type: 'triangle' });
    } else if (kind === 'wrappers') this.hiss({ freq: 2600, to: 1200, dur: 0.16, gain: 0.07, q: 1.5 });
    else this.hiss({ freq: 420, dur: 0.2, gain: 0.09, q: 0.5 });
  }

  throwIt(): void {
    this.hiss({ freq: 500, to: 1500, dur: 0.17, gain: 0.05, q: 1.6 });
  }

  /** Nothing but bin. */
  swish(): void {
    this.hiss({ freq: 1900, to: 700, dur: 0.2, gain: 0.08, q: 1.2 });
    this.tone(523, { at: 0.08, dur: 0.1, gain: 0.05, type: 'triangle' });
    this.tone(784, { at: 0.16, dur: 0.2, gain: 0.05, type: 'triangle' });
  }

  miss(): void {
    this.hiss({ freq: 900, dur: 0.07, gain: 0.05 });
  }

  tug(kind: string): void {
    if (kind === 'curtains') for (let i = 0; i < 7; i++) this.hiss({ at: i * 0.045, freq: 3000 + i * 160, dur: 0.05, gain: 0.05, q: 5, pan: 0.6 });
    else this.hiss({ freq: 300, to: 900, dur: 0.32, gain: 0.12, q: 0.6, pan: -0.4 });
  }

  /** "+12 Domestics." */
  domestics(): void {
    this.tone(880, { dur: 0.08, gain: 0.05, type: 'triangle' });
  }

  choreDone(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, { at: i * 0.09, dur: i === 3 ? 0.5 : 0.14, gain: 0.08, type: 'triangle' }));
  }

  phone(): void {
    this.heard?.('The phone rings on the landing');
    for (const at of [0, 0.62, 2, 2.62]) for (let i = 0; i < 9; i++) this.tone(i % 2 ? 1310 : 1090, { at: at + i * 0.045, dur: 0.07, gain: 0.05, type: 'triangle', pan: -0.5 });
  }

  /** Three gardens away, and half a second late. */
  bang(pan: number): void {
    this.heard?.('Fireworks, somewhere');
    this.tone(74, { at: 0.5, dur: 0.5, to: 38, gain: 0.13, type: 'triangle', pan });
    this.hiss({ at: 0.5, freq: 420, to: 160, dur: 0.6, gain: 0.07, q: 0.6, pan });
    for (let i = 0; i < 9; i++) this.hiss({ at: 0.75 + i * 0.06 + Math.random() * 0.05, freq: 2600 + Math.random() * 1600, dur: 0.025, gain: 0.012, q: 2, pan });
  }

  crtOff(): void {
    this.tone(1800, { dur: 0.5, to: 60, gain: 0.05 });
    this.hiss({ freq: 5200, to: 300, dur: 0.35, gain: 0.05 });
    this.tone(70, { dur: 0.09, gain: 0.2, type: 'triangle' });
  }

  lamp(): void {
    this.hiss({ freq: 2600, dur: 0.016, gain: 0.12, q: 3 });
    this.hiss({ at: 0.05, freq: 1700, dur: 0.016, gain: 0.09, q: 3 });
  }

  paper(): void {
    this.hiss({ freq: 2400, to: 4200, dur: 0.24, gain: 0.07, q: 0.8 });
  }

  /** Click, the whine of it charging up again, and a thumb winding it on. */
  camera(pan = 0): void {
    this.heard?.('Click. Something winding on');
    this.hiss({ freq: 3600, dur: 0.02, gain: 0.2, q: 2, pan });
    this.tone(1900, { at: 0.01, dur: 0.05, to: 700, gain: 0.05, type: 'square', pan });
    this.tone(2600, { at: 0.15, dur: 1.5, to: 7200, gain: 0.006, attack: 0.3, pan });
    for (let i = 0; i < 11; i++) this.hiss({ at: 0.75 + i * 0.062 + (i > 5 ? 0.16 : 0), freq: 2100 + (i % 3) * 260, dur: 0.018, gain: 0.07, q: 4, pan });
  }

  /** One Post-it, applied to a monitor with conviction. */
  stick(): void {
    this.hiss({ freq: 3200, dur: 0.05, gain: 0.09, q: 1.4 });
    this.hiss({ at: 0.09, freq: 1100, to: 2300, dur: 0.14, gain: 0.06, q: 1.2 });
    this.tone(150, { at: 0.02, dur: 0.07, to: 90, gain: 0.1, type: 'triangle' });
  }

  /** Audible from the kitchen, apparently. */
  peel(): void {
    this.hiss({ freq: 1500, to: 5200, dur: 0.2, gain: 0.1, q: 1.8 });
    this.hiss({ at: 0.2, freq: 2600, dur: 0.03, gain: 0.07, q: 2 });
  }

  stamp(): void {
    this.tone(120, { dur: 0.14, to: 50, gain: 0.34, type: 'triangle' });
    this.hiss({ freq: 800, dur: 0.07, gain: 0.16 });
  }

  // ----- the machine ------------------------------------------------------------------

  key(): void {
    this.hiss({ freq: 2300 + Math.random() * 900, dur: 0.022, gain: 0.05, q: 2 });
    this.tone(150, { dur: 0.03, gain: 0.04, type: 'square' });
  }

  mouse(): void {
    this.hiss({ freq: 3400, dur: 0.012, gain: 0.05, q: 4 });
  }

  /** 56k, abridged. It takes as long as the login screen does. */
  modem(seconds: number): void {
    const s = seconds / 3.4;
    for (let i = 0; i < 8; i++) {
      this.tone([697, 770, 852, 941][(i * 3) % 4]!, { at: i * 0.075 * s, dur: 0.055 * s, gain: 0.035 });
      this.tone([1209, 1336, 1477][(i * 5) % 3]!, { at: i * 0.075 * s, dur: 0.055 * s, gain: 0.035 });
    }
    this.tone(2100, { at: 0.8 * s, dur: 0.5 * s, gain: 0.03 });
    this.tone(1300, { at: 1.35 * s, dur: 0.22 * s, gain: 0.03, type: 'square', to: 1400 });
    this.hiss({ at: 1.6 * s, freq: 1700, dur: 0.75 * s, gain: 0.09, q: 1.2 });
    this.tone(1200, { at: 1.65 * s, dur: 0.6 * s, gain: 0.02, type: 'sawtooth', to: 2400 });
    this.hiss({ at: 2.35 * s, freq: 2600, to: 1100, dur: 0.9 * s, gain: 0.07, q: 0.6 });
  }

  modemDown(): void {
    this.heard?.('The modem gives up');
    this.tone(1400, { dur: 0.5, to: 90, gain: 0.07, type: 'square' });
    this.hiss({ freq: 1500, dur: 0.18, gain: 0.08 });
  }

  // ----- Mudwick ------------------------------------------------------------------------

  mudwick(what: 'click' | 'confirm' | 'deny' | 'open' | 'coin' | 'hit' | 'miss' | 'chop' | 'mine' | 'item' | 'level' | 'death' | 'event' | 'fire' | 'bell' | 'treasure'): void {
    const bus: Bus = 'pc';
    const seq = (notes: readonly number[], gap: number, dur: number, gain = 0.09, type: OscillatorType = 'square'): void =>
      notes.forEach((f, i) => this.tone(f, { at: i * gap, dur: i === notes.length - 1 ? dur * 2.4 : dur, gain, type, bus }));
    switch (what) {
      case 'click': this.hiss({ freq: 2000, dur: 0.02, gain: 0.09, bus }); break;
      case 'confirm': this.tone(620, { dur: 0.04, gain: 0.04, type: 'square', bus }); break;
      case 'deny': seq([180, 150], 0.08, 0.08, 0.06); break;
      case 'open': seq([392, 523], 0.05, 0.07, 0.04); break;
      case 'coin': seq([1318, 1760, 2093], 0.045, 0.07, 0.045); break;
      case 'item': seq([660, 880], 0.05, 0.06, 0.035, 'triangle'); break;
      case 'hit':
        this.hiss({ freq: 900, dur: 0.07, gain: 0.2, bus });
        this.tone(190, { dur: 0.08, to: 90, gain: 0.12, type: 'square', bus });
        break;
      case 'miss': this.hiss({ freq: 1800, to: 700, dur: 0.09, gain: 0.07, bus }); break;
      case 'chop':
        this.tone(230, { dur: 0.06, to: 120, gain: 0.14, type: 'triangle', bus });
        this.hiss({ freq: 1200, dur: 0.05, gain: 0.12, bus });
        break;
      case 'mine':
        this.tone(1480, { dur: 0.13, gain: 0.05, type: 'triangle', bus });
        this.hiss({ freq: 2900, dur: 0.04, gain: 0.1, bus });
        break;
      case 'fire': this.hiss({ freq: 1300, to: 500, dur: 0.4, gain: 0.08, bus }); break;
      case 'level': seq([523, 659, 784, 659, 784, 1047], 0.1, 0.13, 0.07); seq([262, 330, 392, 330, 392, 523], 0.1, 0.13, 0.05, 'triangle'); break;
      case 'treasure': seq([392, 523, 659, 784, 1047, 1319, 1568], 0.085, 0.12, 0.07); seq([196, 262, 330, 392, 523, 523, 784], 0.085, 0.14, 0.06, 'triangle'); break;
      case 'event': seq([587, 587, 880], 0.13, 0.12, 0.07); break;
      case 'bell': seq([784, 1175], 0.12, 0.3, 0.05, 'triangle'); break;
      case 'death': seq([392, 370, 349, 262], 0.2, 0.22, 0.08); break;
    }
  }

  dispose(): void {
    document.removeEventListener('pointerdown', this.wake);
    document.removeEventListener('keydown', this.wake);
    void this.ctx?.close();
    this.ctx = null;
  }
}
