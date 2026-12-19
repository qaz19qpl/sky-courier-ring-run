// Tiny synthesized engine, wind and chime — no audio files to ship.
export class SkyAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (this.ctx || typeof AudioContext === "undefined") return;
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.16;
    this.master.connect(ctx.destination);
    this.engine = ctx.createOscillator();
    this.engine.type = "sawtooth";
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0.0;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 520;
    this.engine.connect(filter).connect(this.engineGain).connect(this.master);
    this.engine.start();
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.wind = ctx.createBufferSource();
    this.wind.buffer = noise;
    this.wind.loop = true;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 900;
    this.wind.connect(windFilter).connect(this.windGain).connect(this.master);
    this.wind.start();
  }

  update(flight) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const on = !this.muted && flight.phase === "flying";
    this.engine.frequency.setTargetAtTime(52 + flight.throttle * 96, t, 0.08);
    this.engineGain.gain.setTargetAtTime(on ? 0.05 + flight.throttle * 0.1 : 0, t, 0.1);
    this.windGain.gain.setTargetAtTime(on ? Math.min(0.14, flight.speed / 900) : 0, t, 0.15);
  }

  chime(step = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    [660, 880, 990].forEach((base, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = base * (1 + step * 0.03);
      const at = ctx.currentTime + i * 0.09;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.22, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.5);
      osc.connect(gain).connect(this.master);
      osc.start(at);
      osc.stop(at + 0.55);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
