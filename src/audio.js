// Procedural audio: every sound is synthesized, so the game ships with zero assets.
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noise = null;
    this.enabled = true;
  }

  init() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 6;
    this.master.connect(comp).connect(this.ctx.destination);
    this.noise = this._noiseBuffer(2);
    this.echoBus = this._reverb();
  }

  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }

  _noiseBuffer(sec) {
    const len = Math.floor(this.ctx.sampleRate * sec);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  _reverb() {
    const conv = this.ctx.createConvolver();
    const len = Math.floor(this.ctx.sampleRate * 1.6);
    const buf = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.6);
      }
    }
    conv.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = 0.32;
    conv.connect(g).connect(this.master);
    return conv;
  }

  _env(gain, t0, attack, decay, peak) {
    gain.gain.cancelScheduledValues(t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peak, t0 + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay);
  }

  _pan(x) {
    const p = this.ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, x));
    p.connect(this.master);
    return p;
  }

  shot(profile = 'rifle', dist = 0, pan = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const att = Math.max(0.05, 1 - dist / 220) * (profile === 'sniper' ? 1.15 : 1);
    if (att < 0.04) return;
    const out = this._pan(pan);
    const send = this.ctx.createGain();
    send.gain.value = 0.35 * att;
    send.connect(this.echoBus);

    // body: filtered noise burst
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.5;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    const map = {
      pistol: [1500, 0.9, 0.09],
      smg: [1900, 1.2, 0.07],
      rifle: [1300, 1.0, 0.11],
      shotgun: [700, 0.7, 0.22],
      sniper: [900, 0.6, 0.3],
      lmg: [1200, 0.9, 0.1],
      minigun: [1600, 1.1, 0.06],
      rocket: [500, 0.5, 0.4],
    }[profile] || [1300, 1, 0.1];
    bp.frequency.value = map[0] * (0.9 + Math.random() * 0.2);
    bp.Q.value = map[1];
    const g = this.ctx.createGain();
    this._env(g, t, 0.002, map[2], 0.9 * att);
    src.connect(bp).connect(g);
    g.connect(out); g.connect(send);
    src.start(t); src.stop(t + 0.5);

    // low thump
    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(profile === 'shotgun' || profile === 'sniper' ? 130 : 190, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.16);
    const og = this.ctx.createGain();
    this._env(og, t, 0.001, profile === 'sniper' ? 0.3 : 0.13, 0.75 * att);
    o.connect(og); og.connect(out); og.connect(send);
    o.start(t); o.stop(t + 0.4);
  }

  explosion(dist = 0, pan = 0) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const att = Math.max(0.06, 1 - dist / 260);
    const out = this._pan(pan);
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.55;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1800, t);
    lp.frequency.exponentialRampToValueAtTime(180, t + 0.9);
    const g = this.ctx.createGain();
    this._env(g, t, 0.004, 1.1, 1.0 * att);
    src.connect(lp).connect(g);
    g.connect(out); g.connect(this.echoBus);
    src.start(t); src.stop(t + 1.4);

    const o = this.ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(22, t + 0.7);
    const og = this.ctx.createGain();
    this._env(og, t, 0.002, 0.7, 0.9 * att);
    o.connect(og); og.connect(out);
    o.start(t); o.stop(t + 0.9);
  }

  hit(head = false) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = head ? 'triangle' : 'square';
    o.frequency.setValueAtTime(head ? 1750 : 1150, t);
    o.frequency.exponentialRampToValueAtTime(head ? 1100 : 880, t + 0.07);
    const g = this.ctx.createGain();
    this._env(g, t, 0.001, 0.07, head ? 0.22 : 0.13);
    o.connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.12);
  }

  click(freq = 220, dur = 0.05, gain = 0.12) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 3;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass'; bp.frequency.value = freq * 6; bp.Q.value = 3;
    const g = this.ctx.createGain();
    this._env(g, t, 0.001, dur, gain);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t); src.stop(t + dur + 0.02);
  }

  step(sprint = false) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 2.2 + Math.random() * 1.4;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420 + Math.random() * 380;
    bp.Q.value = 1.1;
    const g = this.ctx.createGain();
    this._env(g, t, 0.004, sprint ? 0.11 : 0.08, sprint ? 0.13 : 0.08);
    src.connect(bp).connect(g).connect(this.master);
    src.start(t); src.stop(t + 0.2);
  }

  thunder(distance = 1) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.35;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(420, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 2.2);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.55, t + 0.15);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    src.connect(lp).connect(g);
    g.connect(this.master);
    g.connect(this.echoBus);
    src.start(t); src.stop(t + 3);
  }

  siren() {
    if (!this.ctx || !this.enabled) return { start() {}, stop() {} };
    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 0.0001;
    out.connect(this.master);
    const o1 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 660;
    const o2 = this.ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 494;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1800;
    const lfo = this.ctx.createOscillator();
    lfo.type = 'triangle';
    lfo.frequency.value = 0.85;
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 190;
    lfo.connect(lfoGain);
    lfoGain.connect(o1.frequency);
    lfoGain.connect(o2.frequency);
    o1.connect(lp); o2.connect(lp); lp.connect(out);
    o1.start(t); o2.start(t); lfo.start(t);
    const ctx = this.ctx;
    return {
      start() { out.gain.setTargetAtTime(0.035, ctx.currentTime, 0.2); },
      stop() { out.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.25); },
    };
  }

  rainLoop() {
    if (!this.ctx || !this.enabled) return null;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 0.6;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 5200;
    const g = this.ctx.createGain();
    g.gain.value = 0.0001;
    g.gain.linearRampToValueAtTime(0.09, t + 2);
    src.connect(bp).connect(lp).connect(g).connect(this.master);
    src.start(t);
    const ctx = this.ctx;
    return {
      set(v) { g.gain.setTargetAtTime(0.09 * v, ctx.currentTime, 0.2); },
      stop() { g.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.2); setTimeout(() => { try { src.stop(); } catch (e) {} }, 700); },
    };
  }

  hurt() {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(220, t);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.3);
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 700;
    const g = this.ctx.createGain();
    this._env(g, t, 0.005, 0.3, 0.3);
    o.connect(lp).connect(g).connect(this.master);
    o.start(t); o.stop(t + 0.4);
  }

  // Continuous engine, created per vehicle and updated while driving.
  engine(type = 'car') {
    if (!this.ctx || !this.enabled) return null;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    const lp = this.ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = type === 'heli' ? 420 : 620;
    const o1 = this.ctx.createOscillator();
    o1.type = type === 'heli' ? 'square' : 'sawtooth';
    o1.frequency.value = type === 'heli' ? 55 : 42;
    const o2 = this.ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = type === 'heli' ? 27 : 21;
    const g2 = this.ctx.createGain();
    g2.gain.value = 0.5;
    o1.connect(lp); o2.connect(g2).connect(lp);
    lp.connect(g).connect(this.master);

    let rotorGain = null, rotorLfo = null;
    if (type === 'heli') {
      const rs = this.ctx.createBufferSource();
      rs.buffer = this.noise; rs.loop = true;
      const rb = this.ctx.createBiquadFilter();
      rb.type = 'bandpass'; rb.frequency.value = 240; rb.Q.value = 1.2;
      rotorGain = this.ctx.createGain();
      rotorGain.gain.value = 0.0;
      rotorLfo = this.ctx.createOscillator();
      rotorLfo.frequency.value = 17;
      const lfoGain = this.ctx.createGain();
      lfoGain.gain.value = 0.16;
      rotorLfo.connect(lfoGain).connect(rotorGain.gain);
      rs.connect(rb).connect(rotorGain).connect(this.master);
      rs.start(t); rotorLfo.start(t);
      rotorGain.userData = rs;
    }
    o1.start(t); o2.start(t);

    const self = this;
    return {
      set(speed01, load = 0.5) {
        const now = self.ctx.currentTime;
        const base = type === 'heli' ? 50 : 40;
        o1.frequency.setTargetAtTime(base + speed01 * (type === 'heli' ? 90 : 150), now, 0.08);
        o2.frequency.setTargetAtTime(base * 0.5 + speed01 * 40, now, 0.08);
        lp.frequency.setTargetAtTime((type === 'heli' ? 400 : 600) + speed01 * 900, now, 0.1);
        g.gain.setTargetAtTime(0.055 + load * 0.1, now, 0.1);
        if (rotorGain) rotorGain.gain.setTargetAtTime(0.12 + speed01 * 0.12, now, 0.1);
      },
      stop() {
        const now = self.ctx.currentTime;
        g.gain.setTargetAtTime(0, now, 0.12);
        if (rotorGain) rotorGain.gain.setTargetAtTime(0, now, 0.12);
        setTimeout(() => {
          try { o1.stop(); o2.stop(); } catch (e) {}
          if (rotorLfo) try { rotorLfo.stop(); } catch (e) {}
          if (rotorGain && rotorGain.userData) try { rotorGain.userData.stop(); } catch (e) {}
        }, 600);
      },
    };
  }
}
