// Driving model: front-wheel-drive "bicycle" car with load-dependent tyre grip, gears, slopes and the odd jump.
import * as C from './core.js';
const G = 9.81, L = 2.666;
// torque curves in Nm against rpm; the first two follow the road car's published figures
export const SPECS = {
  petrol: { name: '1.6 petrol', hp: 103, mass: 1300, tq: [[800, 95], [2000, 125], [3000, 138], [4000, 145], [5000, 136], [5750, 128], [6500, 105]], red: 6400, gears: [3.91, 2.24, 1.52, 1.16, .92], fd: 3.73, mu: .92 },
  diesel: { name: '1.9 JTD', hp: 110, mass: 1370, tq: [[800, 95], [1500, 185], [2000, 203], [2750, 200], [4000, 193], [4600, 140], [5000, 80]], red: 4700, gears: [3.8, 2.12, 1.36, .97, .76], fd: 3.35, mu: .92 },
  race: { name: 'Duhallow Spec', hp: 210, mass: 1120, tq: [[800, 130], [2500, 205], [4000, 235], [5500, 230], [6500, 220], [7400, 180]], red: 7200, gears: [3.3, 2.15, 1.6, 1.25, 1.02], fd: 3.9, mu: 1.12 },
};
const interp = (K, x) => { if (x <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (x < K[i][0]) return K[i - 1][1] + (K[i][1] - K[i - 1][1]) * (x - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return K.at(-1)[1] * .3; };
const cl = (v, a, b) => v < a ? a : v > b ? b : v, o = {}, q = {};

export class Car {
  constructor(spec = 'race') { this.s = SPECS[spec]; this.wet = 0; this.auto = true; this.reset(0, 0, 0); }
  reset(x, z, yaw) { Object.assign(this, { x, z, yaw, vx: 0, vz: 0, r: 0, vy: 0, steer: 0, gear: 1, rpm: 900, shift: 0, pitch: 0, roll: 0, leanP: 0, leanR: 0, heave: 0, hv: 0, air: 0, slip: 0, dist: 0, brake: 0, hit: 0, surf: 'road', fwd: 0, ax: 0, ay: 0, thr: 0 }); this.y = C.ground(x, z, o).h; this.gy = this.y; this.surf = this.surface()[0]; }
  nudge(dx, dz) { this.x += dx; this.z += dz; }
  knock(vx, vz) { this.vx += vx; this.vz += vz; }
  get speed() { return Math.hypot(this.vx, this.vz); }
  surface() {
    const g = C.ground(this.x, this.z, o), c = C.cover(this.x, this.z);
    this.seg = g.seg; this.edge = g.edge; this.side = g.side; this.rd = g.d; this.hw = g.hw; this.segT = g.t;
    if (g.river < 0 && g.h < g.water) return ['water', .35, 2.6];
    const cls = g.seg >= 0 ? C.strokes[C.segStroke[g.seg]].cls : 9;
    if (g.edge < .15) return cls < 4 ? ['road', 1 - .22 * this.wet, 0] : cls === 4 ? ['lane', .86 - .14 * this.wet, .12] : ['gravel', .7 - .08 * this.wet, .3];
    if (c === 4 || C.buildingDist(this.x, this.z) < 7) return ['yard', .85 - .15 * this.wet, .15];
    if (c === 1) return ['forest', .5, 3.4];
    return c === 2 ? ['bog', .45, 2.6] : ['grass', .6 - .14 * this.wet, .75];
  }
  // inp: throttle 0..1, brake 0..1, steer -1..1 (left positive), hand bool, up/down gear presses
  step(dt, inp) {
    const s = this.s, sn = Math.sin(this.yaw), cs = Math.cos(this.yaw); let v = this.vx * sn + this.vz * cs, u = this.vx * cs - this.vz * sn; // forward, leftward
    const [sf, gr, drag] = this.surface(); this.surf = sf; const mu = s.mu * gr, spd = Math.abs(v);
    // steering: less lock at speed, quick to centre
    const lock = .6 / (1 + spd * spd / 330), want = cl(inp.steer, -1, 1) * lock, rate = (Math.abs(want) < Math.abs(this.steer) ? 3.6 : 2.3) * dt * (inp.analog ? 2 : 1); this.steer += cl(want - this.steer, -rate, rate);
    // gearbox
    let thr = inp.throttle, brk = inp.brake;
    if (this.auto) { if (this.gear > 0 && v < .6 && brk > 0 && !thr) this.gear = -1; else if (this.gear < 0) { if (thr && v > -1.5) this.gear = 1; } if (this.gear < 0) { const t = thr; thr = brk; brk = t; } }
    if (this.gear === 0) this.gear = 1;
    const ratio = (this.gear < 0 ? -3.6 : s.gears[this.gear - 1]) * s.fd, wr = v / .305 * ratio * 9.549; this.shift = Math.max(0, this.shift - dt);
    const tgt = Math.max(wr, 850 + thr * 1500 * Math.max(0, 1 - spd / 6)); this.rpm += (cl(tgt, 800, s.red * 1.05) - this.rpm) * Math.min(1, dt * 14);
    if (this.gear > 0 && !this.shift && !this.air) {
      if (this.auto) { const up = s.red * (.62 + .36 * thr), ng = this.gear < s.gears.length ? wr * s.gears[this.gear] / s.gears[this.gear - 1] : 0; if (wr > up && this.gear < s.gears.length) { this.gear++; this.shift = .22; } else if (this.gear > 1 && wr * s.gears[this.gear - 2] / s.gears[this.gear - 1] < s.red * (.45 + .33 * thr)) { this.gear--; this.shift = .14; } void ng; }
      else { if (inp.up && this.gear < s.gears.length) { this.gear++; this.shift = .22; } if (inp.down && this.gear > 1 && wr * s.gears[this.gear - 2] / s.gears[this.gear - 1] < s.red * 1.05) { this.gear--; this.shift = .14; } }
    }
    if (!this.auto && inp.down && this.gear === 1 && v < 1) this.gear = -1; if (!this.auto && inp.up && this.gear < 0) this.gear = 1;
    let drive = this.shift || wr > s.red ? 0 : interp(s.tq, this.rpm) * thr * ratio * .88 / .305; if (thr < .05 && spd > 2) drive -= Math.sign(v) * (180 + this.rpm * .06 * Math.abs(ratio) / 4);
    this.thr = thr;
    // loads
    const m = s.mass, W = m * G, tr = m * this.ax * .56 / L, Ff = cl(W * .56 - tr, W * .15, W), Fr = cl(W * .44 + tr, W * .1, W), on = this.air ? 0 : 1;
    // slopes from the ground plane under the car
    const g1 = C.ground(this.x + sn * 1.4, this.z + cs * 1.4, q).h, g2 = C.ground(this.x - sn * 1.4, this.z - cs * 1.4, q).h, g3 = C.ground(this.x + cs * .8, this.z - sn * .8, q).h, g4 = C.ground(this.x - cs * .8, this.z + sn * .8, q).h, gc = (g1 + g2 + g3 + g4) / 4;
    const sl = (g1 - g2) / 2.8, bank = (g3 - g4) / 1.6;
    // tyres
    const bias = brk * mu * 1.02, st = this.steer, dir = v > 0 ? 1 : -1; let Fxf = drive - dir * bias * Ff, Fxr = -dir * (bias * .8 * Fr + (inp.hand ? mu * Fr * .85 : 0));
    if (spd < .5 && brk) { Fxf = -v * m * 6; Fxr = 0; }
    const mf = mu * Ff, mr = mu * Fr; this.spinUp = Math.abs(Fxf) > mf; Fxf = cl(Fxf, -mf, mf); Fxr = cl(Fxr, -mr, mr);
    const den = Math.max(spd, 3), af = Math.atan2(u + 1.17 * this.r, den) - st * dir, ar = Math.atan2(u - 1.49 * this.r, den), tyre = (a, F) => { const x = a * 9.5; return -F * Math.sin(1.45 * Math.atan(x)); };
    const Fyf = tyre(af, Math.sqrt(Math.max(mf * mf - Fxf * Fxf * .8, mf * mf * .06))), Fyr = tyre(ar, Math.sqrt(Math.max(mr * mr - Fxr * Fxr * .9, mr * mr * .05)) * (inp.hand ? .5 : 1.06));
    this.slip = on * Math.max(Math.abs(af) * (spd > 4), Math.abs(ar) * (spd > 4), this.spinUp && spd < 12 ? .2 : 0, inp.hand && spd > 4 ? .3 : 0);
    const cst = Math.cos(st), sst = Math.sin(st), aero = .6 * v * spd; let ax = on * (Fxf * cst - Fyf * sst + Fxr - G * m * sl) / m - aero / m - on * (Math.sign(v) * Math.min(1, spd) * .13 + v * drag * .45), ay = on * (Fyf * cst + Fxf * sst + Fyr) / m - on * G * bank * .6;
    this.ax += (cl(ax, -12, 12) - this.ax) * Math.min(1, dt * 12); this.ay += (cl(ay, -14, 14) - this.ay) * Math.min(1, dt * 12);
    let r = this.r + on * (1.17 * (Fyf * cst + Fxf * sst) - 1.49 * Fyr) / (m * 1.75) * dt;
    v += (ax) * dt; u += ay * dt;
    if (on && spd < 5) { const k = Math.min(1, dt * 10) * (1 - spd / 5); r += (v * Math.tan(st) / L - r) * k; u += (v * Math.tan(st) / L * 1.49 - u) * k; }
    if (!on) r *= 1 - dt * .3;
    if (!thr && spd < .25 && (brk || Math.abs(sl) < .25)) { v = 0; u *= .8; r *= .8; }
    this.r = cl(r, -3, 3); this.yaw += this.r * dt; const s2 = Math.sin(this.yaw), c2 = Math.cos(this.yaw); // velocity stays put in the world while the car turns under it
    this.vx = v * sn + u * cs; this.vz = v * cs - u * sn; void s2; void c2; this.fwd = v; this.x += this.vx * dt; this.z += this.vz * dt; this.dist = v * dt; this.brake = brk > .05 || inp.hand;
    // vertical: follow the ground, or leave it over a crest
    const rate2 = cl((gc - this.gy) / dt, -30, 30); this.gy = gc;
    if (this.air) { this.vy -= G * dt; this.y += this.vy * dt; this.air += dt; if (this.y <= gc) { const hit = rate2 - this.vy; this.hv -= Math.min(3, hit * .5); this.land = hit; this.y = gc; this.vy = rate2; this.air = 0; } }
    else { const fall = this.vy - G * dt; if (rate2 < fall - .35 && this.speed > 9) { this.air = dt; this.vy = fall; this.y += this.vy * dt; } else { this.hv += cl((this.vy - rate2) * .12, -.25, .25); this.vy += (rate2 - this.vy) * Math.min(1, dt * 40); this.y = gc; } }
    const f = Math.min(1, dt * (this.air ? 1 : 16)); if (!this.air) { this.pitch += (-Math.atan(sl) - this.pitch) * f; this.roll += (Math.atan(bank) - this.roll) * f; }
    this.hv += (-this.heave * 150 - this.hv * 13) * dt; this.heave = cl(this.heave + this.hv * dt, -.12, .1);
    if (sf !== 'road' && spd > 3 && on) this.hv += (Math.random() - .5) * Math.min(spd, 18) * (sf === 'lane' || sf === 'yard' ? .012 : .035);
    this.leanP += (this.ax * -.0055 - this.leanP) * Math.min(1, dt * 7); this.leanR += (this.ay * .0125 - this.leanR) * Math.min(1, dt * 7);
    this.collide(dt);
  }
  push(nx, nz, depth, e, fr, px, pz) { // resolve against a wall with outward normal n, contact offset p
    this.x += nx * depth; this.z += nz * depth; const vn = this.vx * nx + this.vz * nz; if (vn >= 0) return; const j = -(1 + e) * vn; this.vx += nx * j; this.vz += nz * j; const tx = -nz, tz = nx, vt = this.vx * tx + this.vz * tz, f = cl(-vt, vn * fr, -vn * fr); this.vx += tx * f; this.vz += tz * f; this.r += cl((pz * nx - px * nz) * j * .32, -1.6, 1.6); this.hit = Math.max(this.hit, -vn);
  }
  collide(dt) {
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw), c = C.cellOf(this.x, this.z); if (c < 0) return;
    for (let k = C.bGrid.cnt[c]; k < C.bGrid.cnt[c + 1]; k++) { const b = C.B[C.bGrid.ids[k]]; if (Math.abs(b.x - this.x) + Math.abs(b.z - this.z) > b.l + b.w + 5) continue;
      for (const e of [1.1, -1.1]) { const px = sn * e, pz = cs * e, dx = this.x + px - b.x, dz = this.z + pz - b.z, u = dx * b.ca + dz * b.sa, v = -dx * b.sa + dz * b.ca, a = Math.abs(u) - b.l / 2, w = Math.abs(v) - b.w / 2; if (a > .93 || w > .93 || (this.edge < -.6 && a < 0 && w < 0)) continue; const su = Math.sign(u), sv = Math.sign(v); if (a > w) this.push(b.ca * su, b.sa * su, .93 - a, .25, .3, px, pz); else this.push(-b.sa * sv, b.ca * sv, .93 - w, .25, .3, px, pz); } }
    // hedges give way if you hit them hard enough
    const i = this.seg; let inH = false;
    if (i >= 0 && this.edge > 0 && this.edge < 6) { const s = C.strokes[C.segStroke[i]], off = C.verge(s) + .5, bit = this.side > 0 ? 1 : 2, h = C.P.hedge[i]; if (h & (this.segT < .5 ? bit : bit << 2)) { const pen = this.edge + .75 - off + .45; if (pen > 0 && this.edge < off + .7) { inH = true; const dx = C.P.x[i + 1] - C.P.x[i], dz = C.P.z[i + 1] - C.P.z[i], l = Math.hypot(dx, dz) || 1, nx = -dz / l * this.side, nz = dx / l * this.side; const f = Math.min(pen, 1) * 26 * dt; this.vx += nx * f; this.vz += nz * f; } } }
    if (!inH && this.edge > 4 && this.surf === 'grass' && C.fieldHedgeDist(this.x, this.z) < .9 && C.fieldHedgeOK(this.x, this.z)) inH = true;
    if (inH) { const k = Math.exp(-dt * 1.5); this.vx *= k; this.vz *= k; this.hv += (Math.random() - .5) * .3; } this.inHedge = inH;
  }
}
// car against car: two circles each, equal masses
export function bump(a, b, mb = 1) {
  if (Math.abs(a.x - b.x) + Math.abs(a.z - b.z) > 7 || Math.abs(a.y - b.y) > 2) return 0; let hit = 0;
  for (const e of [1, -1]) for (const f of [1, -1]) { const dx = a.x + Math.sin(a.yaw) * e - b.x - Math.sin(b.yaw) * f, dz = a.z + Math.cos(a.yaw) * e - b.z - Math.cos(b.yaw) * f, d = Math.hypot(dx, dz); if (d < 1.86 && d > .01) { const nx = dx / d, nz = dz / d, p = (1.86 - d) * .5; a.x += nx * p; a.z += nz * p; if (b.nudge) b.nudge(-nx * p * mb, -nz * p * mb); const vn = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (vn < 0) { a.vx -= nx * vn * .62; a.vz -= nz * vn * .62; if (b.knock) b.knock(nx * vn * .6, nz * vn * .6); hit = Math.max(hit, -vn); } } }
  return hit;
}
