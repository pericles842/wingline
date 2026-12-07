/**
 * Battlefield 1 / V inspired procedural Web Audio engine.
 *
 * Key mix architecture:
 *  - Separate COMBAT bus (compressed: engine, wind, cannons, explosions)
 *    and FEEDBACK bus (uncompressed, clean & forward: hitmarkers, BFV kill chime, base stingers)
 *    so rapid cannon fire NEVER ducks or muddies the kill confirmation sound.
 *  - Short synthetic stereo impulse-response reverb (ConvolverNode) giving
 *    explosions, cannons, and the metallic kill-bell tail physical air and weight.
 *  - Authentic inharmonic bell/brass spectral partials (1 : 1.48 : 2.17 : 2.76)
 *    paired with a tight dry striker clack and low chest punch for the BFV kill sound.
 */
// Per-weapon gun voices (see playShot)
const SHOT_PROFILES = {
  caza: {
    crackHz: 2400, crackVol: 0.13, crackDur: 0.018,
    bodyHz: 1500, bodyVol: 0.26, bodyDur: 0.055,
    punchHz: 150, punchVol: 0.2, punchDur: 0.05,
    clickHz: 3400, clickVol: 0.045, clickDelay: 0.024,
    rev: 0.14
  },
  enjambre: {
    crackHz: 2000, crackVol: 0.13, crackDur: 0.022,
    bodyHz: 1150, bodyVol: 0.29, bodyDur: 0.07,
    punchHz: 125, punchVol: 0.24, punchDur: 0.065,
    clickHz: 3000, clickVol: 0.05, clickDelay: 0.03,
    rev: 0.17
  },
  artillado: {
    crackHz: 1100, crackVol: 0.2, crackDur: 0.04,
    bodyHz: 650, bodyVol: 0.42, bodyDur: 0.2,
    punchHz: 92, punchVol: 0.44, punchDur: 0.18,
    clickHz: 1700, clickVol: 0.08, clickDelay: 0.07,
    rev: 0.32
  },
  aa: {
    crackHz: 1800, crackVol: 0.12, crackDur: 0.025,
    bodyHz: 900, bodyVol: 0.26, bodyDur: 0.09,
    punchHz: 110, punchVol: 0.26, punchDur: 0.08,
    clickHz: 2500, clickVol: 0.05, clickDelay: 0.04,
    rev: 0.22
  }
};

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.masterGain = null;
    this.combatBus = null;
    this.combatDuck = null;
    this.combatCompressor = null;
    this.feedbackBus = null;
    this.reverbNode = null;
    this.reverbSend = null;

    // Engine & airflow
    this.engineOscA = null;
    this.engineOscB = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.windSource = null;
    this.windFilter = null;
    this.windGain = null;

    this.noiseBuffer = null;
    this.pinkNoiseBuffer = null;
    this.explosionBuffers = [];
    this.explosionCursor = 0;
    this.initialized = false;

    this.hitCombo = 0;
    this.lastHitAt = 0;
  }

  unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;

    this.ctx = new AudioCtx();
    const sr = this.ctx.sampleRate;

    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = this.muted ? 0 : 0.52;
    this.masterGain.connect(this.ctx.destination);

    // 1. Combat Bus (compressed + micro-duckable on kill so eliminations punch through clearly)
    this.combatCompressor = this.ctx.createDynamicsCompressor();
    this.combatCompressor.threshold.value = -16;
    this.combatCompressor.knee.value = 16;
    this.combatCompressor.ratio.value = 5;
    this.combatCompressor.attack.value = 0.004;
    this.combatCompressor.release.value = 0.14;

    this.combatDuck = this.ctx.createGain();
    this.combatDuck.gain.value = 1.0;

    this.combatBus = this.ctx.createGain();
    this.combatBus.gain.value = 0.82;
    this.combatBus.connect(this.combatCompressor);
    this.combatCompressor.connect(this.combatDuck);
    this.combatDuck.connect(this.masterGain);

    // 2. Feedback Bus (clean, crisp, never compressed by guns — BFV HDR-style clarity)
    this.feedbackBus = this.ctx.createGain();
    this.feedbackBus.gain.value = 1.05;
    this.feedbackBus.connect(this.masterGain);

    // 3. Short crisp stereo room/sky reverb for metallic bell shimmer & distant cannon tail
    this.reverbNode = this.ctx.createConvolver();
    this.reverbNode.buffer = this._createReverbImpulse(sr, 0.55, 3.2);
    this.reverbSend = this.ctx.createGain();
    this.reverbSend.gain.value = 0.26;
    this.reverbSend.connect(this.reverbNode);
    this.reverbNode.connect(this.masterGain);

    // Reusable white noise buffer (1.4s)
    this.noiseBuffer = this.ctx.createBuffer(1, Math.floor(sr * 1.4), sr);
    const d1 = this.noiseBuffer.getChannelData(0);
    for (let i = 0; i < d1.length; i++) d1[i] = Math.random() * 2 - 1;

    // Reusable smooth pink noise buffer for wind / turbine rush (2.0s)
    this.pinkNoiseBuffer = this.ctx.createBuffer(1, Math.floor(sr * 2.0), sr);
    const d2 = this.pinkNoiseBuffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    for (let i = 0; i < d2.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.032;
      b2 = 0.95 * b2 + white * 0.048;
      d2[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.015) * 2.2));
    }

    this.explosionBuffers = [
      this._bakeExplosionBuffer(sr, 1.45, 11),
      this._bakeExplosionBuffer(sr, 1.55, 29),
      this._bakeExplosionBuffer(sr, 1.38, 47)
    ];

    // Engine hum (warm detuned prop/jet pair)
    this.engineOscA = this.ctx.createOscillator();
    this.engineOscA.type = 'sawtooth';
    this.engineOscA.frequency.value = 58;

    this.engineOscB = this.ctx.createOscillator();
    this.engineOscB.type = 'triangle';
    this.engineOscB.frequency.value = 29.2;

    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.value = 165;
    this.engineFilter.Q.value = 1.4;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOscA.connect(this.engineFilter);
    this.engineOscB.connect(this.engineFilter);
    this.engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.combatBus);
    this.engineOscA.start();
    this.engineOscB.start();

    // Rushing airflow / speed feedback wind
    this.windSource = this.ctx.createBufferSource();
    this.windSource.buffer = this.pinkNoiseBuffer;
    this.windSource.loop = true;

    this.windFilter = this.ctx.createBiquadFilter();
    this.windFilter.type = 'bandpass';
    this.windFilter.frequency.value = 340;
    this.windFilter.Q.value = 0.75;

    this.windGain = this.ctx.createGain();
    this.windGain.gain.value = 0;

    this.windSource.connect(this.windFilter);
    this.windFilter.connect(this.windGain);
    this.windGain.connect(this.combatBus);
    this.windSource.start();

    this.initialized = true;
  }

  /**
   * Generates a natural, organic stereo aerial explosion AudioBuffer sample-by-sample.
   * Zero oscillators, zero periodic LFOs, zero resonant glitches:
   *  - Dry broadband shock-front punch (0-45ms)
   *  - Dual-pole brownian acoustic thunder with aperiodic chaotic turbulence
   *  - Warm fuel-ignition fireball swell (20-650ms)
   *  - Decorrelated stereo channels for real physical width
   */
  _bakeExplosionBuffer(sampleRate, duration, seedOffset) {
    const length = Math.floor(sampleRate * duration);
    const buffer = this.ctx.createBuffer(2, length, sampleRate);

    let seed = (seedOffset * 7919 + 104729) | 0;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) | 0;
      return ((seed >>> 0) / 4294967296) * 2 - 1;
    };

    const twoPi = Math.PI * 2;
    const invSr = 1 / sampleRate;

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);

      // Independent per-channel filter states for natural stereo width
      let shockLp = 0;
      let rumbleLp1 = 0;
      let rumbleLp2 = 0;
      let fireLo = 0;
      let fireHi = 0;
      let turbLp1 = 0;
      let turbLp2 = 0;
      let dcPrev = 0;
      let peak = 0.0001;

      for (let i = 0; i < length; i++) {
        const t = i * invSr;
        const u = t / duration;
        const w = nextRand();

        // Aperiodic organic combustion turbulence (smoothed random, never periodic vibrato!)
        const turbAlpha = twoPi * 15 * invSr;
        turbLp1 += turbAlpha * (nextRand() - turbLp1);
        turbLp2 += turbAlpha * (turbLp1 - turbLp2);
        const turb = 0.78 + Math.max(-0.32, Math.min(0.42, turbLp2 * 3.8));

        // 1. Dry concussive blast front (fast 2ms attack, crisp 35ms punch)
        const shockFc = 2200 * Math.exp(-t * 28) + 220;
        const shockA = Math.min(1, twoPi * shockFc * invSr);
        shockLp += shockA * (w - shockLp);
        const shockAttack = Math.min(1, t / 0.0022);
        const shockEnv = shockAttack * Math.exp(-t / 0.036);
        const shock = shockLp * shockEnv * 2.1;

        // 2. Deep acoustic brownian rumble (pure low-frequency air pressure wave, no synth pitch!)
        const rumbleFc = 210 * Math.exp(-t * 3.6) + 46;
        const rumbleA = Math.min(1, twoPi * rumbleFc * invSr);
        rumbleLp1 += rumbleA * (w - rumbleLp1);
        rumbleLp2 += rumbleA * (rumbleLp1 - rumbleLp2);
        const rumbleAttack = Math.min(1, t / 0.014);
        const rumbleEnv = rumbleAttack * Math.pow(Math.max(0, 1 - u), 2.15) * Math.exp(-t * 1.15);
        const rumble = rumbleLp2 * rumbleEnv * turb * 9.5;

        // 3. Warm mid-body fuel fireball bloom (150Hz - 580Hz band, zero resonant ringing)
        const fHiA = Math.min(1, twoPi * (560 * Math.exp(-t * 2.4) + 140) * invSr);
        const fLoA = Math.min(1, twoPi * 115 * invSr);
        fireHi += fHiA * (w - fireHi);
        fireLo += fLoA * (fireHi - fireLo);
        const fireBand = fireHi - fireLo;
        const fireAttack = Math.min(1, Math.max(0, (t - 0.006) / 0.032));
        const fireEnv = fireAttack * Math.exp(-t / 0.28);
        const fire = fireBand * fireEnv * turb * 3.4;

        // Gentle warm analog glue & DC block
        let sample = Math.tanh((shock + rumble + fire) * 1.15);
        dcPrev = 0.996 * dcPrev + 0.004 * sample;
        sample -= dcPrev;

        // Clean tail fade-out
        if (u > 0.88) {
          sample *= (1 - u) / 0.12;
        }

        data[i] = sample;
        const absS = Math.abs(sample);
        if (absS > peak) peak = absS;
      }

      // Normalize cleanly so every baked buffer has balanced headroom
      const norm = 0.9 / peak;
      for (let i = 0; i < length; i++) {
        data[i] *= norm;
      }
    }

    return buffer;
  }

  _createReverbImpulse(sampleRate, duration, decay) {
    const length = Math.floor(sampleRate * duration);
    const impulse = this.ctx.createBuffer(2, length, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env;
      }
    }
    return impulse;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.52, this.ctx.currentTime, 0.04);
    }
    return this.muted;
  }

  updateEngine(active, speedNorm, boosting, throttle = 0, cloudDensity = 0) {
    if (!this.initialized || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (!active || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, now, 0.08);
      this.windGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    // Noticeable pitch & wind response to W (accelerate), S (airbrake), Shift (boost), and slicing through clouds
    const throttleBias = throttle > 0.1 ? 10 : throttle < -0.1 ? -11 : 0;
    const baseFreq = 50 + speedNorm * 48 + throttleBias + (boosting ? 26 : 0);
    this.engineOscA.frequency.setTargetAtTime(Math.max(32, baseFreq), now, 0.07);
    this.engineOscB.frequency.setTargetAtTime(Math.max(18, baseFreq * 0.503), now, 0.07);
    this.engineFilter.frequency.setTargetAtTime(
      125 + speedNorm * 165 + (throttle > 0.1 ? 45 : 0) + (boosting ? 220 : 0) - cloudDensity * 35,
      now,
      0.07
    );
    this.engineGain.gain.setTargetAtTime(boosting ? 0.082 : 0.048 + speedNorm * 0.015, now, 0.08);

    this.windFilter.frequency.setTargetAtTime(
      260 + speedNorm * 460 + (throttle < -0.1 ? 180 : 0) + (boosting ? 420 : 0) + cloudDensity * 280,
      now,
      0.08
    );
    this.windGain.gain.setTargetAtTime(
      0.018 +
        speedNorm * 0.042 +
        (throttle < -0.1 ? 0.025 : 0) +
        (boosting ? 0.07 : 0) +
        cloudDensity * 0.065,
      now,
      0.08
    );
  }

  // ------------------------------------------------------------------------------------------
  // Battlefield 1 style weapon & feedback sounds
  //
  // BF1's air combat sound is built from noise, not tones: every machine-gun round is a dry
  // muzzle crack + a short "tat" of mid-range body + a low punch + the mechanical clack of the
  // action, with a touch of open-air slap. Pitch-swept oscillators (the old "pew") are gone.
  // ------------------------------------------------------------------------------------------

  _noiseBurst(at, { type = 'bandpass', freq = 1000, freqEnd = 0, q = 1, vol = 0.2, dur = 0.05, attack = 0.001, bus, rev = 0 }) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, at);
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, at + dur);
    f.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0008, at);
    g.gain.linearRampToValueAtTime(vol, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0006, at + dur);
    src.connect(f);
    f.connect(g);
    g.connect(bus || this.combatBus);
    if (rev > 0) {
      const r = this.ctx.createGain();
      r.gain.value = rev;
      g.connect(r);
      r.connect(this.reverbSend);
    }
    src.start(at, Math.random() * 0.9, dur + 0.03);
    return g;
  }

  _thump(at, { from = 140, to = 55, vol = 0.3, dur = 0.08, bus, type = 'sine' }) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + dur);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0006, at + dur);
    o.connect(g);
    g.connect(bus || this.combatBus);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /**
   * BF1-style aircraft guns. Profiles:
   *  caza      -> twin synchronized MG (Vickers-like): dry, fast, rhythmic "tat-tat-tat"
   *  enjambre  -> heavier designator gun, a little lower and slower
   *  artillado -> 37mm cannon: deep "THUMP-boom" with a breech clank and air slap
   *  aa        -> ship flak pom-pom
   */
  playShot(classId) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const P = SHOT_PROFILES[classId] || SHOT_PROFILES.caza;
    const j = 1 + (Math.random() - 0.5) * 0.1; // per-round variation so bursts never sound looped

    // 1. Muzzle crack (very short, bright)
    this._noiseBurst(now, { type: 'highpass', freq: P.crackHz * j, q: 0.7, vol: P.crackVol, dur: P.crackDur, rev: P.rev * 0.6 });
    // 2. Body: the "tat" — mid-range noise falling in pitch
    this._noiseBurst(now, {
      type: 'lowpass',
      freq: P.bodyHz * j,
      freqEnd: P.bodyHz * 0.35,
      q: 0.9,
      vol: P.bodyVol,
      dur: P.bodyDur,
      attack: 0.002,
      rev: P.rev
    });
    // 3. Low punch
    this._thump(now, { from: P.punchHz * j, to: P.punchHz * 0.42, vol: P.punchVol, dur: P.punchDur });
    // 4. Mechanical action / breech clack right after the round
    this._noiseBurst(now + P.clickDelay, { type: 'bandpass', freq: P.clickHz * j, q: 6, vol: P.clickVol, dur: 0.018 });
  }

  /**
   * BF1-style hit & kill confirmation on the clean FEEDBACK bus.
   *
   * - Hit: original crisp "tck" hitmarker
   * - Kill: the BF1 "thunk": weighty low drum-like impact + crunchy mid "thock" + a dark, short
   *   metallic clank tail (no bright bell), with the guns ducked for a moment so it lands clearly.
   *   Multi-kills step up slightly in pitch and add a second clank.
   */
  playHit(isKill = false, streak = 1) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const fb = this.feedbackBus;

    if (!isKill) {
      if (now - this.lastHitAt < 0.36) {
        this.hitCombo = Math.min(7, this.hitCombo + 1);
      } else {
        this.hitCombo = 0;
      }
      this.lastHitAt = now;
      const pitchStep = 1 + this.hitCombo * 0.028;

      // 1. Crisp dry percussive hitmarker snap (signature BFV tight "tck")
      const snap = this.ctx.createBufferSource();
      snap.buffer = this.noiseBuffer;
      const sf = this.ctx.createBiquadFilter();
      sf.type = 'bandpass';
      sf.frequency.value = 2850 * pitchStep;
      sf.Q.value = 2.2;
      const sg = this.ctx.createGain();
      sg.gain.setValueAtTime(0.42, now);
      sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.024);
      snap.connect(sf);
      sf.connect(sg);
      sg.connect(this.feedbackBus);
      snap.start(now, Math.random() * 0.4, 0.035);

      // 2. Crisp short percussive pitch-drop "tock" body (gives tactile meat to every bullet hit!)
      const tock = this.ctx.createOscillator();
      const tg = this.ctx.createGain();
      tock.type = 'triangle';
      tock.frequency.setValueAtTime(1050 * pitchStep, now);
      tock.frequency.exponentialRampToValueAtTime(290, now + 0.026);
      tg.gain.setValueAtTime(0.26, now);
      tg.gain.exponentialRampToValueAtTime(0.0008, now + 0.028);
      tock.connect(tg);
      tg.connect(this.feedbackBus);
      tock.start(now);
      tock.stop(now + 0.032);

      // 3. Subtle high metallic glint
      const glint = this.ctx.createOscillator();
      const gg = this.ctx.createGain();
      glint.type = 'sine';
      glint.frequency.setValueAtTime(3650 * pitchStep, now);
      gg.gain.setValueAtTime(0.09, now);
      gg.gain.exponentialRampToValueAtTime(0.0008, now + 0.032);
      glint.connect(gg);
      gg.connect(this.feedbackBus);
      glint.start(now);
      glint.stop(now + 0.036);
      return;
    }

    // Duck guns/engine so the kill lands
    this.combatDuck.gain.cancelScheduledValues(now);
    this.combatDuck.gain.setValueAtTime(0.4, now);
    this.combatDuck.gain.exponentialRampToValueAtTime(1.0, now + 0.3);

    const sp = Math.pow(1.05, Math.min(4, Math.max(0, streak - 1)));

    // 1. Weighty drum-like impact
    this._thump(now, { from: 118 * sp, to: 46, vol: 0.75, dur: 0.2, bus: fb });
    // 2. Crunchy mid "thock"
    this._noiseBurst(now, { type: 'lowpass', freq: 1500, freqEnd: 280, q: 1.4, vol: 0.55, dur: 0.12, attack: 0.001, bus: fb, rev: 0.25 });
    // 3. Dry striker click on top
    this._noiseBurst(now, { type: 'bandpass', freq: 3000, q: 2.2, vol: 0.42, dur: 0.022, bus: fb });

    // 4. Dark short metallic clank (inharmonic, low) — the BF1 "armour" character
    const clank = (at, f0, vol) => {
      for (const [mul, dur, v] of [
        [1, 0.32, 1],
        [2.31, 0.18, 0.55],
        [3.94, 0.09, 0.32]
      ]) {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.frequency.setValueAtTime(f0 * mul, at);
        g.gain.setValueAtTime(0.0008, at);
        g.gain.linearRampToValueAtTime(vol * v, at + 0.003);
        g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
        o.connect(g);
        g.connect(fb);
        const r = this.ctx.createGain();
        r.gain.value = 0.4;
        g.connect(r);
        r.connect(this.reverbSend);
        o.start(at);
        o.stop(at + dur + 0.02);
      }
    };
    clank(now + 0.012, 660 * sp, 0.16);
    if (streak >= 2) clank(now + 0.11, 660 * sp * 1.12, 0.12);

    // 5. Low debris tail
    this._noiseBurst(now + 0.05, { type: 'lowpass', freq: 700, freqEnd: 160, q: 0.7, vol: 0.22, dur: 0.32, attack: 0.02, bus: fb, rev: 0.35 });
  }

  /**
   * Metallic wing/fuselage impact clang when player's aircraft takes enemy rounds
   */
  playIncomingHit() {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(320 + Math.random() * 110, now);
    osc.frequency.exponentialRampToValueAtTime(88, now + 0.075);

    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 580;
    flt.Q.value = 2.2;

    g.gain.setValueAtTime(0.2, now);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.08);

    osc.connect(flt);
    flt.connect(g);
    g.connect(this.feedbackBus);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  playSecondary(type) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;

    if (type === 'chain_lightning') {
      // Sharp electric arc crackle + resonant zap
      const zap = this.ctx.createOscillator();
      const zg = this.ctx.createGain();
      zap.type = 'sawtooth';
      zap.frequency.setValueAtTime(980, now);
      zap.frequency.exponentialRampToValueAtTime(140, now + 0.26);
      zg.gain.setValueAtTime(0.24, now);
      zg.gain.exponentialRampToValueAtTime(0.0008, now + 0.28);
      zap.connect(zg);
      zg.connect(this.combatBus);
      zap.start(now);
      zap.stop(now + 0.3);

      const nSrc = this.ctx.createBufferSource();
      nSrc.buffer = this.noiseBuffer;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, now);
      bp.Q.value = 1.6;
      const ng = this.ctx.createGain();
      ng.gain.setValueAtTime(0.28, now);
      ng.gain.exponentialRampToValueAtTime(0.0008, now + 0.22);
      nSrc.connect(bp);
      bp.connect(ng);
      ng.connect(this.combatBus);
      nSrc.start(now, 0, 0.24);
      return;
    }

    if (type === 'stealth') {
      // Shimmering optical cloak phase-down whoosh
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(760, now);
      osc.frequency.exponentialRampToValueAtTime(190, now + 0.35);
      g.gain.setValueAtTime(0.2, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 0.38);
      osc.connect(g);
      g.connect(this.feedbackBus);
      osc.start(now);
      osc.stop(now + 0.4);
      return;
    }

    if (type === 'drones') {
      // Triple ascending drone deployment chirps
      [440, 587.33, 880].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.06);
        osc.frequency.exponentialRampToValueAtTime(freq * 1.25, now + i * 0.06 + 0.14);
        g.gain.setValueAtTime(0.18, now + i * 0.06);
        g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.06 + 0.18);
        osc.connect(g);
        g.connect(this.feedbackBus);
        osc.start(now + i * 0.06);
        osc.stop(now + i * 0.06 + 0.2);
      });
      return;
    }

    if (type === 'mines') {
      // Heavy metallic clunk-clunk-clunk mine drop + arming ping
      for (let i = 0; i < 3; i++) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(220 + i * 70, now + i * 0.075);
        osc.frequency.exponentialRampToValueAtTime(90, now + i * 0.075 + 0.11);
        g.gain.setValueAtTime(0.2, now + i * 0.075);
        g.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.075 + 0.13);
        osc.connect(g);
        g.connect(this.combatBus);
        osc.start(now + i * 0.075);
        osc.stop(now + i * 0.075 + 0.14);
      }
      return;
    }

    if (type === 'repair' || type === 'emp_repair') {
      if (type === 'emp_repair') {
        // Resonant EMP sub-bass discharge sweep
        const sub = this.ctx.createOscillator();
        const sg = this.ctx.createGain();
        sub.type = 'sawtooth';
        sub.frequency.setValueAtTime(340, now);
        sub.frequency.exponentialRampToValueAtTime(48, now + 0.42);
        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1100, now);
        lp.frequency.exponentialRampToValueAtTime(140, now + 0.42);
        sg.gain.setValueAtTime(0.24, now);
        sg.gain.exponentialRampToValueAtTime(0.0008, now + 0.45);
        sub.connect(lp);
        lp.connect(sg);
        sg.connect(this.combatBus);
        sub.start(now);
        sub.stop(now + 0.46);
      }
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.065);
        gain.gain.setValueAtTime(0.18, now + i * 0.065);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + i * 0.065 + 0.34);
        osc.connect(gain);
        gain.connect(this.feedbackBus);
        osc.start(now + i * 0.065);
        osc.stop(now + i * 0.065 + 0.36);
      });
      return;
    }

    // Ignition thump + roaring jet/rocket sweep
    const pop = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    pop.type = 'sine';
    pop.frequency.setValueAtTime(type === 'dash' ? 115 : 175, now);
    pop.frequency.exponentialRampToValueAtTime(38, now + 0.16);
    pg.gain.setValueAtTime(0.32, now);
    pg.gain.exponentialRampToValueAtTime(0.0008, now + 0.18);
    pop.connect(pg);
    pg.connect(this.combatBus);
    pop.start(now);
    pop.stop(now + 0.19);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(type === 'dash' ? 420 : 1250, now);
    filter.frequency.exponentialRampToValueAtTime(type === 'dash' ? 1550 : 320, now + 0.38);
    filter.Q.value = 1.15;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.3, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.4);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.combatBus);
    src.start(now, 0, 0.42);
  }

  /**
   * Plays a pre-baked organic stereo explosion buffer with realistic atmospheric distance filtering.
   */
  playExplosion(distance = 0) {
    if (!this.initialized || this.muted || !this.ctx || !this.explosionBuffers.length) return;
    const rawAtten = Math.max(0, 1 - distance / 760);
    if (rawAtten <= 0.04) return;
    const atten = Math.pow(rawAtten, 1.45);
    const close = Math.max(0, 1 - distance / 340);

    const now = this.ctx.currentTime;
    const buf = this.explosionBuffers[this.explosionCursor % this.explosionBuffers.length];
    this.explosionCursor++;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;

    // Flat Butterworth lowpass simulating realistic air absorption over distance
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 0.707;
    lp.frequency.value = 380 + close * close * 5200;

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.68 * atten, now);

    src.connect(lp);
    lp.connect(gain);
    gain.connect(this.combatBus);

    // Subtle open-sky stereo echo for spaciousness
    const rev = this.ctx.createGain();
    rev.gain.value = 0.22 * atten;
    gain.connect(rev);
    rev.connect(this.reverbSend);

    src.start(now);
  }

  /**
   * Grounded Battlefield-style warm brass chord for base captured / lost
   */
  playBaseEvent(friendly) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const notes = friendly ? [293.66, 440, 587.33] : [329.63, 246.94];

    notes.forEach((freq, idx) => {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now + idx * 0.08);

      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(friendly ? 1150 : 700, now + idx * 0.08);
      flt.frequency.exponentialRampToValueAtTime(340, now + idx * 0.08 + 0.62);

      const t = now + idx * 0.08;
      gain.gain.setValueAtTime(0.0008, t);
      gain.gain.linearRampToValueAtTime(0.11, t + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.64);

      osc.connect(flt);
      flt.connect(gain);
      gain.connect(this.feedbackBus);

      const rev = this.ctx.createGain();
      rev.gain.value = 0.38;
      gain.connect(rev);
      rev.connect(this.reverbSend);

      osc.start(t);
      osc.stop(t + 0.68);
    });
  }

  /**
   * Subtle capture progress tick at 25% / 50% / 75% milestones while player is in zone
   */
  playCaptureTick(quarter = 1) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = [520, 620, 740];
    const freq = freqs[Math.max(0, Math.min(2, quarter - 1))];

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0008, now);
    g.gain.linearRampToValueAtTime(0.11, now + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0008, now + 0.14);
    osc.connect(g);
    g.connect(this.feedbackBus);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  /**
   * Grounded tactical horn pulse for Total Domination countdown or Final Phase
   */
  playTacticalAlert(urgent = false) {
    if (!this.initialized || this.muted || !this.ctx) return;
    const now = this.ctx.currentTime;
    const freqs = urgent ? [220, 207.65] : [261.63, 329.63];

    freqs.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      const t = now + i * 0.14;

      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(860, t);
      flt.frequency.exponentialRampToValueAtTime(320, t + 0.45);

      g.gain.setValueAtTime(0.0008, t);
      g.gain.linearRampToValueAtTime(0.13, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.48);

      osc.connect(flt);
      flt.connect(g);
      g.connect(this.feedbackBus);
      osc.start(t);
      osc.stop(t + 0.5);
    });
  }
}
