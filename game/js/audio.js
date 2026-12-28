// All sound is synthesised: engine, wind, tyres, gravel, rain, bumps, horn.
export class Sound {
  sleep(on) { if (this.c) on ? this.c.suspend() : this.c.resume(); }
  start() {
    if (this.c) { this.c.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; const c = this.c = new A(), out = this.out = c.createGain(); out.gain.value = .5; const lim = c.createDynamicsCompressor(); out.connect(lim); lim.connect(c.destination);
    const buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.buf = buf;
    this.noise = (type, f, q) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; s.connect(b); b.connect(g); g.connect(out); s.start(0, Math.random()); return { b, g }; };
    this.rain = this.noise('highpass', 3200, .3); this.voices = [];
  }
  voice() { // everything one car makes
    const c = this.c, v = { wind: this.noise('lowpass', 500, .4), skid: this.noise('bandpass', 1500, 5), grit: this.noise('bandpass', 420, .7) };
    v.eg = c.createGain(); v.eg.gain.value = 0; v.ef = c.createBiquadFilter(); v.ef.type = 'lowpass'; const sh = c.createWaveShaper(), k = new Float32Array(257); for (let i = 0; i < 257; i++) k[i] = Math.tanh((i / 128 - 1) * 2.4); sh.curve = k; v.ef.connect(sh); sh.connect(v.eg); v.eg.connect(this.out);
    v.osc = [[.5, .3, 'sawtooth'], [1, .5, 'sawtooth'], [1.005, .25, 'square'], [2, .16, 'triangle']].map(([m, g, t]) => { const o = c.createOscillator(), a = c.createGain(); o.type = t; a.gain.value = g; o.connect(a); a.connect(v.ef); o.start(); return { o, m }; }); return v;
  }
  update(cars, on, wet) {
    if (!this.c) return; const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .04), k = 1 / Math.sqrt(cars.length); while (this.voices.length < cars.length) this.voices.push(this.voice()); set(this.rain.g.gain, on ? wet * .05 : 0);
    this.voices.forEach((q, i) => {
      const car = cars[i]; if (!car) { for (const g of [q.eg, q.wind.g, q.skid.g, q.grit.g]) set(g.gain, 0); return; } const v = car.speed, f = car.rpm / 30;
      for (const { o, m } of q.osc) set(o.frequency, f * m); set(q.ef.frequency, 260 + car.rpm * .22 + car.thr * 900); set(q.eg.gain, on ? (.09 + car.thr * .13) * k : 0); set(q.wind.g.gain, on ? Math.min(.35, v * v / 6500) * k : 0); set(q.wind.b.frequency, 300 + v * 14);
      const hard = car.surf === 'road' || car.surf === 'yard' || car.surf === 'lane'; set(q.skid.g.gain, on && hard && !car.air ? Math.max(0, Math.min(.3, (car.slip - .13) * 1.5)) * (1 - wet * .6) * k : 0); set(q.grit.g.gain, on ? (!hard && !car.air ? Math.min(.4, v * .03) : Math.min(.07, v * .002)) * k : 0);
    });
  }
  thump(p) { if (!this.c) return; const c = this.c, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.buf; b.type = 'lowpass'; b.frequency.value = 180 + p * 40; g.gain.setValueAtTime(Math.min(.9, p * .12), t); g.gain.exponentialRampToValueAtTime(.001, t + .3); s.connect(b); b.connect(g); g.connect(this.out); s.start(t, Math.random()); s.stop(t + .32); }
  tone(f, d, g0 = .15, type = 'square') { if (!this.c) return; const c = this.c, t = c.currentTime; for (const q of [].concat(f)) { const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.value = q; g.gain.setValueAtTime(g0, t); g.gain.setValueAtTime(g0, t + d * .8); g.gain.linearRampToValueAtTime(0, t + d); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + d); } }
}
