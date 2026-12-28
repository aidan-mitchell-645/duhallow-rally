// One-off things parked in people's gardens: a Multipla that will never move again, and a red Transit.
import * as THREE from '../lib/three.module.min.js';
import { Geo, rgb, mul, canvasTex } from './geo.js';
import { parts, mk, AX, TRK, WR } from './car.js';
import { rnd } from './core.js';
const M = (x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(sx, sy, sz));
const mesh = (g, m, to, sh = true) => { const x = new THREE.Mesh(g, m); x.castShadow = sh; x.receiveShadow = true; to.add(x); return x; };
const K = rgb('#18191b'), DK = rgb('#0b0b0c'), G = rgb('#33363a'), plain = new THREE.MeshLambertMaterial({ vertexColors: true });
// paint with optional rust, moss and holes, worked out from the position on the car
function skin(color, cut, old) {
  const m = new THREE.MeshPhongMaterial({ color, specular: old ? 0x1c1c1c : 0x777777, shininess: old ? 8 : 60 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO;
float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}`)
      .replace('#include <map_fragment>', `${cut}
#include <map_fragment>
${old ? `float n=ns(vO*4.+7.)*.6+ns(vO*13.)*.28+ns(vO*41.)*.12;
float low=smoothstep(.95,.25,vO.y),r=smoothstep(.6,.68,n+low*.24);
diffuseColor.rgb=mix(diffuseColor.rgb*(.72+.3*ns(vO*vec3(9.,1.5,9.))),mix(vec3(.2,.065,.02),vec3(.4,.15,.045),ns(vO*30.)),r);
diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.09,.14,.035),smoothstep(.55,.75,ns(vO*7.+31.))*smoothstep(1.5,1.66,vO.y)*.8);` : 'diffuseColor.rgb*=.88+.12*smoothstep(.3,.9,vO.y);'}`);
  }; m.customProgramCacheKey = () => cut + old; return m;
}
const plate = t => new THREE.MeshLambertMaterial({ map: canvasTex(256, 56, (g, w, h) => { g.fillStyle = '#f0f0ea'; g.fillRect(0, 0, w, h); g.fillStyle = '#1b3f94'; g.fillRect(0, 0, 30, h); g.fillStyle = '#fff'; g.font = '700 15px Arial'; g.textAlign = 'center'; g.fillText('IRL', 15, 46); g.fillStyle = '#111'; g.font = '700 40px Arial'; g.fillText(t, 142, 43); }, false) });
const flat = (w, h, m, x, y, z, ry, to) => { const q = mesh(new THREE.PlaneGeometry(w, h), m, to, false); q.position.set(x, y, z); q.rotation.y = ry; };

// ---- the dead Multipla: bonnet up, one wheel off and up on blocks, one tyre flat, grass growing round it ----
let wreckLib = null;
function wreck() {
  const L = wreckLib ||= (() => {
    const p = parts(false), wells = 'if(abs(vO.x)>.5&&length(vec2(vO.y-.33,abs(vO.z)-1.333))<.385)discard;', bay = 'if(abs(vO.x)<.62&&vO.z>1.3&&vO.z<1.84&&vO.y>.58)discard;';
    const e = new Geo(), J = rgb('#5b5f62'), RU = rgb('#5d3018');                                      // engine bay
    e.box(0, .5, 1.56, 1.3, .06, .62, DK); e.box(0, .7, 1.27, 1.3, .44, .04, DK); e.box(0, .6, 1.86, 1.26, .2, .04, DK); for (const s of [-1, 1]) e.box(s * .635, .66, 1.56, .03, .34, .58, DK);
    e.box(-.08, .63, 1.55, .56, .22, .3, J); e.box(-.08, .755, 1.55, .5, .04, .2, K); e.box(.44, .64, 1.5, .2, .2, .26, K); e.box(.44, .75, 1.5, .18, .02, .24, rgb('#c9c5b4')); e.add(new THREE.CylinderGeometry(.09, .09, .14, 12), M(-.47, .7, 1.45), rgb('#cfd2c4')); e.add(new THREE.TorusGeometry(.13, .025, 6, 14, Math.PI), M(.17, .72, 1.6), K); e.box(0, .66, 1.8, .9, .16, .05, RU);
    e.add(new THREE.CylinderGeometry(.008, .008, .5, 5), M(-.5, .98, 1.6, 1, 1, 1, .28), J);           // bonnet stay
    for (const [x, z] of [[.62, 1.1], [-.62, -1.55]]) { const c = rgb('#a3a199'); for (let k = 0; k < 2; k++) e.box(x + k * .02, .065 + k * .13, z, .44 - k * .03, .125, .22, mul(c, 1 - k * .12)); } // blocks
    e.add(new THREE.CylinderGeometry(.13, .13, .03, 16), M(.84, .33, AX, 1, 1, 1, 0, 0, Math.PI / 2), RU); // bare hub
    e.box(.0, 1.33, -1.935, 1.32, .4, .02, rgb('#a5844f')); for (const s of [-1, 1]) { e.box(s * .62, 1.33, -1.95, .07, .46, .01, rgb('#8d9093')); e.box(0, 1.33 + s * .19, -1.95, 1.4, .06, .01, rgb('#8d9093')); } // cardboard and tape for a back window
    const b = new Geo(), q = [[-.62, .0], [.62, 0], [.56, .56], [-.56, .56]], top = q.map(([x, z]) => [x, .02 + Math.sin(z / .56 * 3.1) * .03, z]); b.face(top[3], top[2], top[1], top[0], [1, 1, 1]); b.face(...q.map(([x, z]) => [x, 0, z]), [.35, .35, .35]);
    const gr = new Geo(); for (let n = 0; n < 420; n++) { // long grass hugging the outline
      const r = k => rnd(n, k, 91), a = r(1) * 6.283, c = Math.cos(a), s = Math.sin(a), o = 1 + r(2) * .24 - .1, x = Math.sign(c) * Math.abs(c) ** .4 * 1.0 * o, z = Math.sign(s) * Math.abs(s) ** .4 * 2.12 * o, h = .14 + r(3) * .36, t = r(4) * 6.28, w = .016 + r(5) * .018, lx = (r(6) - .5) * .22, lz = (r(7) - .5) * .22, col = mul(rgb(r(8) < .25 ? '#a59a55' : '#6f9438'), .7 + r(9) * .5), dx = Math.cos(t) * w, dz = Math.sin(t) * w;
      const A = [x - dx, -.1, z - dz], B = [x + dx, -.1, z + dz], T = [x + lx, h, z + lz]; gr.tri(gr.v(...A, mul(col, .5)), gr.v(...B, mul(col, .5)), gr.v(...T, col)); gr.tri(gr.v(...B, mul(col, .5)), gr.v(...A, mul(col, .5)), gr.v(...T, col)); }
    return { p, paint: skin('#c9ae45', wells + bay, true), lid: skin('#c9ae45', '', true), bits: e.build(), bonnet: b.build(), grass: gr.build(), plate: plate('99-C-7214'), glass: new THREE.MeshPhongMaterial({ color: 0x4b5450, specular: 0x555555, shininess: 20, transparent: true, opacity: .93 }), lamp: new THREE.MeshPhongMaterial({ vertexColors: true, color: 0xb0ac98, shininess: 20 }), red: new THREE.MeshPhongMaterial({ vertexColors: true, color: 0xb08c84, shininess: 15 }) };
  })();
  const root = new THREE.Group(), hull = new THREE.Group(), p = L.p; root.add(hull); hull.position.y = -.035; hull.rotation.set(.012, 0, -.03);
  mesh(p.paint, L.paint, hull); mesh(p.dark, mk.dark, hull, false); mesh(p.lamp, L.lamp, hull, false); mesh(p.red, L.red, hull, false); mesh(p.glass, L.glass, hull, false).renderOrder = 2;
  const lid = mesh(L.bonnet, L.lid, hull); lid.position.set(0, .965, 1.3); lid.rotation.x = -1.05; flat(.52, .115, L.plate, 0, .5, -2.035, Math.PI, hull); mesh(L.bits, plain, root); mesh(L.grass, plain, root, false);
  const wh = (x, y, z, rx, ry, rz, sy = 1) => { const w = mesh(p.wheel, mk.tyre, root); w.position.set(x, y, z); w.rotation.set(rx, ry, rz, 'YXZ'); w.scale.y = sy; };
  const t = TRK + .055; wh(-t, WR - .02, AX, 0, .35, 0); wh(t, WR - .06, -AX, 0, 0, 0, .84); wh(-t, WR - .02, -AX, 0, 0, 0); wh(1.16, .27, .25, 0, .1, .32); // the fourth is leaning on the door
  return root;
}

// ---- Ford Transit, medium roof van, 2000s shape ----
const line = Q => z => { if (z <= Q[0][0]) return Q[0][1]; for (let i = 1; i < Q.length; i++) if (z <= Q[i][0]) { const t = (z - Q[i - 1][0]) / (Q[i][0] - Q[i - 1][0]); return Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * t; } return Q.at(-1)[1]; };
let vanLib = null;
function van() {
  const FZ = 1.62, RZ = -1.68, R = .335, L = vanLib ||= (() => {
    const top = line([[-2.5, 2.2], [-2.42, 2.27], [.55, 2.27], [.8, 2.2], [.95, 2.1], [1.75, 1.27], [1.85, 1.22], [2.25, 1.08], [2.38, .98], [2.45, .8]]), wid = line([[-2.5, .95], [-2.4, .985], [1.6, .985], [2.0, .95], [2.3, .86], [2.45, .74]]), bot = line([[-2.5, .4], [-2.3, .33], [2.2, .28], [2.45, .36]]), E = .2;
    const tuck = y => 1 - Math.max(0, y - 1.05) * .1, side = (y, z) => { const t = top(z), b = bot(z), v = Math.min(.999, Math.abs((y - (t + b) / 2) / ((t - b) / 2))); return wid(z) * (1 - v ** (2 / E)) ** (E / 2) * tuck(y); };
    const cap = (r, back) => { const q = r.map(i => g.v(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2], W)); for (let k = 1; k < N; k++) back ? g.tri(q[0], q[k + 1], q[k]) : g.tri(q[0], q[k], q[k + 1]); }, g = new Geo(), N = 48, zs = [-2.5, -2.49, -2.46, -2.42, -2.3, -1.8, -1.2, -.6, 0, .4, .55, .68, .8, .88, .95, 1.05, 1.25, 1.45, 1.65, 1.75, 1.8, 1.85, 1.95, 2.1, 2.25, 2.32, 2.38, 2.42, 2.45], W = [1, 1, 1]; let pr = null;
    for (const z of zs) { const t = top(z), b = bot(z), w = wid(z), r = []; for (let k = 0; k <= N; k++) { const a = k / N * 6.28319 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), y = (t + b) / 2 + Math.sign(s) * Math.abs(s) ** E * (t - b) / 2; r.push(g.v(Math.sign(c) * Math.abs(c) ** E * w * tuck(y), y, z, W)); } if (pr) for (let k = 0; k < N; k++) g.quad(pr[k], pr[k + 1], r[k + 1], r[k]); else cap(r, 1); pr = r; } cap(pr, 0);
    const gl = new Geo(), d = new Geo(), lamp = new Geo(), red = new Geo(), LM = rgb('#f4f6f2'), RD = rgb('#a8130e'), AM = rgb('#d9822b'), S = rgb('#6d0f0d');
    { const nx = 14, nz = 8, Q = []; for (let j = 0; j <= nz; j++) { const z = 1.7 - j / nz * .74, r = []; for (let i = 0; i <= nx; i++) { const u = i / nx * 2 - 1, w = wid(z) * .86, t = top(z), b = bot(z), x = u * w, y = (t + b) / 2 + (t - b) / 2 * (1 - Math.abs(x / wid(z)) ** (2 / E)) ** (E / 2); r.push(gl.v(x * tuck(y), y + .012, z + .012, W)); } Q.push(r); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) gl.quad(Q[j][i], Q[j][i + 1], Q[j + 1][i + 1], Q[j + 1][i]); }
    for (const s of [1, -1]) {
      const patch = (G2, z0, z1, y0, y1, out, col, n = 8) => { const Q = []; for (let j = 0; j <= 4; j++) { const r = []; for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n, hi = Math.min(y1, top(z) - (y1 < 1.1 ? .07 : .16)), y = y0 + (Math.max(hi, y0) - y0) * j / 4; r.push(G2.v(s * (side(y, z) + out), y, z, col)); } Q.push(r); } for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) s > 0 ? G2.quad(Q[j][i + 1], Q[j][i], Q[j + 1][i], Q[j + 1][i + 1]) : G2.quad(Q[j][i], Q[j][i + 1], Q[j + 1][i + 1], Q[j + 1][i]); };
      patch(gl, .28, 1.56, 1.24, 1.93, .012, W, 12); patch(d, 1.2, 1.225, 1.24, 1.9, .018, K, 1);
      patch(d, -2.35, -2.12, .56, .72, .014, K, 2); patch(d, -1.24, 1.18, .56, .72, .014, K, 6);                    // rubbing strip
      for (const z of [.2, 1.62, -1.06]) patch(d, z, z + .012, z > 1 ? .95 : .4, 2.0, .004, S, 1); patch(d, -2.2, -.95, 1.38, 1.4, .004, S, 5); patch(d, -2.3, -1.0, 1.17, 1.2, .012, K, 5); // door gaps and slider rail
      for (const z of [.34, .02]) d.box(s * (side(1.08, z) + .012), 1.08, z, .035, .05, .19, K);
      d.box(s * 1.09, 1.42, 1.32, .2, .3, .1, K); d.box(s * 1.09, 1.42, 1.265, .16, .25, .012, rgb('#8fa1ac')); d.box(s * .98, 1.3, 1.33, .14, .06, .07, K);
      patch(lamp, 2.16, 2.448, .74, .98, .014, LM, 6); patch(lamp, 2.06, 2.16, .74, .98, .014, AM, 2); patch(lamp, 2.25, 2.45, .72, 1.0, .006, K, 4); lamp.box(s * .6, .86, 2.452, .24, .24, .02, LM); lamp.add(new THREE.CylinderGeometry(.085, .085, .02, 16), M(s * .6, .86, 2.46, 1, 1, 1, Math.PI / 2), rgb('#cfd8dc'));
      red.box(s * .885, 1.25, -2.485, .13, .62, .07, RD); lamp.box(s * .885, 1.04, -2.525, .11, .11, .01, LM); lamp.box(s * .885, 1.3, -2.525, .11, .1, .01, AM);
      for (const z of [FZ, RZ]) { for (let k = 0; k < 18; k++) { const q = [k, k + 1].map(e => [Math.max(.2, Math.sin(e / 18 * 6.2832) * .425 + .35), Math.cos(e / 18 * 6.2832) * .425 + z]), a = [s * .6, ...q[0]], b = [s * .955, ...q[0]], c = [s * .955, ...q[1]], e = [s * .6, ...q[1]], m = [s * .6, .35, z]; d.face(a, b, c, e, DK); d.face(e, c, b, a, DK); d.face(a, e, m, m, DK); d.face(e, a, m, m, DK); } }
    }
    d.box(0, .5, 2.4, 1.72, .32, .2, G); for (const s of [1, -1]) d.box(s * .84, .5, 2.2, .24, .32, .42, G); d.box(0, .8, 2.45, .92, .17, .03, K); for (let k = 0; k < 2; k++) d.box(0, .77 + k * .07, 2.468, .88, .016, .012, rgb('#7b7f83')); d.box(0, .5, 2.505, .8, .1, .01, DK); // bumper and grille
    d.box(0, .46, -2.52, 1.86, .17, .14, G); d.box(0, 1.33, -2.502, .012, 1.66, .01, S); d.box(.1, 1.1, -2.52, .05, .2, .04, K); for (const s of [1, -1]) { for (const y of [.8, 1.95]) d.box(s * .83, y, -2.51, .14, .05, .03, K); gl.box(s * .42, 1.66, -2.5, .62, .5, .012, W); } // back doors
    for (const s of [-1, 1]) d.add(new THREE.BoxGeometry(.72, .02, .03), M(s * .36, 1.3, 1.735, 1, 1, 1, .8), K);
    const w = new Geo(); w.add(new THREE.CylinderGeometry(R, R, .21, 24).rotateZ(Math.PI / 2), M(0, 0, 0), rgb('#17181a')); for (const s of [1, -1]) { w.add(new THREE.CylinderGeometry(.215, .215, .012, 20).rotateZ(Math.PI / 2), M(s * .106, 0, 0), rgb('#9da2a6')); w.add(new THREE.CylinderGeometry(.09, .1, .03, 14).rotateZ(Math.PI / 2), M(s * .115, 0, 0), rgb('#5f6468')); for (let k = 0; k < 6; k++) w.add(new THREE.BoxGeometry(.006, .045, .045), M(s * .114, Math.sin(k * 1.047) * .155, Math.cos(k * 1.047) * .155), DK); }
    const txt = (t, st, c, wd, h) => new THREE.MeshLambertMaterial({ transparent: true, alphaTest: .3, map: canvasTex(wd, h, (q, a, b) => { if (st) { q.fillStyle = '#e8ebee'; q.beginPath(); q.ellipse(a / 2, b / 2, a / 2 - 2, b / 2 - 2, 0, 0, 7); q.fill(); q.fillStyle = '#17397f'; q.beginPath(); q.ellipse(a / 2, b / 2, a / 2 - 9, b / 2 - 9, 0, 0, 7); q.fill(); } q.fillStyle = c; q.font = st || `700 ${b * .8}px Arial`; q.textAlign = 'center'; q.textBaseline = 'middle'; q.fillText(t, a / 2, b / 2 + 2); }, false) });
    return { body: g.build(), glass: gl.build(), dark: d.build(), lamp: lamp.build(), red: red.build(), wheel: w.build(), paint: skin('#b5120f', `if(abs(vO.x)>.5&&(length(vec2(vO.y-.35,vO.z-${FZ}))<.42||length(vec2(vO.y-.35,vO.z+${-RZ}))<.42))discard;`, false), plate: plate('05-C-3186'), badge: txt('Ford', 'italic 700 40px Georgia,serif', '#fff', 160, 68), name: txt('TRANSIT', '', '#e6e8ea', 256, 56), glassM: new THREE.MeshPhongMaterial({ color: 0x141c21, specular: 0x4a585f, shininess: 120 }), redM: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 70 }) };
  })();
  const root = new THREE.Group(); mesh(L.body, L.paint, root); mesh(L.glass, L.glassM, root, false); mesh(L.dark, mk.dark, root); mesh(L.lamp, mk.lamp, root, false); mesh(L.red, L.redM, root, false);
  for (const [x, z] of [[.86, FZ], [-.86, FZ], [.86, RZ], [-.86, RZ]]) { const w = mesh(L.wheel, mk.tyre, root); w.position.set(x, R, z); if (z > 0) w.rotation.y = .22; }
  flat(.52, .115, L.plate, 0, .62, 2.512, 0, root); flat(.52, .115, L.plate, 0, .72, -2.515, Math.PI, root); flat(.24, .1, L.badge, 0, .81, 2.482, 0, root); flat(.2, .085, L.badge, .42, 1.27, -2.516, Math.PI, root); flat(.42, .09, L.name, -.42, 1.27, -2.516, Math.PI, root);
  return root;
}

// ---- Porsche 924 in light blue, bonnet up ----
let p924Lib = null;
function p924() {
  const AZ = 1.2, R = .31, L = p924Lib ||= (() => {
    const top = line([[-2.1, .72], [-2.0, .8], [-1.8, .85], [-1.2, .885], [-.6, .865], [.4, .855], [.8, .865], [1.2, .815], [1.6, .735], [1.9, .645], [2.02, .58], [2.1, .47]]), wid = line([[-2.1, .7], [-1.95, .79], [-1.5, .83], [-1.2, .842], [-.7, .812], [.5, .81], [1.2, .842], [1.6, .82], [1.9, .77], [2.03, .71], [2.1, .62]]), bot = line([[-2.1, .36], [-1.9, .27], [-1.4, .2], [1.6, .19], [2.0, .24], [2.1, .31]]), E = .34;
    const tuck = y => y > .55 ? 1 - (y - .55) * .14 : 1 - (.55 - y) * .16, mid = z => [(top(z) + bot(z)) / 2, (top(z) - bot(z)) / 2], side = (y, z) => { const [m, h] = mid(z), v = Math.min(.999, Math.abs((y - m) / h)); return wid(z) * (1 - v ** (2 / E)) ** (E / 2) * tuck(y); }, over = (x, z) => { const [m, h] = mid(z), u = Math.min(.99, Math.abs(x) / (wid(z) * .96)); return m + h * (1 - u ** (2 / E)) ** (E / 2); };
    const W = [1, 1, 1], N = 56, g = new Geo(), d = new Geo(), gl = new Geo(), lamp = new Geo(), red = new Geo(), LN = rgb('#16222c'), AM = rgb('#e07a1c'), LM = rgb('#eef0ea'), RD = rgb('#a5140e');
    const cap = (r, back) => { const q = r.map(i => g.v(g.p[i * 3], g.p[i * 3 + 1], g.p[i * 3 + 2], W)); for (let k = 1; k < N; k++) back ? g.tri(q[0], q[k + 1], q[k]) : g.tri(q[0], q[k], q[k + 1]); }; let pr = null; const zs = [-2.1, -2.08, -2.04, -2, -1.9, -1.8]; for (let z = -1.6; z < 1.75; z += .1) zs.push(z); zs.push(1.8, 1.9, 1.96, 2.02, 2.06, 2.09, 2.1);
    for (const z of zs) { const [m, h] = mid(z), r = []; for (let k = 0; k <= N; k++) { const a = k / N * 6.28319 - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), y = m + Math.sign(s) * Math.abs(s) ** E * h; r.push(g.v(Math.sign(c) * Math.abs(c) ** E * wid(z) * tuck(y), y, z, W)); } if (pr) for (let k = 0; k < N; k++) g.quad(pr[k], pr[k + 1], r[k + 1], r[k]); else cap(r, 1); pr = r; } cap(pr, 0);
    // glasshouse: outlines [y, front, rear, half width] stacked to the roof; the big glass hatch falls away behind
    const LV = [[.8, .86, -1.95, .735], [.88, .74, -1.82, .715], [1.0, .5, -1.52, .675], [1.1, .3, -1.24, .635], [1.18, .13, -.98, .59], [1.235, -.02, -.72, .52], [1.265, -.16, -.5, .4], [1.275, -.26, -.38, .2]];
    const at = (y, t, out = 0) => { let i = 1; while (i < LV.length - 1 && LV[i][0] < y) i++; const k = (y - LV[i - 1][0]) / (LV[i][0] - LV[i - 1][0]), [, f, r, w] = LV[i].map((v, m) => LV[i - 1][m] + (v - LV[i - 1][m]) * k), c = (f + r) / 2, hl = (f - r) / 2 + out, a = t * 6.28319, C = Math.cos(a), S = Math.sin(a); let z = c + Math.sign(C) * Math.abs(C) ** .3 * hl; const x = Math.sign(S) * Math.abs(S) ** .3 * (w + out); if (z > c) z -= Math.min(1, Math.abs(x) / w) ** 2 * .16 * (z - c) / hl; return [x, y + out * .6, z]; };
    const shell = (G2, y0, y1, t0, t1, out, ny, nt, c) => { const Q = []; for (let j = 0; j <= ny; j++) { const r = []; for (let i = 0; i <= nt; i++) r.push(G2.v(...at(y0 + (y1 - y0) * j / ny, t0 + (t1 - t0) * i / nt, out), c)); Q.push(r); } for (let j = 0; j < ny; j++) for (let i = 0; i < nt; i++) G2.quad(Q[j][i], Q[j][i + 1], Q[j + 1][i + 1], Q[j + 1][i]); return Q; };
    { const Q = shell(g, .8, 1.275, 0, 1, 0, 16, 80, W).at(-1), c = g.v(0, 1.277, -.32, W); for (let i = 0; i < 80; i++) g.tri(Q[i], Q[i + 1], c); }
    shell(d, .87, 1.2, -.112, .112, .008, 6, 22, K); shell(gl, .885, 1.185, -.105, .105, .014, 6, 22, W); shell(d, .86, 1.17, .385, .615, .008, 6, 22, K); shell(gl, .875, 1.155, .393, .607, .014, 6, 22, W);
    const tAt = (y, z) => { let a = .02, b = .48; for (let i = 0; i < 22; i++) { const m = (a + b) / 2; at(y, m)[2] > z ? a = m : b = m; } return (a + b) / 2; };
    const pane = (G2, y0, y1, za, zb, out, c) => { for (const s of [1, -1]) { const Q = []; for (let j = 0; j <= 5; j++) { const y = y0 + (y1 - y0) * j / 5, r = []; for (let i = 0; i <= 8; i++) { const z = za(y) + (zb(y) - za(y)) * i / 8, p = at(y, tAt(y, z), out); r.push(G2.v(p[0] * s, p[1], p[2], c)); } Q.push(r); } for (let j = 0; j < 5; j++) for (let i = 0; i < 8; i++) s > 0 ? G2.quad(Q[j][i], Q[j][i + 1], Q[j + 1][i + 1], Q[j + 1][i]) : G2.quad(Q[j][i + 1], Q[j][i], Q[j + 1][i], Q[j + 1][i + 1]); } };
    pane(d, .875, 1.2, y => .57 - (y - .875) * 1.55, y => -1.13 + (y - .875) * 1.05, .006, K); pane(gl, .895, 1.18, y => .5 - (y - .895) * 1.5, () => -.43, .013, W); pane(gl, .895, 1.17, () => -.5, y => -1.05 + (y - .895) * 1.05, .013, W);
    for (const s of [1, -1]) {
      const patch = (G2, z0, z1, y0, y1, out, col, n = 6) => { const Q = []; for (let j = 0; j <= 4; j++) { const r = []; for (let i = 0; i <= n; i++) { const z = z0 + (z1 - z0) * i / n, y = y0 + (y1 - y0) * j / 4; r.push(G2.v(s * (side(y, z) + out), y, z, col)); } Q.push(r); } for (let j = 0; j < 4; j++) for (let i = 0; i < n; i++) s > 0 ? G2.quad(Q[j][i + 1], Q[j][i], Q[j + 1][i], Q[j + 1][i + 1]) : G2.quad(Q[j][i], Q[j][i + 1], Q[j + 1][i + 1], Q[j + 1][i]); };
      patch(d, -1.98, -1.6, .555, .575, .007, K, 6); patch(d, -.8, .8, .555, .575, .007, K, 10); patch(d, 1.6, 2.0, .53, .548, .007, K, 6); patch(d, -.78, .78, .215, .33, .006, K, 8); // side strip and black sill
      for (const z of [.6, -.56]) patch(d, z, z + .011, .33, .83, .004, LN, 1); patch(d, -.47, -.3, .72, .765, .012, K, 2);                                  // door and handle
      g.box(s * .87, .955, .42, .2, .125, .085, W); d.box(s * .87, .955, .372, .17, .1, .012, rgb('#8fa1ac')); d.box(s * .76, .895, .44, .06, .05, .07, K);    // mirrors
      patch(lamp, 1.99, 2.09, .4, .49, .01, AM, 4); lamp.box(s * .555, .445, 2.095, .13, .085, .03, AM); lamp.box(s * .425, .445, 2.1, .12, .085, .03, LM);    // indicators, fogs
      patch(red, -2.08, -1.94, .62, .74, .01, RD, 4); red.box(s * .58, .68, -2.1, .24, .12, .02, RD); lamp.box(s * .42, .68, -2.1, .08, .12, .02, AM);
      { const a = [], pt = (x, z) => [s * x, over(x, z) + .004, z], st = (x0, z0, x1, z1) => { const w = .006, dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz), ox = -dz / l * w, oz = dx / l * w, n = 5; for (let i = 0; i < n; i++) { const A = [x0 + dx * i / n, z0 + dz * i / n], B = [x0 + dx * (i + 1) / n, z0 + dz * (i + 1) / n], q = [pt(A[0] + ox, A[1] + oz), pt(B[0] + ox, B[1] + oz), pt(B[0] - ox, B[1] - oz), pt(A[0] - ox, A[1] - oz)]; d.face(...q, LN); d.face(...q.reverse(), LN); } }; st(.36, 1.8, .36, 2.0); st(.62, 1.8, .6, 2.0); st(.36, 1.8, .62, 1.8); st(.36, 2.0, .6, 2.0); } // pop-up lamp lids
      for (const z of [AZ, -AZ]) for (let k = 0; k < 18; k++) { const q = [k, k + 1].map(e => [Math.max(.2, Math.sin(e / 18 * 6.2832) * .365 + .32), Math.cos(e / 18 * 6.2832) * .365 + z]), a = [s * .55, ...q[0]], b = [s * .8, ...q[0]], c = [s * .8, ...q[1]], e = [s * .55, ...q[1]], m = [s * .55, .32, z]; d.face(a, b, c, e, DK); d.face(e, c, b, a, DK); d.face(a, e, m, m, DK); d.face(e, a, m, m, DK); }
    }
    d.box(0, .445, 2.092, .72, .095, .02, K); d.box(0, .3, 2.07, .9, .06, .05, K); d.box(0, .4, -2.09, 1.2, .1, .04, K); d.box(0, .87, -1.86, 1.12, .025, .2, K); for (const s of [1, -1]) d.box(s * .6, .872, -1.76, .1, .025, .24, K); // rubber lip behind the hatch
    d.add(new THREE.CylinderGeometry(.075, .075, .012, 20), M(-.722, .93, -1.24, 1, 1, 1, 0, 0, Math.PI / 2 - .42), LN); g.add(new THREE.CylinderGeometry(.066, .066, .014, 20), M(-.724, .931, -1.24, 1, 1, 1, 0, 0, Math.PI / 2 - .42), W); // filler cap
    d.add(new THREE.CylinderGeometry(.004, .006, .42, 5), M(-.3, 1.42, -.08, 1, 1, 1, -.5, 0, .1), K); lamp.box(0, over(0, 1.9) + .004, 1.9, .045, .012, .06, rgb('#c9a13a')); // aerial, crest
    for (const s of [-1, 1]) d.box(s * .26, .895, .74, .42, .012, .018, K);
    // engine bay
    const e = new Geo(), AL = rgb('#777b7c'), BL = mul(rgb('#4d8fc6'), .55); e.box(0, .33, 1.28, 1.12, .04, .98, DK); e.box(0, .6, .79, 1.12, .5, .03, DK); e.box(0, .5, 1.775, 1.1, .3, .03, BL); for (const s of [-1, 1]) e.box(s * .555, .56, 1.28, .025, .44, .98, BL);
    e.box(.05, .56, 1.2, .3, .24, .56, AL); e.box(.05, .69, 1.2, .2, .05, .54, rgb('#2a2c2e')); for (let k = 0; k < 4; k++) e.add(new THREE.CylinderGeometry(.022, .022, .26, 8), M(-.18, .64, 1.02 + k * .12, 1, 1, 1, 0, 0, 1.1), AL); e.box(-.36, .6, 1.15, .2, .18, .34, K); e.add(new THREE.CylinderGeometry(.1, .1, .1, 14), M(.38, .66, 1.0), K); e.box(.4, .56, 1.5, .2, .2, .18, rgb('#cfcdbd')); e.add(new THREE.CylinderGeometry(.06, .06, .12, 12), M(-.42, .62, 1.5), rgb('#d8d3bf')); e.box(0, .55, 1.68, .8, .22, .05, K);
    for (const [x, z, r, ry] of [[.2, 1.45, .16, .4], [-.2, 1.4, .13, 1.2], [.3, .95, .14, 2.2]]) e.add(new THREE.TorusGeometry(r, .018, 6, 14, 3.6), M(x, .64, z, 1, 1, 1, 1.2, ry), K);
    e.add(new THREE.CylinderGeometry(.007, .007, .72, 5), M(.5, .98, 1.55, 1, 1, 1, -.06), AL);                                                          // stay
    const lid = new Geo(), under = new Geo(), n = 8, P = (i, j, o) => { const x = (i / n * 2 - 1) * (.56 - j / n * .03), z = .98 * j / n; return [x, .03 * (1 - (x / .56) ** 2) - .1 * (j / n) ** 2 - o, z]; }; { const Q = []; for (let j = 0; j <= n; j++) { const r = []; for (let i = 0; i <= n; i++) r.push(lid.v(...P(i, j, 0), W)); Q.push(r); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { lid.quad(Q[j][i], Q[j + 1][i], Q[j + 1][i + 1], Q[j][i + 1]); const f = i === 0 || i === n - 1 || j === 0 || j === n - 1 || i === 3 && j > 3; under.face(P(i, j, .015), P(i + 1, j, .015), P(i + 1, j + 1, .015), P(i, j + 1, .015), f ? BL : rgb('#26231f')); } }
    const w = new Geo(), rim = rgb('#2b2826'), hub = rgb('#1c1a19'); w.add(new THREE.CylinderGeometry(R, R, .19, 26).rotateZ(Math.PI / 2), M(0, 0, 0), rgb('#1d1c1b')); for (const s of [1, -1]) { w.add(new THREE.CylinderGeometry(.2, .2, .01, 24).rotateZ(Math.PI / 2), M(s * .096, 0, 0), hub); w.add(new THREE.TorusGeometry(.195, .012, 6, 26).rotateY(Math.PI / 2), M(s * .1, 0, 0), rgb('#4a4643')); w.add(new THREE.CylinderGeometry(.07, .085, .035, 14).rotateZ(Math.PI / 2), M(s * .108, 0, 0), rim); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; w.add(new THREE.BoxGeometry(.03, .1, .07), M(s * .106, Math.cos(a) * .125, Math.sin(a) * .125, 1, 1, 1, a), rgb('#3d3936')); } }
    const pt = new THREE.MeshLambertMaterial({ map: canvasTex(256, 56, (q, a, b) => { q.fillStyle = '#121212'; q.fillRect(0, 0, a, b); q.strokeStyle = '#c9ccce'; q.lineWidth = 3; q.strokeRect(3, 3, a - 6, b - 6); q.fillStyle = '#d6d9db'; q.font = '700 40px Arial'; q.textAlign = 'center'; q.fillText('ZV 924', a / 2, 43); }, false) }), blue = c => { const m = skin('#4a90cc', c, false); m.specular.set(0xb8cfe0); m.shininess = 45; return m; };
    return { body: g.build(), dark: d.build(), glass: gl.build(), lamp: lamp.build(), red: red.build(), bay: e.build(), lid: lid.build(), under: under.build(), wheel: w.build(), plate: pt, paint: blue(`if(abs(vO.x)>.5&&length(vec2(vO.y-.32,abs(vO.z)-${AZ}))<.36)discard;if(abs(vO.x)<.56&&vO.z>.8&&vO.z<1.77&&vO.y>.5)discard;`), lidM: blue(''), glassM: new THREE.MeshPhongMaterial({ color: 0x232b30, specular: 0xb9c6cc, shininess: 90 }), redM: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 60 }) };
  })();
  const root = new THREE.Group(); mesh(L.body, L.paint, root); mesh(L.dark, mk.dark, root, false); mesh(L.glass, L.glassM, root, false); mesh(L.lamp, mk.lamp, root, false); mesh(L.red, L.redM, root, false); mesh(L.bay, plain, root, false);
  const lid = new THREE.Group(); lid.position.set(0, .868, .79); lid.rotation.x = -.62; mesh(L.lid, L.lidM, lid); mesh(L.under, plain, lid, false); root.add(lid);
  for (const [x, z] of [[.735, AZ], [-.735, AZ], [.735, -AZ], [-.735, -AZ]]) { const w = mesh(L.wheel, mk.tyre, root); w.position.set(x, R, z); if (z > 0) w.rotation.y = -.12; }
  flat(.5, .105, L.plate, 0, .45, 2.108, 0, root); flat(.5, .105, L.plate, 0, .56, -2.112, Math.PI, root); return root;
}
// Loose gravel with moss coming through, laid over the ground
let gravelM = null;
export function gravel(cx, cz, yaw, lie) {
  gravelM ||= new THREE.MeshLambertMaterial({ transparent: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, map: canvasTex(1024, 1024, (q, w, h) => {
    q.fillStyle = '#4d4a45'; q.fillRect(0, 0, w, h); for (let n = 0; n < 42000; n++) { const v = 95 + rnd(n, 1, 71) * 120, t = rnd(n, 2, 71) * 14, r = 1.7 + rnd(n, 3, 71) ** 3 * 3.4; q.fillStyle = `rgb(${v},${v - t * .5},${v - t})`; q.beginPath(); q.ellipse(rnd(n, 4, 71) * w, rnd(n, 5, 71) * h, r, r * (.55 + rnd(n, 6, 71) * .35), rnd(n, 7, 71) * 3.1, 0, 6.3); q.fill(); }
    const im = q.getImageData(0, 0, w, h), nz = (x, y, f, s) => { const X = x / f, Y = y / f, i = Math.floor(X), j = Math.floor(Y); let u = X - i, v = Y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return (rnd(i, j, s) * (1 - u) + rnd(i + 1, j, s) * u) * (1 - v) + (rnd(i, j + 1, s) * (1 - u) + rnd(i + 1, j + 1, s) * u) * v; };
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = (y * w + x) * 4, g = im.data[k] / 200, m = Math.max(0, Math.min(1, (nz(x, y, 170, 72) * .55 + nz(x, y, 45, 73) * .27 + nz(x, y, 7, 74) * .18 - .53) * 6)) * .72, e = Math.min(x, y, w - x, h - y) / 90 + nz(x, y, 40, 75) * 1.5 - 1; for (const [c, t] of [[0, 104], [1, 124], [2, 40]]) im.data[k + c] = im.data[k + c] * (1 - m) + t * (.45 + g * .7) * m; im.data[k + 3] = Math.max(0, Math.min(1, e * 3)) * 255; } q.putImageData(im, 0, 0); }, false) });
  const g = new Geo(), n = 14, s = Math.sin(yaw), c = Math.cos(yaw), Q = []; for (let j = 0; j <= n; j++) { const r = []; for (let i = 0; i <= n; i++) { const a = (i / n - .5) * 8.5, b = (j / n - .5) * 10, x = cx + c * a + s * b, z = cz - s * a + c * b; r.push(g.v(x, lie(x, z) + .035, z, [1, 1, 1], i / n, j / n)); } Q.push(r); } for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.quad(Q[j][i], Q[j + 1][i], Q[j + 1][i + 1], Q[j][i + 1]);
  const m = new THREE.Mesh(g.build(), gravelM); m.receiveShadow = true; return m;
}
export const yardThing = kind => kind === 'van' ? van() : kind === 'p924' ? p924() : wreck();
