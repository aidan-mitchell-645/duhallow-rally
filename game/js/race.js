// Routes, rivals and pace notes.
import * as C from './core.js';
const { W } = C;
export class Route {
  constructor(r) {
    Object.assign(this, r); const p = r.p, n = p.length; this.n = n; this.x = p.map(q => q[0]); this.z = p.map(q => q[1]); this.y = p.map(q => q[2]); this.w = p.map(q => q[3]); this.d = [0];
    for (let i = 1; i < n; i++) this.d.push(this.d[i - 1] + Math.hypot(this.x[i] - this.x[i - 1], this.z[i] - this.z[i - 1])); this.len = this.d[n - 1]; this.end = this.len - 50; // finish line, leaving room to pull up
    // signed curvature on an even 5 m spacing, positive = left
    const m = this.m = Math.floor(this.len / 5), k = new Float32Array(m + 1), hd = new Float32Array(m + 1); const o = {};
    for (let i = 0; i <= m; i++) { const a = this.at(Math.max(0, i * 5 - 9)), b = this.at(Math.min(this.len, i * 5 + 9)); hd[i] = Math.atan2(b.x - a.x, b.z - a.z); }
    for (let i = 1; i < m; i++) { let e = hd[i + 1] - hd[i - 1]; e = Math.atan2(Math.sin(e), Math.cos(e)); k[i] = e / 10; } this.k = k; void o;
    this.notes = []; let i = 0; while (i < m) { if (Math.abs(k[i]) > .009) { const s = Math.sign(k[i]), a = i; let sum = 0, mx = 0; while (i < m && k[i] * s > .005) { sum += k[i] * 5; mx = Math.max(mx, Math.abs(k[i])); i++; } const ang = Math.abs(sum); if (ang > .3) this.notes.push({ d: a * 5, e: i * 5, s, ang, sev: ang > 1.15 && mx > .045 ? 0 : mx > .05 ? 1 : mx > .034 ? 2 : mx > .022 ? 3 : mx > .014 ? 4 : 5 }); } i++; }
  }
  idx(d) { let a = 0, b = this.n - 1; while (b - a > 1) { const m = (a + b) >> 1; this.d[m] <= d ? a = m : b = m; } return a; }
  at(d) { d = Math.max(0, Math.min(this.len, d)); const i = this.idx(d), t = (d - this.d[i]) / (this.d[i + 1] - this.d[i] || 1), dx = this.x[i + 1] - this.x[i], dz = this.z[i + 1] - this.z[i]; return { x: this.x[i] + dx * t, z: this.z[i] + dz * t, y: this.y[i] + (this.y[i + 1] - this.y[i]) * t, w: this.w[i], yaw: Math.atan2(dx, dz) }; }
  // distance along the route nearest to a point, searching around a hint
  project(x, z, hint, span = 160) {
    let a = 0, b = this.n - 1; if (hint >= 0) { a = this.idx(Math.max(0, hint - span)); b = Math.min(this.n - 1, this.idx(Math.min(this.len, hint + span)) + 1); } let m = 1e9, r = 0;
    for (let i = a; i < b; i++) { const dx = this.x[i + 1] - this.x[i], dz = this.z[i + 1] - this.z[i]; let t = ((x - this.x[i]) * dx + (z - this.z[i]) * dz) / (dx * dx + dz * dz || 1); t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - this.x[i] - dx * t, z - this.z[i] - dz * t); if (d < m) { m = d; r = this.d[i] + t * (this.d[i + 1] - this.d[i]); } } return { s: r, off: m };
  }
  profile(mu, vmax, acc, brk) { const n = this.m, v = new Float32Array(n + 1); for (let i = 0; i <= n; i++) v[i] = Math.min(vmax, Math.sqrt(mu * 9.81 / Math.max(1e-4, Math.abs(this.k[i]))), this.at(i * 5).w < 4.6 ? vmax * .78 : vmax); for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * brk * 5)); v[0] = Math.min(v[0], 5); for (let i = 1; i <= n; i++) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * acc * Math.max(.2, 1 - (v[i - 1] / vmax) ** 2 * .85) * 5)); return v; }
}
export const NAMES = ['Mossie from Meelin', 'Bridie Boherbue', 'Dinny the Bog', 'Nora na gCaorach', 'Con Lombardstown', 'Peig Rockchapel', 'Jer Kiskeam'];
export const LEVELS = { easy: ['Sunday drivers', .42, .8], medium: ['Handy enough', .56, .92], hard: ['Pure mental', .72, 1.02] };
export class Rival { // follows the route at its own speed profile; gets shoved about by contact
  constructor(route, i, name, lvl, spec, wet) {
    const f = LEVELS[lvl], sk = 1 - i * .035; this.route = route; this.name = name; this.prof = route.profile(f[1] * sk * (1 - wet * .2) * (spec.mu / 1.0), Math.pow(spec.hp * 745 * .85 / .6, 1 / 3) * .9 * f[2] * sk, 15 * spec.hp / spec.mass * .75 + 1.2, 5); this.sk = sk; this.off = i % 2 ? -1.1 : 1.1; this.want = this.off; this.v = 0; this.kx = 0; this.kz = 0; this.steer = 0; this.done = 0; this.vx = this.vz = 0; this.wob = i * 2.1;
  }
  place(s) { this.s = s; this.pose(0); }
  nudge(dx, dz) { this.off += dx * Math.cos(this.yaw) - dz * Math.sin(this.yaw); }
  knock(vx, vz) { const f = vx * Math.sin(this.yaw) + vz * Math.cos(this.yaw); this.v = Math.max(0, this.v + f); this.kx += vx * Math.cos(this.yaw) - vz * Math.sin(this.yaw); }
  pose(dt) {
    const a = this.route.at(this.s), b = this.route.at(this.s + 7), c = this.route.at(this.s - 4), yaw = Math.atan2(b.x - c.x, b.z - c.z), nx = Math.cos(yaw), nz = -Math.sin(yaw), x = a.x + nx * this.off, z = a.z + nz * this.off; const o = C.ground(x, z, this.o || (this.o = {})), h1 = C.ground(x + Math.sin(yaw) * 1.4, z + Math.cos(yaw) * 1.4, this.q || (this.q = {})).h, h2 = C.ground(x - Math.sin(yaw) * 1.4, z - Math.cos(yaw) * 1.4, this.q).h;
    const f = dt ? Math.min(1, dt * 10) : 1; this.pitch = (this.pitch || 0) + (-Math.atan((h1 - h2) / 2.8) - (this.pitch || 0)) * f; if (dt) { this.vx = (x - this.x) / dt; this.vz = (z - this.z) / dt; } let dy = yaw - (this.yaw ?? yaw); dy = Math.atan2(Math.sin(dy), Math.cos(dy)); this.steer += (Math.max(-.5, Math.min(.5, dy / (dt || 1) * 2.7 / Math.max(this.v, 4))) - this.steer) * f; this.leanR = (this.leanR || 0) + (dy / (dt || 1) * this.v * .0125 - (this.leanR || 0)) * f * .4; this.x = x; this.z = z; this.y = o.h; this.yaw = yaw; this.dist = this.v * dt;
  }
  step(dt, others, lead) {
    const i = Math.min(this.route.m, Math.max(0, this.s / 5)), a = i | 0, tv = this.done ? 9 : (this.prof[a] + (this.prof[Math.min(this.route.m, a + 1)] - this.prof[a]) * (i - a)) * (lead > 120 ? .93 : lead < -150 ? 1.05 : 1);
    let lim = tv; const half = Math.max(.5, this.route.at(this.s).w / 2 - 1.05); this.want = Math.max(-half, Math.min(half, half * .55 + Math.sin(this.s / 90 + this.wob) * .5 + Math.max(-1, Math.min(1, this.route.k[Math.min(this.route.m, a + 3)] * 40)) * half * .7));
    for (const q of others) if (q !== this) { const g = q.s - this.s; if (g > 0 && g < 14 + this.v * .5 && Math.abs(q.off - this.off) < 2.1) { if (half > 1.5 && Math.abs(q.off) < 4) this.want = q.off > 0 ? -half : half; if (g < 5 + this.v * .18) lim = Math.min(lim, q.v * .97); } }
    this.brake = lim < this.v - 1; this.v += Math.max(-7 * dt, Math.min((this.v < 14 ? 4 : 2.6) * dt, lim - this.v)); this.off += Math.max(-1.7 * dt, Math.min(1.7 * dt, this.want - this.off)) + this.kx * dt; this.kx *= Math.exp(-dt * 3); this.off = Math.max(-half - 1.5, Math.min(half + 1.5, this.off)); this.s += this.v * dt; if (this.s > this.route.len - 4) { this.s = this.route.len - 4; this.v = 0; this.gone = true; } this.pose(dt); // finished cars pull in off the road
  }
}
// steers the player's own physics along a route: used for the menu's demo drive and for automated tests
export function autopilot(car, route, s, prof) {
  const v = car.speed, t = route.at(s + 5 + v * .42), dx = t.x + Math.cos(t.yaw) * Math.min(1.3, t.w / 4) - car.x, dz = t.z - Math.sin(t.yaw) * Math.min(1.3, t.w / 4) - car.z; let e = Math.atan2(dx, dz) - car.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); const want = prof[Math.min(route.m, Math.round((s + v * .25) / 5))], lock = .6 / (1 + v * v / 330);
  return { throttle: want > v ? Math.min(1, .3 + (want - v) * .4) : 0, brake: want < v - .8 ? Math.min(.9, (v - want) * .22) : 0, steer: Math.max(-1, Math.min(1, Math.atan2(2 * 2.67 * Math.sin(e), Math.hypot(dx, dz)) * 1.25 / lock)), hand: false, analog: true };
}
