// The Fiat Multipla (1998 shape), modelled in code: 3.99 m long, 1.87 m wide, 1.67 m tall, wheelbase 2.67 m.
// Local axes: +z forward, +x the car's left, +y up; origin on the ground midway between the axles.
import * as THREE from '../lib/three.module.min.js';
import { Geo, rgb, canvasTex } from './geo.js';
export const WB = 2.666, AX = 1.333, TRK = .77, WR = .305;
export const PAINTS = [['Giallo', '#e8c21c'], ['Verde', '#2f8f63'], ['Azzurro', '#5f9fd0'], ['Rosso', '#c4241c'], ['Arancio', '#e0702a'], ['Blu', '#23407f'], ['Bianco', '#eeeeea'], ['Argento', '#a9aeb2']];
const lerp = (a, b, t) => a + (b - a) * t;
const curve = K => z => { if (z <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (z <= K[i][0]) { const t = (z - K[i - 1][0]) / (K[i][0] - K[i - 1][0]); return lerp(K[i - 1][1], K[i][1], t * t * (3 - 2 * t)); } return K.at(-1)[1]; };
// lower body: top line, half width and floor line along the car
const TOP = curve([[-2, .62], [-1.94, .98], [-1.8, 1.04], [1.12, 1.05], [1.2, 1.045], [1.27, .955], [1.55, .87], [1.8, .77], [1.93, .66], [2, .48]]);
const WID = curve([[-2, .7], [-1.93, .85], [-1.6, .925], [-.4, .935], [1.1, .935], [1.5, .915], [1.75, .85], [1.9, .72], [2, .5]]);
const BOT = curve([[-2, .42], [-1.85, .27], [-1.5, .22], [1.5, .2], [1.85, .24], [2, .36]]);
function body() {
  const g = new Geo(), zs = [-2, -1.985, -1.95, -1.9, -1.8, -1.6, -1.3, -.9, -.4, .2, .7, 1.05, 1.13, 1.18, 1.22, 1.26, 1.31, 1.4, 1.52, 1.64, 1.76, 1.86, 1.93, 1.975, 2], N = 28, W = [1, 1, 1]; let pr = null;
  for (const z of zs) {
    const t = TOP(z), w = WID(z), b = BOT(z), my = (t + b) / 2, hh = (t - b) / 2, r = [];
    for (let k = 0; k <= N; k++) { const a = k / N * Math.PI * 2 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), e = s > 0 ? .36 : .42, x = Math.sign(c) * Math.abs(c) ** e * w, y = my + Math.sign(s) * Math.abs(s) ** e * hh, tuck = y > .62 ? 1 - (y - .62) * .07 : 1 - (.62 - y) * .06; r.push(g.v(x * tuck, y, z, W)); }
    if (pr) for (let k = 0; k < N; k++) g.quad(pr[k], pr[k + 1], r[k + 1], r[k]); else for (let k = 1; k < N - 1; k++) g.tri(r[0], r[k], r[k + 1]);
    pr = r;
  }
  for (let k = 1; k < N - 1; k++) g.tri(pr[0], pr[k + 1], pr[k]);
  return g;
}
// cabin: rounded-rectangle outlines stacked from the belt line to the roof
const LEV = [[1.0, 1.26, -1.93, .9], [1.1, 1.17, -1.92, .895], [1.3, .92, -1.89, .855], [1.48, .67, -1.85, .81], [1.575, .5, -1.8, .775], [1.635, .33, -1.7, .7], [1.665, .02, -1.4, .5], [1.67, -.35, -1.0, .2]];
function outline(L, t) { // t 0..1 round the car, starting front centre, going to the left side
  const [, f, r, w] = L, c = (f + r) / 2, hl = (f - r) / 2, a = t * Math.PI * 2, C = Math.cos(a), S = Math.sin(a), e = .3; let z = c + Math.sign(C) * Math.abs(C) ** e * hl, x = Math.sign(S) * Math.abs(S) ** e * w;
  if (z > c) { const q = Math.min(1, Math.abs(x) / w); z -= q * q * .17 * Math.max(0, (z - c) / hl); } return [x, L[0], z];
}
const at = (y, t, out = 0) => { let i = 1; while (i < LEV.length - 1 && LEV[i][0] < y) i++; const k = (y - LEV[i - 1][0]) / (LEV[i][0] - LEV[i - 1][0]), L = LEV[i].map((v, m) => lerp(LEV[i - 1][m], v, k)); L[1] += out; L[2] -= out; L[3] += out; L[0] = y; return outline(L, t); };
function shell(y0, y1, t0, t1, out, ny, nt, g = new Geo(), c = [1, 1, 1]) { // a patch of cabin surface
  const R = []; for (let j = 0; j <= ny; j++) { const r = []; for (let i = 0; i <= nt; i++) r.push(g.v(...at(lerp(y0, y1, j / ny), lerp(t0, t1, i / nt), out), c)); R.push(r); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nt; i++) g.quad(R[j][i], R[j][i + 1], R[j + 1][i + 1], R[j + 1][i]); return g;
}
const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
// parameter t at which the outline crosses a given z on the side of the car, for level y
function tAt(y, z) { let a = .02, b = .48; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; at(y, m)[2] > z ? a = m : b = m; } return (a + b) / 2; }

const cache = {};
export function parts(race) {
  if (cache[race]) return cache[race];
  const paint = body(), dark = new Geo(), glass = new Geo(), lamp = new Geo(), red = new Geo(), K = rgb('#1b1c1e'), G = rgb('#2b2d30'), CH = rgb('#b9bdc0'), LM = rgb('#fdfdf4'), AM = rgb('#e8902a'), RD = rgb('#b3160f');
  // cabin skin, then roof
  shell(1.0, 1.55, 0, 1, 0, 6, 72, paint); const top = new Geo(); shell(1.55, 1.67, 0, 1, 0, 6, 72, top); { const c = top.v(0, 1.672, -.67, [1, 1, 1]); const n = 73, s = 6 * n; for (let i = 0; i < 72; i++) top.tri(s + i, s + i + 1, c); } const off = paint.p.length / 3; paint.p.push(...top.p); paint.c.push(...top.c); paint.u.push(...top.u); for (const i of top.i) paint.i.push(i + off);
  // windscreen, side glass (three panes a side), rear glass
  const gl = (y0, y1, za, zb) => { for (const s of [1, -1]) { const R = [], ny = 5, nx = 8; for (let j = 0; j <= ny; j++) { const y = lerp(y0, y1, j / ny), r = []; for (let i = 0; i <= nx; i++) { const z = lerp(za(y), zb(y), i / nx), p = at(y, tAt(y, z), .012); r.push(glass.v(p[0] * s, p[1], p[2], [1, 1, 1])); } R.push(r); } for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) s > 0 ? glass.quad(R[j][i], R[j][i + 1], R[j + 1][i + 1], R[j + 1][i]) : glass.quad(R[j][i + 1], R[j][i], R[j + 1][i], R[j + 1][i + 1]); } };
  shell(1.1, 1.56, -.105, .105, .013, 6, 20, glass); shell(1.14, 1.52, .5 - .1, .5 + .1, .013, 5, 14, glass);
  gl(1.07, 1.52, y => 1.0 - (y - 1.07) * 1.05, y => .06); gl(1.07, 1.53, () => -.04, () => -.98); gl(1.1, 1.52, () => -1.09, y => -1.7 + (y - 1.1) * .06);
  // the famous step under the windscreen, carrying the little high-beam lamps
  { const n = 26; let pr = null; for (let i = 0; i <= n; i++) { const t = lerp(-.125, .125, i / n), r = []; for (let k = 0; k <= 6; k++) { const a = lerp(-1.9, 1.7, k / 6), p = at(1.03, t, 0), rr = .062; r.push(paint.v(p[0] * (1 + Math.cos(a) * .02), 1.03 + Math.sin(a) * rr, p[2] + Math.cos(a) * rr, [1, 1, 1])); } if (pr) for (let k = 0; k < 6; k++) paint.quad(pr[k], r[k], r[k + 1], pr[k + 1]); pr = r; } }
  const sph = new THREE.SphereGeometry(1, 16, 12), cyl = new THREE.CylinderGeometry(1, 1, 1, 20), tor = new THREE.TorusGeometry(1, .16, 8, 22);
  for (const s of [1, -1]) {
    lamp.add(sph, M(s * .56, 1.035, 1.235, .088, .062, .085), LM); dark.add(tor, M(s * .56, 1.035, 1.262, .083, .06, .06, -.15), G);         // high beams in the step
    lamp.add(sph, M(s * .6, .635, 1.835, .15, .115, .115, 0, s * .45), LM); dark.add(tor, M(s * .602, .636, 1.872, .14, .108, .1, 0, s * .5), G); // round-cornered main lamps
    lamp.add(sph, M(s * .765, .625, 1.735, .05, .075, .11, 0, s * .8), AM);
    dark.add(sph, M(s * .55, .36, 1.905, .075, .06, .05), G); lamp.add(sph, M(s * .55, .36, 1.925, .052, .042, .045), LM);                     // fogs
    red.add(sph, M(s * .8, 1.17, -1.8, .06, .17, .085, .03, 0, s * .1), RD); red.add(sph, M(s * .8, .9, -1.88, .07, .08, .07), RD); lamp.add(sph, M(s * .79, .78, -1.92, .055, .04, .045), LM); // tall tail lamps
    paint.add(sph, M(s * 1.04, 1.15, .8, .105, .105, .06), [1, 1, 1]); dark.box(s * .95, 1.1, .82, .14, .05, .06, K); dark.box(s * 1.04, 1.155, .745, .15, .14, .02, rgb('#8fa1ac')); // mirrors
    for (const [z, l] of [[.42, 1.0], [-.68, 1.0]]) dark.box(s * .935, .62, z, .035, .085, l, G);  // rubbing strips
    dark.box(s * .9, .27, 0, .06, .1, 1.75, K);
    for (const z of [.46, -.62]) dark.box(s * .925, .93, z - .32, .03, .035, .17, G);             // handles
    for (const z of [.99, -.07, -1.12]) dark.box(s * .922, .72, z, .012, .6, .012, K);            // shut lines
    for (const z of [AX, -AX]) {                                                                // arches
      { const BK = rgb('#0b0b0c'), n = 20; for (let k = 0; k < n; k++) { const q = [k, k + 1].map(e => [Math.max(.2, Math.sin(e / n * 6.2832) * .39 + .33), Math.cos(e / n * 6.2832) * .39 + z]), a = [s * .6, ...q[0]], b = [s * .915, ...q[0]], c = [s * .915, ...q[1]], d = [s * .6, ...q[1]]; dark.face(a, b, c, d, BK); dark.face(d, c, b, a, BK); const m = [s * .6, .33, z]; dark.face(a, d, m, m, BK); dark.face(d, a, m, m, BK); } } dark.add(new THREE.TorusGeometry(.4, .032, 6, 22, Math.PI), M(s * .925, .33, z, 1, 1, 1, 0, Math.PI / 2), G);
    }
  }
  dark.box(0, .47, 1.985, 1.0, .1, .06, K); dark.box(0, .3, 1.93, 1.25, .11, .1, K); for (const y of [.455, .485]) dark.box(0, y, 2.018, .94, .008, .01, CH); // grille
  dark.add(cyl, M(0, .72, 1.905, .058, .02, .058, Math.PI / 2 - .5), CH); dark.add(cyl, M(0, .722, 1.915, .044, .02, .044, Math.PI / 2 - .5), rgb('#22407c')); // plain round badge
  dark.box(0, .5, -1.99, 1.3, .16, .07, G); dark.box(0, .3, -1.93, 1.2, .1, .1, K);
  for (const s of [-1, 1]) dark.box(s * .27, 1.115, 1.2, .5, .014, .025, K);                      // wipers
  dark.box(0, 1.28, .22, 1.3, .3, .1, rgb('#101113')); for (const x of [-.48, 0, .48]) { dark.box(x, 1.2, -.12, .36, .5, .12, rgb('#33404d')); dark.box(x, 1.2, -1.0, .36, .5, .12, rgb('#33404d')); } // three-abreast seats
  if (race) {
    for (const s of [1, -1]) dark.box(s * .5, 1.66, -1.66, .03, .12, .14, K); dark.box(0, 1.72, -1.76, 1.34, .03, .26, K); // spoiler
    dark.box(0, .3, 2.0, 1.1, .04, .08, K); for (const x of [-.4, .4]) { dark.add(cyl, M(x, .45, 2.05, .105, .09, .105, Math.PI / 2), G); lamp.add(cyl, M(x, .45, 2.1, .09, .015, .09, Math.PI / 2), LM); } // lamp pod
    dark.add(cyl, M(-.55, .24, -2.02, .05, .16, .05, Math.PI / 2), CH); for (const z of [AX, -AX]) for (const s of [1, -1]) dark.box(s * .82, .25, z - .45, .2, .2, .015, rgb('#8f1a14')); // mud flaps
  }
  const w = new Geo(), t = new THREE.CylinderGeometry(WR, WR, .19, 26).rotateZ(Math.PI / 2), rim = race ? rgb('#f2f2ee') : rgb('#b4b9bd'); w.add(t, M(0, 0, 0), rgb('#17181a'));
  for (const s of [1, -1]) { w.add(new THREE.CylinderGeometry(.2, .2, .012, 22).rotateZ(Math.PI / 2), M(s * .096, 0, 0), rgb('#303236')); for (let k = 0; k < 6; k++) w.add(new THREE.BoxGeometry(.02, .36, .055), M(s * .1, 0, 0, 1, 1, 1, k * Math.PI / 6), rim); w.add(new THREE.CylinderGeometry(.05, .05, .03, 12).rotateZ(Math.PI / 2), M(s * .1, 0, 0), rim); }
  return cache[race] = { paint: paint.build(), dark: dark.build(), glass: glass.build(), lamp: lamp.build(), red: red.build(), wheel: w.build() };
}
export const mk = {
  dark: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 25, specular: 0x333333 }), glass: new THREE.MeshPhongMaterial({ color: 0x1b2830, specular: 0xcfe2ee, shininess: 110, transparent: true, opacity: .8 }),
  tyre: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 12, specular: 0x222222 }), lamp: new THREE.MeshPhongMaterial({ vertexColors: true, emissive: 0x555550, shininess: 100 }),
};
// cut the wheel wells out of the painted body
function wells(s) { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <map_fragment>', 'if(abs(vO.x)>.5&&length(vec2(vO.y-.33,abs(vO.z)-1.333))<.385)discard;\n#include <map_fragment>'); }
const plate = canvasTex(256, 56, (g, w, h) => { g.fillStyle = '#f7f7f4'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b3f94'; g.fillRect(0, 0, 30, h); g.fillStyle = '#fff'; g.font = '700 15px Arial'; g.textAlign = 'center'; g.fillText('IRL', 15, 46); g.fillStyle = '#111'; g.font = '700 42px Arial'; g.fillText('99-C-1998', 142, 43); }, false);
const roundel = n => canvasTex(128, 128, g => { g.fillStyle = '#fff'; g.beginPath(); g.arc(64, 64, 62, 0, 7); g.fill(); g.lineWidth = 5; g.strokeStyle = '#111'; g.stroke(); g.fillStyle = '#111'; g.font = '900 84px Overpass,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(n, 64, 70); }, false);

// The scan: the driver's arm out of the window, flat palm forward, swept from side to side. Made the first time anyone does it.
let armG = null; const SCAN = 1.9; // seconds
export function makeArm() { // stands on its elbow, reaching up; act(t) poses it, t in seconds
  if (!armG) {
    const arm = new Geo(), hand = new Geo(), SK = rgb('#e3ab8c'), SL = rgb('#23407f'), CU = rgb('#f2f2ee'), rod = (g, r0, r1, l, y, c) => g.add(new THREE.CylinderGeometry(r1, r0, l, 12), M(0, y, 0), c), ball = new THREE.SphereGeometry(1, 12, 9);
    arm.add(ball, M(0, 0, 0, .062, .062, .062), SL); rod(arm, .06, .05, .2, .1, SL); arm.add(new THREE.CylinderGeometry(.053, .053, .03, 12), M(0, .2, 0), CU); rod(arm, .04, .031, .14, .27, SK); arm.add(new THREE.CylinderGeometry(.06, .068, .34, 12), M(.16, -.03, -.02, 1, 1, 1, 0, 0, Math.PI / 2 - .2), SL); // forearm, and the upper arm back in through the window
    hand.add(ball, M(0, .05, 0, .05, .06, .02), SK); hand.box(0, .065, 0, .088, .08, .026, SK); for (const [x, l] of [[-.034, .072], [-.0115, .088], [.0115, .083], [.034, .064]]) { hand.add(new THREE.CylinderGeometry(.0095, .0112, l, 8), M(x, .1 + l / 2, 0), SK); hand.add(ball, M(x, .1 + l, 0, .0095, .0095, .0095), SK); } hand.add(new THREE.CylinderGeometry(.0105, .0135, .07, 8), M(.062, .068, .002, 1, 1, 1, 0, 0, -.75), SK);
    armG = { arm: arm.build(), hand: hand.build(), m: new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }) };
  }
  const root = new THREE.Group(), wrist = new THREE.Group(), a = new THREE.Mesh(armG.arm, armG.m), h = new THREE.Mesh(armG.hand, armG.m); a.castShadow = h.castShadow = true; wrist.position.y = .335; wrist.add(h); root.add(a, wrist);
  return { root, act(t) { const up = Math.min(1, t / .22, (SCAN - t) / .22), e = up * up * (3 - 2 * up), s = Math.sin((t - .2) * 11.5) * Math.max(0, Math.min(1, (t - .15) * 6, (SCAN - .15 - t) * 6)); root.rotation.set((1 - e) * 1.5, s * .25, s * .16); wrist.rotation.set(-.12, s * .35, s * .62); root.visible = t > 0 && t < SCAN; } };
}

export function makeCar({ color = '#e8c21c', race = true, num = 6 } = {}) {
  const p = parts(race), root = new THREE.Group(), hull = new THREE.Group(); root.add(hull);
  const pm = new THREE.MeshPhongMaterial({ color, specular: 0x8a8a8a, shininess: 70 }); pm.onBeforeCompile = wells; const brake = new THREE.MeshPhongMaterial({ vertexColors: true, emissive: 0x330000, shininess: 80 });
  const add = (g, m, sh) => { const x = new THREE.Mesh(g, m); x.castShadow = !!sh; hull.add(x); return x; };
  add(p.paint, pm, true); add(p.dark, mk.dark); add(p.lamp, mk.lamp); add(p.red, brake); const gl = add(p.glass, mk.glass); gl.renderOrder = 2;
  const pl = (z, y, ry) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(.52, .115), new THREE.MeshLambertMaterial({ map: plate })); m.position.set(0, y, z); m.rotation.y = ry; hull.add(m); }; pl(2.035, .385, 0); pl(-2.035, .5, Math.PI);
  if (race) { const t = roundel(num); for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.CircleGeometry(.2, 24), new THREE.MeshLambertMaterial({ map: t, transparent: true })); m.position.set(s * .95, .8, -.6); m.rotation.y = s * Math.PI / 2; m.position.y = .82; hull.add(m); } }
  const wheels = [[TRK, AX], [-TRK, AX], [TRK, -AX], [-TRK, -AX]].map(([x, z]) => { const h = new THREE.Group(), w = new THREE.Mesh(p.wheel, mk.tyre); h.position.set(x + Math.sign(x) * .055, WR, z); w.castShadow = true; h.add(w); root.add(h); return { h, w }; });
  let arm = null, st = SCAN;
  return { root, hull, wheels, paint: pm, brake, spin: 0,
    scan(wait = 0) { if (st < SCAN) return false; st = -wait; if (!arm) { arm = makeArm(); arm.root.position.set(-1.22, 1.14, .4); arm.root.scale.setScalar(2); hull.add(arm.root); } arm.act(st); return true; }, // driven from the right, as in Ireland
    tick(dt) { if (st < SCAN) { st += dt; arm.act(st); } }, get scanning() { return st > 0 && st < SCAN ? st : 0; },
    // roll/pitch are body lean on the springs, on top of the road's own tilt
    pose(v) {
      root.position.set(v.x, v.y, v.z); root.rotation.set(v.pitch || 0, v.yaw, v.roll || 0, 'YXZ'); hull.rotation.set(v.leanP || 0, 0, v.leanR || 0); hull.position.y = v.heave || 0;
      this.spin += (v.dist || 0) / WR; wheels.forEach((w, i) => { if (i < 2) w.h.rotation.y = v.steer || 0; w.w.rotation.x = this.spin % 6.2832; }); brake.emissive.setHex(v.brake ? 0xd01008 : v.lights ? 0x5a0804 : 0x220000);
    } };
}
