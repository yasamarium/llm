// nistoera/audio.js — Procedural Engine, Shift Pops, Rain/Thunder, SFX & 3-Station Web Audio Radio

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.radioStation = 'off';
    this.radioTimer = null;
    this.radioStep = 0;
    this.lastGear = 1;
    this.engineOsc1 = null;
    this.engineOsc2 = null;
    this.engineSub = null;
    this.engineFilter = null;
    this.engineGain = null;
    this.screechGain = null;
    this.gravelGain = null;
    this.rainGain = null;
    this.sirenOsc = null;
    this.sirenGain = null;
    this.radioGain = null;
    this.noiseBuffer = null;
    this.pitchMult = 1.0;
  }

  ensure() {
    if (this.ctx || this.muted) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();

      // Main Engine Stack (sawtooth exhaust + triangle mid + sub bass rumble)
      this.engineOsc1 = this.ctx.createOscillator(); this.engineOsc1.type = 'sawtooth';
      this.engineOsc2 = this.ctx.createOscillator(); this.engineOsc2.type = 'triangle';
      this.engineSub = this.ctx.createOscillator(); this.engineSub.type = 'sine';
      this.engineFilter = this.ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 340;
      this.engineGain = this.ctx.createGain(); this.engineGain.gain.value = 0;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineSub.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);
      this.engineOsc1.start(); this.engineOsc2.start(); this.engineSub.start();

      // Shared white noise buffer for tire screech, off-road gravel, rain & thunder
      const nBuf = this.ctx.createBuffer(1, this.ctx.sampleRate * 2, this.ctx.sampleRate);
      const ch = nBuf.getChannelData(0);
      for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuffer = nBuf;

      const makeLoopNoise = (type, freq, q) => {
        const src = this.ctx.createBufferSource(); src.buffer = nBuf; src.loop = true;
        const flt = this.ctx.createBiquadFilter(); flt.type = type; flt.frequency.value = freq; flt.Q.value = q;
        const gn = this.ctx.createGain(); gn.gain.value = 0;
        src.connect(flt); flt.connect(gn); gn.connect(this.ctx.destination);
        src.start();
        return gn;
      };
      this.screechGain = makeLoopNoise('bandpass', 1850, 6.2);
      this.gravelGain = makeLoopNoise('lowpass', 720, 1.5);
      this.rainGain = makeLoopNoise('bandpass', 1350, 0.7);

      // Police two-tone siren oscillator
      this.sirenOsc = this.ctx.createOscillator(); this.sirenOsc.type = 'sawtooth';
      const sirenFlt = this.ctx.createBiquadFilter(); sirenFlt.type = 'bandpass'; sirenFlt.frequency.value = 980; sirenFlt.Q.value = 1.6;
      this.sirenGain = this.ctx.createGain(); this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(sirenFlt); sirenFlt.connect(this.sirenGain); this.sirenGain.connect(this.ctx.destination);
      this.sirenOsc.start();

      // Radio bus
      this.radioGain = this.ctx.createGain();
      this.radioGain.gain.value = 0.08;
      this.radioGain.connect(this.ctx.destination);
      if (this.radioStation !== 'off') this.setRadio(this.radioStation);
    } catch {}
  }

  resume() {
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setCarPitch(mult = 1.0) { this.pitchMult = mult; }

  update({ active, speedKmh, throttle, drifting, offRoad, boosting, raining, sirenIntensity = 0 }) {
    if (!this.ctx || !this.engineGain) return;
    const t = this.ctx.currentTime;
    if (this.muted || !active) {
      this.engineGain.gain.setTargetAtTime(0, t, 0.08);
      this.screechGain.gain.setTargetAtTime(0, t, 0.08);
      this.gravelGain.gain.setTargetAtTime(0, t, 0.08);
      this.rainGain.gain.setTargetAtTime(0, t, 0.12);
      if (this.sirenGain) this.sirenGain.gain.setTargetAtTime(0, t, 0.1);
      return;
    }

    const gear = Math.max(1, Math.min(6, Math.floor(speedKmh / 52) + 1));
    if (gear > this.lastGear && speedKmh > 40) this.playShiftPop();
    this.lastGear = gear;

    const rpm = Math.min(1, ((speedKmh % 52) / 52) * 0.8 + (speedKmh < 12 ? throttle * 0.28 : 0.18));
    const base = (55 + rpm * 160 + (boosting ? 42 : 0) + gear * 8) * this.pitchMult;
    this.engineOsc1.frequency.setTargetAtTime(base, t, 0.045);
    this.engineOsc2.frequency.setTargetAtTime(base * 1.99, t, 0.045);
    this.engineSub.frequency.setTargetAtTime(base * 0.5, t, 0.05);
    this.engineFilter.frequency.setTargetAtTime(220 + rpm * 1100 + (boosting ? 620 : 0), t, 0.055);
    this.engineGain.gain.setTargetAtTime(0.028 + throttle * 0.048 + (boosting ? 0.028 : 0), t, 0.055);

    this.screechGain.gain.setTargetAtTime(drifting && !offRoad && speedKmh > 26 ? Math.min(0.048, (speedKmh - 22) * 0.00055) : 0, t, 0.05);
    this.gravelGain.gain.setTargetAtTime(offRoad && speedKmh > 14 ? Math.min(0.075, speedKmh * 0.0008) : 0, t, 0.06);
    this.rainGain.gain.setTargetAtTime(raining ? 0.038 : 0, t, 0.25);
    if (this.sirenGain && this.sirenOsc) {
      const wail = 760 + (Math.sin(t * 6.2) * 0.5 + 0.5) * 440;
      this.sirenOsc.frequency.setTargetAtTime(wail, t, 0.03);
      this.sirenGain.gain.setTargetAtTime(sirenIntensity > 0.05 ? Math.min(0.045, sirenIntensity * 0.045) : 0, t, 0.08);
    }
  }

  playShiftPop() {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(520, t);
    const gn = this.ctx.createGain();
    gn.gain.setValueAtTime(0.08, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    src.connect(flt); flt.connect(gn); gn.connect(this.ctx.destination);
    src.start(t); src.stop(t + 0.1);
  }

  playCollision(intensity = 0.5) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, v = Math.min(1, Math.max(0.15, intensity));
    const o = this.ctx.createOscillator(); o.type = 'triangle';
    o.frequency.setValueAtTime(115 * v + 40, t);
    o.frequency.exponentialRampToValueAtTime(28, t + 0.18);
    const gn = this.ctx.createGain(); gn.gain.setValueAtTime(0.18 * v, t);
    gn.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
    o.connect(gn); gn.connect(this.ctx.destination); o.start(t); o.stop(t + 0.22);
  }

  playThunder() {
    if (!this.ctx || this.muted || !this.noiseBuffer) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource(); src.buffer = this.noiseBuffer;
    const flt = this.ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.setValueAtTime(210, t); flt.frequency.exponentialRampToValueAtTime(48, t + 1.8);
    const gn = this.ctx.createGain(); gn.gain.setValueAtTime(0.20, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    src.connect(flt); flt.connect(gn); gn.connect(this.ctx.destination);
    src.start(t); src.stop(t + 1.95);
  }

  playChime(freq = 660, second = 990) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    [freq, second].forEach((f, idx) => {
      const o = this.ctx.createOscillator(); o.type = 'sine';
      const gn = this.ctx.createGain();
      const s = t + idx * 0.08;
      o.frequency.setValueAtTime(f, s);
      gn.gain.setValueAtTime(0.09, s);
      gn.gain.exponentialRampToValueAtTime(0.001, s + 0.24);
      o.connect(gn); gn.connect(this.ctx.destination);
      o.start(s); o.stop(s + 0.25);
    });
  }

  playNearMiss() {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(520, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.22);
    const gn = this.ctx.createGain(); gn.gain.setValueAtTime(0.06, t); gn.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
    o.connect(gn); gn.connect(this.ctx.destination); o.start(t); o.stop(t + 0.24);
  }

  setRadio(stationId) {
    this.radioStation = stationId;
    if (this.radioTimer) { clearInterval(this.radioTimer); this.radioTimer = null; }
    if (stationId === 'off' || this.muted) return;
    this.ensure();
    if (!this.ctx) return;

    const presets = {
      synthwave: { bpm: 108, bass: [55, 55, 65.4, 73.4, 49, 49, 61.7, 65.4], lead: [220, 261.6, 329.6, 293.7, 196, 246.9, 293.7, 261.6], type: 'sawtooth', filt: 920 },
      cruise: { bpm: 84, bass: [65.4, 55, 49, 58.3], lead: [261.6, 329.6, 392, 329.6, 220, 261.6, 329.6, 246.9], type: 'triangle', filt: 680 },
      turbo: { bpm: 128, bass: [41.2, 41.2, 49, 41.2, 55, 55, 49, 43.7], lead: [164.8, 196, 246.9, 196, 220, 261.6, 329.6, 293.7], type: 'square', filt: 1150 },
    };
    const p = presets[stationId] || presets.synthwave;
    const stepMs = (60 / p.bpm) * 500;
    this.radioStep = 0;

    this.radioTimer = setInterval(() => {
      if (!this.ctx || this.muted || this.radioStation === 'off' || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime, i = this.radioStep++;
      // Kick drum every 2nd step
      if (i % 2 === 0) {
        const ko = this.ctx.createOscillator(); ko.type = 'sine';
        ko.frequency.setValueAtTime(125, t); ko.frequency.exponentialRampToValueAtTime(38, t + 0.11);
        const kg = this.ctx.createGain(); kg.gain.setValueAtTime(0.18, t); kg.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
        ko.connect(kg); kg.connect(this.radioGain); ko.start(t); ko.stop(t + 0.14);
      }
      // Bassline
      const bo = this.ctx.createOscillator(); bo.type = 'sawtooth';
      bo.frequency.setValueAtTime(p.bass[i % p.bass.length], t);
      const bf = this.ctx.createBiquadFilter(); bf.type = 'lowpass'; bf.frequency.value = 340;
      const bg = this.ctx.createGain(); bg.gain.setValueAtTime(0.13, t); bg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      bo.connect(bf); bf.connect(bg); bg.connect(this.radioGain); bo.start(t); bo.stop(t + 0.23);
      // Melodic synth arp
      const lo = this.ctx.createOscillator(); lo.type = p.type;
      lo.frequency.setValueAtTime(p.lead[i % p.lead.length], t);
      const lf = this.ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = p.filt;
      const lg = this.ctx.createGain(); lg.gain.setValueAtTime(0.06, t); lg.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
      lo.connect(lf); lf.connect(lg); lg.connect(this.radioGain); lo.start(t); lo.stop(t + 0.21);
    }, stepMs);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.radioTimer) { clearInterval(this.radioTimer); this.radioTimer = null; }
    else if (!this.muted && this.radioStation !== 'off') this.setRadio(this.radioStation);
    return this.muted;
  }
}
