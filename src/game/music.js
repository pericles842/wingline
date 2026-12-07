/**
 * Wingline theme — original procedural battle anthem (experimental).
 *
 * Epic and glorious, not melancholic: D minor at 112 BPM on the classic heroic progression
 * (Dm - Bb - F - C), war drums, driving string ostinato, heroic brass melody and a choir pad.
 * Everything is synthesized live with Web Audio on the game's AudioContext and routed through
 * its master gain, so the M mute key mutes it too.
 *
 * Structure (16 bars, loops):
 *   A  (bars 1-8):  Dm Bb F C  Dm Bb F C   - statement: horns, strings, drums, soft choir
 *   B  (bars 9-16): Bb C Dm Dm  Bb C F A   - climax: brass doubled in octaves, full choir,
 *                                             military snare rolls; A major resolves home
 */

const BPM = 112;
const STEP = 60 / BPM / 4; // one 16th
const BAR = 16;

// [bass root MIDI, chord tones MIDI (mid register)]
const CHORDS = {
  Dm: [38, [62, 65, 69]],
  Bb: [34, [58, 62, 65]],
  F: [41, [60, 65, 69]],
  C: [36, [60, 64, 67]],
  A: [33, [61, 64, 69]]
};
const PROGRESSION = ['Dm', 'Bb', 'F', 'C', 'Dm', 'Bb', 'F', 'C', 'Bb', 'C', 'Dm', 'Dm', 'Bb', 'C', 'F', 'A'];

// Heroic brass melody: per bar [midi | null, length in 16ths] (sums to 16)
const MELODY = [
  // A — statement
  [[62, 8], [69, 4], [74, 4]],
  [[77, 6], [76, 2], [74, 4], [72, 4]],
  [[72, 8], [69, 4], [72, 4]],
  [[76, 12], [79, 4]],
  [[74, 8], [77, 4], [81, 4]],
  [[82, 6], [81, 2], [79, 4], [77, 4]],
  [[81, 8], [79, 4], [77, 4]],
  [[76, 12], [null, 4]],
  // B — climax
  [[77, 4], [82, 4], [86, 8]],
  [[84, 6], [86, 2], [88, 8]],
  [[86, 12], [81, 4]],
  [[86, 8], [84, 4], [81, 4]],
  [[82, 8], [81, 4], [82, 4]],
  [[84, 8], [79, 4], [84, 4]],
  [[81, 8], [84, 8]],
  [[76, 4], [81, 4], [85, 8]]
];

// War drum pattern (16ths): big hits + lighter ghost hits
const TAIKO_BIG = new Set([0, 6, 8, 11, 14]);
const TAIKO_SOFT = new Set([3, 10]);

const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class MusicPlayer {
  constructor(sound) {
    this.sound = sound;
    this.started = false;
    this.ctx = null;
    this.out = null;
    this.step = 0;
    this.nextTime = 0;
    this.timer = null;
    this.level = 0.5;
  }

  start() {
    if (this.started || !this.sound.initialized || !this.sound.ctx) return;
    const ctx = (this.ctx = this.sound.ctx);
    this.started = true;

    // Bus: gentle glue compression so drums + brass feel big without clipping
    this.comp = ctx.createDynamicsCompressor();
    this.comp.threshold.value = -18;
    this.comp.ratio.value = 3;
    this.comp.attack.value = 0.01;
    this.comp.release.value = 0.25;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    this.out.gain.setTargetAtTime(0.5 * this.level, ctx.currentTime, 1.5);
    // Roll off the fizzy top end: orchestras live below ~7 kHz
    this.tone = ctx.createBiquadFilter();
    this.tone.type = 'lowpass';
    this.tone.frequency.value = 6800;
    this.tone.Q.value = 0.5;
    this.comp.connect(this.tone);
    this.tone.connect(this.out);
    this.out.connect(this.sound.masterGain);
    this.bus = this.comp;
    this._buildHall(ctx);

    this.nextTime = ctx.currentTime + 0.2;
    this.step = 0;
    this.timer = setInterval(() => this._schedule(), 25);
  }

  // Concert-hall reverb for the music only: ~2.6 s, early reflections + darker decaying tail
  _buildHall(ctx) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 2.6);
    const ir = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        // tail gets darker over time (one-pole lowpass whose cutoff falls)
        const a = 0.55 * Math.exp(-t * 1.6) + 0.04;
        lp += a * (Math.random() * 2 - 1 - lp);
        d[i] = lp * Math.exp(-t * 2.4) * 1.6;
      }
      // a few discrete early reflections
      for (const [ms, g] of [[11, 0.5], [19, 0.38], [29, 0.3], [41, 0.24], [57, 0.18]]) {
        const k = Math.floor((ms + ch * 3) * sr * 0.001);
        if (k < len) d[k] += g * (ch ? -1 : 1);
      }
    }
    this.hallConv = ctx.createConvolver();
    this.hallConv.buffer = ir;
    this.hall = ctx.createGain();
    this.hall.gain.value = 0.5;
    this.hall.connect(this.hallConv);
    this.hallConv.connect(this.tone);
  }

  setMode(mode) {
    this.level = mode === 'combat' ? 0.3 : 0.5;
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(0.5 * this.level, this.ctx.currentTime, 0.8);
  }

  _schedule() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.nextTime < ctx.currentTime - 0.2) this.nextTime = ctx.currentTime + 0.05;
    while (this.nextTime < ctx.currentTime + 0.12) {
      this._playStep(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % (BAR * PROGRESSION.length);
    }
  }

  _playStep(step, t) {
    const bar = Math.floor(step / BAR);
    const s = step % BAR;
    const climax = bar >= 8;
    const [root, triad] = CHORDS[PROGRESSION[bar]];

    // War drums
    if (TAIKO_BIG.has(s)) this._taiko(t, climax ? 0.62 : 0.5);
    if (TAIKO_SOFT.has(s)) this._taiko(t, 0.22);
    if (s === 0) this._subBoom(t);
    // Military snare: backbeat in the climax, rolls into every second bar
    if (climax && (s === 4 || s === 12)) this._snare(t, 0.16);
    if (bar % 2 === 1 && s >= 12) this._snare(t, 0.05 + (s - 12) * 0.03);
    // Cymbal swells into each section, crash on arrival
    if ((bar === 7 || bar === 15) && s === 0) this._swell(t, STEP * 16);
    if (s === 0 && (bar === 0 || bar === 8)) this._crash(t);

    // Chord change: timpani on the root, low brass, choir and a sustained string section
    if (s === 0) {
      this._timpani(root + 12, t, climax ? 0.5 : 0.38);
      this._brassStab(root + 12, t, climax ? 0.13 : 0.09);
      this._choir(triad, t, STEP * 16, climax ? 0.06 : 0.04);
      this._stringPad(triad, t, STEP * 16, climax ? 0.05 : 0.04);
    }
    if (climax && s === 8) this._timpani(root + 19, t, 0.3);

    // String ostinato (spiccato 16ths: root, octave, fifth, octave)
    const ost = [0, 12, 7, 12];
    this._string(root + 12 + ost[s % 4], t, (climax ? 0.055 : 0.045) * (s % 4 === 0 ? 1.25 : 1));

    // Heroic brass melody (octave-doubled in the climax)
    let pos = 0;
    for (const [note, len] of MELODY[bar]) {
      if (pos === s) {
        if (note !== null) {
          this._horn(note, t, len * STEP, climax ? 0.15 : 0.12);
          if (climax) this._horn(note - 12, t, len * STEP, 0.09);
        }
        break;
      }
      pos += len;
      if (pos > s) break;
    }
  }

  // --------------------------------- voices ---------------------------------

  _env(g, t, peak, attack, dur, release = 0.12) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.setValueAtTime(peak, t + Math.max(attack, dur - release));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + release);
  }

  _send(node, wet) {
    node.connect(this.bus);
    if (wet > 0) {
      const w = this.ctx.createGain();
      w.gain.value = wet;
      node.connect(w);
      w.connect(this.hall);
    }
  }

  // Brass/horn: 4 detuned saws through a darker brass filter that blooms on the attack, a puff of
  // breath noise at the start and vibrato that only comes in on held notes (like a player)
  _horn(note, t, dur, peak) {
    const ctx = this.ctx;
    const f = midiHz(note);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.9;
    lp.frequency.setValueAtTime(380, t);
    lp.frequency.linearRampToValueAtTime(1700 + f * 0.6, t + 0.11);
    lp.frequency.exponentialRampToValueAtTime(1000 + f * 0.4, t + Math.max(0.25, dur));
    const vib = ctx.createOscillator();
    const vibG = ctx.createGain();
    vib.frequency.value = 4.6 + Math.random() * 0.8;
    vibG.gain.setValueAtTime(0, t);
    vibG.gain.setValueAtTime(0, t + Math.min(0.35, dur * 0.5));
    vibG.gain.linearRampToValueAtTime(f * 0.005, t + Math.min(0.9, dur));
    vib.connect(vibG);
    for (const det of [-11, -3, 4, 12]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det + (Math.random() - 0.5) * 4;
      vibG.connect(o.frequency);
      o.connect(lp);
      o.start(t);
      o.stop(t + dur + 0.4);
    }
    vib.start(t);
    vib.stop(t + dur + 0.4);
    const g = ctx.createGain();
    this._env(g, t, peak * 0.8, 0.07, dur, 0.24);
    lp.connect(g);
    this._send(g, 0.7);
    this._noise(t, 'bandpass', 1300, peak * 0.25, 0.09, 1.2, 0.3); // breath
  }

  _brassStab(note, t, peak) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1400, t);
    lp.frequency.exponentialRampToValueAtTime(300, t + 0.6);
    for (const [n, det] of [[note, -6], [note + 7, 5], [note - 12, 0]]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiHz(n);
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.8);
    }
    const g = ctx.createGain();
    this._env(g, t, peak, 0.02, 0.5, 0.25);
    lp.connect(g);
    this._send(g, 0.5);
  }

  // "Aah" choir: several detuned voices with slow, slightly different vibratos, shaped by the
  // three formants of an open "a" vowel
  _choir(triad, t, dur, peak) {
    const ctx = this.ctx;
    const mix = ctx.createGain();
    for (const [fq, q, gain] of [[800, 2.2, 1], [1150, 3, 0.6], [2900, 4, 0.25]]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = fq;
      bp.Q.value = q;
      const bg = ctx.createGain();
      bg.gain.value = gain;
      bp.connect(bg);
      bg.connect(mix);
      this._choirIn = this._choirIn || [];
      this._choirIn.push(bp);
    }
    const inputs = this._choirIn.splice(0);
    for (const n of triad) {
      for (const det of [-14, -4, 6, 15]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiHz(n);
        o.detune.value = det;
        const vib = ctx.createOscillator();
        const vg = ctx.createGain();
        vib.frequency.value = 4 + Math.random() * 1.5;
        vg.gain.value = midiHz(n) * 0.004;
        vib.connect(vg);
        vg.connect(o.frequency);
        for (const inp of inputs) o.connect(inp);
        o.start(t);
        o.stop(t + dur + 0.8);
        vib.start(t);
        vib.stop(t + dur + 0.8);
      }
    }
    const g = ctx.createGain();
    this._env(g, t, peak, 0.55, dur, 0.7);
    mix.connect(g);
    this._send(g, 1.0);
  }

  // Sustained string section under everything (soft bow attack, gentle ensemble detune)
  _stringPad(triad, t, dur, peak) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    lp.Q.value = 0.6;
    for (const n of [triad[0] - 12, ...triad]) {
      for (const det of [-9, 0, 9]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiHz(n);
        o.detune.value = det + (Math.random() - 0.5) * 5;
        o.connect(lp);
        o.start(t);
        o.stop(t + dur + 0.6);
      }
    }
    const g = ctx.createGain();
    this._env(g, t, peak, 0.35, dur, 0.5);
    lp.connect(g);
    this._send(g, 0.8);
  }

  // Tuned timpani: pitched body that settles slightly flat + felt mallet thud
  _timpani(note, t, peak) {
    const ctx = this.ctx;
    const f = midiHz(note - 12);
    for (const [mul, v] of [[1, 1], [1.5, 0.35], [2, 0.2]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(f * mul * 1.02, t);
      o.frequency.exponentialRampToValueAtTime(f * mul, t + 0.25);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak * v, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(g);
      this._send(g, 0.6);
      o.start(t);
      o.stop(t + 1.45);
    }
    this._noise(t, 'lowpass', 500, peak * 0.4, 0.08, 0.7, 0.4);
  }

  _string(note, t, peak) {
    const ctx = this.ctx;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1350;
    lp.Q.value = 0.7;
    for (const det of [-10, -3, 4, 11]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = midiHz(note);
      o.detune.value = det + (Math.random() - 0.5) * 6;
      o.connect(lp);
      o.start(t);
      o.stop(t + STEP * 1.3);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.018); // bow bite, not a click
    g.gain.exponentialRampToValueAtTime(0.0001, t + STEP * 1.15);
    lp.connect(g);
    this._send(g, 0.45);
  }

  // Taiko: deep pitch-dropping body + skin slap
  _taiko(t, peak) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(95, t);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.8);
    o.connect(g);
    this._send(g, 0.55);
    o.start(t);
    o.stop(t + 0.85);
    this._noise(t, 'lowpass', 650, peak * 0.3, 0.12, 0.7, 0.5);
  }

  _subBoom(t) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(58, t);
    o.frequency.exponentialRampToValueAtTime(34, t + 0.8);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.0);
    o.connect(g);
    this._send(g, 0);
    o.start(t);
    o.stop(t + 1.05);
  }

  _noise(t, type, freq, peak, dur, q = 0.8, wet = 0.2) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.sound.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f);
    f.connect(g);
    this._send(g, wet);
    src.start(t, Math.random() * 0.8, dur + 0.05);
  }

  _snare(t, peak) {
    this._noise(t, 'bandpass', 1600, peak * 0.85, 0.14, 0.9, 0.5);
  }

  _crash(t) {
    this._noise(t, 'bandpass', 5200, 0.1, 2.0, 0.4, 0.8);
  }

  // Reverse-cymbal style swell into the next section
  _swell(t, dur) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.sound.noiseBuffer;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 3500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.09, t + dur);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.02);
    src.connect(f);
    f.connect(g);
    this._send(g, 0.4);
    src.start(t);
    src.stop(t + dur + 0.05);
  }
}
