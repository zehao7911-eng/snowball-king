// Juicy Katamari-Style Christmas Snowball Roll-Up Web Audio Foley Engine

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function makeFilter(ctx, type, freq, q = 1) {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
}

const HAPPY_SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19];

export class RollAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.noiseBuf = null;
    this.muted = false;
    this.lastBounceTs = 0;
    this.lastSizzleTs = 0;
  }

  ensureContext() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();

      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.90;

      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -13;
      comp.knee.value = 18;
      comp.ratio.value = 3.5;

      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = 0.96;

      this.sfxBus.connect(comp);
      comp.connect(this.master);
      this.master.connect(this.ctx.destination);

      const len = Math.floor(this.ctx.sampleRate * 0.9);
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
  }

  setMuted(m) {
    this.muted = !!m;
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : 0.90, this.ctx.currentTime, 0.02);
    }
  }

  toggleMute() {
    this.setMuted(!this.muted);
    return this.muted;
  }

  _chime(time, freq, dur, vol) {
    if (!this.ctx || !Number.isFinite(freq) || freq <= 0) return;
    const osc = this.ctx.createOscillator();
    const over = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    const og = this.ctx.createGain();

    osc.type = 'sine';
    over.type = 'triangle';
    osc.frequency.setValueAtTime(freq, time);
    over.frequency.setValueAtTime(freq * 2.0, time);
    og.gain.value = 0.22;

    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, time + dur);

    osc.connect(g);
    over.connect(og);
    og.connect(g);
    g.connect(this.sfxBus);
    osc.start(time);
    over.start(time);
    osc.stop(time + dur + 0.03);
    over.stop(time + dur + 0.03);
  }

  _jingle(time, vol = 0.18) {
    if (!this.ctx || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const bp = makeFilter(this.ctx, 'bandpass', 8200, 3.4);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.linearRampToValueAtTime(vol, time + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0008, time + 0.13);
    src.connect(bp);
    bp.connect(g);
    g.connect(this.sfxBus);
    src.start(time);
    src.stop(time + 0.14);
  }

  // Visceral Katamari Stick-On POP scaled by Object Tier (1=small, 2=medium, 3=large, 4=MEGA TREE!)
  playRollUp(tier = 1, count = 1) {
    this.ensureContext();
    const t = this.ctx.currentTime;

    // Tactile sticky snowball POP!
    const pop = this.ctx.createOscillator();
    const pg = this.ctx.createGain();
    pop.type = 'sine';
    const startHz = tier === 1 ? 320 : (tier === 2 ? 240 : (tier === 3 ? 175 : 130));
    const endHz = tier === 1 ? 680 : (tier === 2 ? 520 : (tier === 3 ? 390 : 320));
    pop.frequency.setValueAtTime(startHz, t);
    pop.frequency.exponentialRampToValueAtTime(endHz, t + 0.075);
    pg.gain.setValueAtTime(0.28 + tier * 0.05, t);
    pg.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
    pop.connect(pg);
    pg.connect(this.sfxBus);
    pop.start(t);
    pop.stop(t + 0.12);

    const semi = HAPPY_SCALE[Math.max(0, count) % HAPPY_SCALE.length];
    if (tier === 1) {
      this._chime(t + 0.01, midiToFreq(72 + semi), 0.22, 0.16);
    } else if (tier === 2) {
      this._chime(t + 0.01, midiToFreq(69 + semi), 0.30, 0.19);
      this._chime(t + 0.035, midiToFreq(76 + semi), 0.26, 0.15);
      this._jingle(t + 0.02, 0.15);
    } else if (tier === 3) {
      [0, 4, 7, 12].forEach((s, i) => {
        this._chime(t + i * 0.026, midiToFreq(65 + s), 0.42, 0.20);
      });
      this._jingle(t + 0.03, 0.24);
    } else {
      // TIER 4: SWALLOWED THE GIANT TOWN SQUARE CHRISTMAS TREE!!
      [60, 64, 67, 72, 76, 79, 84, 88].forEach((m, i) => {
        this._chime(t + i * 0.042, midiToFreq(m), 0.90, 0.22);
      });
      this._jingle(t + 0.06, 0.30);
      this._jingle(t + 0.28, 0.28);
    }
  }

  // Exciting Size Milestone Level-Up Fanfare!
  playTierUp(tier = 2) {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const base = 65 + (tier - 1) * 4;
    [0, 4, 7, 12].forEach((s, i) => {
      this._chime(t + i * 0.048, midiToFreq(base + s), 0.48, 0.22);
    });
    this._jingle(t + 0.06, 0.24);
  }

  // Comical Rubbery BOING when bumping an object that's still too big!
  playTooBigBounce() {
    const now = performance.now();
    if (now - this.lastBounceTs < 240) return;
    this.lastBounceTs = now;
    this.ensureContext();
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.06);
    osc.frequency.exponentialRampToValueAtTime(125, t + 0.14);
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    osc.connect(g);
    g.connect(this.sfxBus);
    osc.start(t);
    osc.stop(t + 0.17);
  }

  // Steaming Fire-Brazier Melt Sizzle!
  playMeltSizzle() {
    const now = performance.now();
    if (now - this.lastSizzleTs < 350) return;
    this.lastSizzleTs = now;
    this.ensureContext();
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const hp = makeFilter(this.ctx, 'highpass', 3200, 1.0);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.26);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.sfxBus);
    src.start(t);
    src.stop(t + 0.28);
  }

  playVictory(epic = true) {
    this.ensureContext();
    const t = this.ctx.currentTime;
    const notes = epic ? [65, 69, 72, 77, 81, 84, 89] : [65, 69, 72, 77];
    notes.forEach((m, i) => {
      this._chime(t + i * 0.06, midiToFreq(m), 0.9, 0.22);
    });
    this._jingle(t + 0.10, 0.28);
    if (epic) this._jingle(t + 0.34, 0.24);
  }
}
