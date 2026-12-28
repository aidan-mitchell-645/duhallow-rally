// Builds the landscape around the camera: terrain, roads, hedges, trees, houses, rivers, signs.
import * as THREE from '../lib/three.module.min.js';
import * as C from './core.js';
import { yardThing, gravel } from './yard.js';
import * as Tn from './towns.js';
import { Geo, rgb, mul, canvasTex } from './geo.js';
const { P, V, W, strokes, rivers, rnd, ground, cover, baseHeight } = C;
const NEAR = 512, FAR = 4096;

// ---- textures ----
const speck = (g, w, h, n, a, cols) => { for (let i = 0; i < n; i++) { g.globalAlpha = a * Math.random(); g.fillStyle = cols[i % cols.length]; const s = 1 + Math.random() * 2; g.fillRect(Math.random() * w, Math.random() * h, s, s); } g.globalAlpha = 1; };
function roadTex(cls, res) { // u across the road, v = 12 m along it
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = ['#55585b', '#595b5c', '#606161', '#686763', '#7d786c', '#85785f', '#8a857b'][cls]; g.fillRect(0, 0, w, h);
    speck(g, w, h, 9000, .35, ['#2d2e2f', '#9b9a94', '#3d3e3d', '#77756e']);
    g.globalAlpha = .13; g.fillStyle = '#1c1c1c'; for (const x of cls < 3 ? [.2, .36, .64, .8] : [.24, .76]) g.fillRect((x - .05) * w, 0, w * .1, h); g.globalAlpha = 1;
    if (cls < 3 && !res) {
      g.fillStyle = '#e9e8e0'; const lw = [.016, .02, .02][cls] * w;
      for (const y of [0, .5]) g.fillRect(w / 2 - lw / 2, y * h, lw, h * (cls === 2 ? .16 : .25));
      if (cls < 2) { g.fillStyle = '#d9aa2b'; for (const x of [cls ? .045 : .1, cls ? .955 : .9]) for (let k = 0; k < 4; k++) g.fillRect(x * w - lw / 2, k * h / 4, lw, h / 7); }
    }
    if (cls >= 3 && cls < 6 && !res) { // grass up the middle of the boreen
      const n = cls === 5 ? 5200 : cls === 4 ? 1800 : 2300, sp = cls === 5 ? .13 : .055;
      for (let i = 0; i < n; i++) { const y = Math.random() * h, x = .5 + (Math.random() + Math.random() - 1) * sp; g.globalAlpha = .55; g.fillStyle = ['#5c7a34', '#6f8a3d', '#4b662c'][i % 3]; g.fillRect(x * w, y, 3, 5); }
      for (let i = 0; i < 2600; i++) { const e = Math.random() ** 2 * .07; g.fillStyle = i % 2 ? '#5c7a34' : '#6b5f45'; g.fillRect((i % 4 < 2 ? e : 1 - e) * w, Math.random() * h, 3, 5); } g.globalAlpha = 1;
    }
    if (cls === 6) { g.fillStyle = '#5a5048'; for (let k = 0; k < 16; k++) g.fillRect(w * .2, k * h / 16, w * .6, h / 40); g.fillStyle = '#8f8a84'; for (const x of [.32, .68]) g.fillRect(x * w - 4, 0, 8, h); }
  });
}
const T = {
  road: [0, 1, 2, 3, 4, 5, 6].map(c => roadTex(c, 0)), street: roadTex(2, 1),
  grass: canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); speck(g, w, h, 16000, .5, ['#a8a8a8', '#585858', '#949494', '#666']); }, true, false),
  pave: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); speck(g, w, h, 2500, .25, ['#999', '#ccc']); g.fillStyle = '#b4b4b0'; for (const y of [0, 64]) g.fillRect(0, y, w, 2); }),
  leaf: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#7b7b7b'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const l = 70 + Math.random() * 170; g.fillStyle = `rgb(${l},${l},${l * .92})`; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, 3.4, 1.9, Math.random() * 3, 0, 7); g.fill(); } }),
  roof: canvasTex(128, 128, (g, w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, y * 16, w, 2); for (let x = 0; x < 8; x++) { g.fillStyle = `rgba(0,0,0,${Math.random() * .2})`; g.fillRect(x * 16 + (y % 2) * 8, y * 16, 15, 15); } } }),
  tin: canvasTex(64, 64, (g, w, h) => { for (let x = 0; x < w; x++) { const l = 205 + 45 * Math.sin(x / 64 * Math.PI * 16); g.fillStyle = `rgb(${l},${l},${l})`; g.fillRect(x, 0, 1, h); } }),
};
const lam = o => new THREE.MeshLambertMaterial({ vertexColors: true, ...o });
export const uniforms = { box: { value: new THREE.Vector4(0, 0, 0, 0) } };
const mats = {
  road: T.road.map((t, c) => lam({ map: t, polygonOffset: true, polygonOffsetFactor: -8 + c, polygonOffsetUnits: -24 + c * 3 })),
  street: lam({ map: T.street, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -14 }),
  verge: lam({ map: T.leaf }), path: lam({ map: T.pave }), hedge: lam({ map: T.leaf, side: THREE.DoubleSide }), wall: Tn.mats.render, trim: Tn.mats.trim, fac: Tn.mats.fac, line: Tn.mats.line, plain: lam({}), roof: lam({ map: T.roof, side: THREE.DoubleSide }), tin: lam({ map: T.tin, side: THREE.DoubleSide }),
  water: new THREE.MeshPhongMaterial({ color: 0x4a5f63, specular: 0x9fb4bf, shininess: 60, transparent: true, opacity: .93 }),
  tree: lam({ flatShading: true, map: T.leaf }), glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
};
function groundMat(map, far) {
  const m = new THREE.MeshLambertMaterial({ map });
  m.onBeforeCompile = s => {
    s.uniforms.uBox = uniforms.box; s.uniforms.uDet = { value: T.grass };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW=(modelMatrix*vec4(position,1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;uniform vec4 uBox;uniform sampler2D uDet;')
      .replace('#include <map_fragment>', (far ? 'if(vW.x>uBox.x&&vW.z>uBox.y&&vW.x<uBox.z&&vW.z<uBox.w)discard;\n' : '') + '#include <map_fragment>\nfloat dt=texture2D(uDet,vW.xz*.21).r*.55+texture2D(uDet,vW.xz*.037).r*.45;diffuseColor.rgb*=.5+dt;');
  };
  m.customProgramCacheKey = () => far ? 'far' : 'near';
  return m;
}

// ---- field colours and the ground painter (same for near and far, so the patchwork matches) ----
const FIELD = ['#6f9a3c', '#7aa443', '#648f37', '#83ab4c', '#729b45', '#5f8a3a', '#94ad58', '#6d9a42', '#6b9440', '#7f9b4b', '#88a850', '#a6ac62'];
const ROUGH = ['#7f8a4c', '#8a8b52', '#76844a', '#90895a'], MOOR = ['#7a6f4c', '#6d6a48', '#80714f', '#6b6550'];
function fieldColor(i, j, h) {
  const r = rnd(i, j, 3), L = h > 330 + r * 60 ? MOOR : h > 235 + r * 90 ? ROUGH : FIELD; return L[Math.floor(rnd(i, j, 4) * L.length)];
}
function paint(size, px, x0, z0, far) {
  return canvasTex(px, px, g => {
    const k = px / size, X = x => (x - x0) * k, Z = z => (z - z0) * k;
    g.fillStyle = '#74963f'; g.fillRect(0, 0, px, px);
    let a = 1e9, b = 1e9, c = -1e9, d = -1e9;
    for (const [x, z] of [[x0, z0], [x0 + size, z0], [x0, z0 + size], [x0 + size, z0 + size]]) { const [u, v] = C.lattice(x, z); a = Math.min(a, u); b = Math.min(b, v); c = Math.max(c, u); d = Math.max(d, v); }
    const cells = [];
    for (let i = Math.floor(a) - 1; i <= c + 1; i++) for (let j = Math.floor(b) - 1; j <= d + 1; j++) {
      const q = [C.corner(i, j), C.corner(i + 1, j), C.corner(i + 1, j + 1), C.corner(i, j + 1)];
      if (q.every(p => p[0] < x0) || q.every(p => p[0] > x0 + size) || q.every(p => p[1] < z0) || q.every(p => p[1] > z0 + size)) continue;
      const h = baseHeight((q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2); cells.push([i, j, q, h]);
      g.fillStyle = g.strokeStyle = fieldColor(i, j, h); g.lineWidth = 1; g.beginPath(); q.forEach((p, n) => n ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath(); g.fill(); g.stroke();
      if (!far && rnd(i, j, 11) < .4 && h < 235) { // mowing stripes
        g.save(); g.clip(); g.globalAlpha = .09; g.strokeStyle = '#fff'; g.lineWidth = 3 * k; const e = [q[1][0] - q[0][0], q[1][1] - q[0][1]], f = [q[3][0] - q[0][0], q[3][1] - q[0][1]];
        for (let t = -.3; t < 1.4; t += .05) { g.beginPath(); g.moveTo(X(q[0][0] + f[0] * t - e[0]), Z(q[0][1] + f[1] * t - e[1])); g.lineTo(X(q[0][0] + f[0] * t + e[0] * 2), Z(q[0][1] + f[1] * t + e[1] * 2)); g.stroke(); } g.restore();
      }
    }
    // hedges first, so forest and moor paint over them
    g.strokeStyle = '#3c5a26'; g.lineWidth = Math.max(far ? 1.1 : 1, 3 * k); g.globalAlpha = far ? .75 : .9; g.beginPath();
    for (const [i, j, q, h] of cells) if (h < 325) { if (C.hedgeRow(i, j, 0)) { g.moveTo(X(q[0][0]), Z(q[0][1])); g.lineTo(X(q[1][0]), Z(q[1][1])); } if (C.hedgeRow(i, j, 1)) { g.moveTo(X(q[0][0]), Z(q[0][1])); g.lineTo(X(q[3][0]), Z(q[3][1])); } }
    g.stroke(); g.globalAlpha = 1;
    // land cover overlay, blurred up from 16 m cells
    const n = size / C.LC + 2, t = document.createElement('canvas'); t.width = t.height = n; const tg = t.getContext('2d'), im = tg.createImageData(n, n), pal = [[0, 0, 0, 0], [47, 66, 36, 255], [118, 104, 72, 235], [74, 95, 99, 255], [134, 142, 104, 190], [96, 112, 58, 230]];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const c = pal[cover(x0 + (i - .5) * C.LC, z0 + (j - .5) * C.LC)], o = (j * n + i) * 4, v = .9 + rnd(i, j, 9) * .2; im.data[o] = c[0] * v; im.data[o + 1] = c[1] * v; im.data[o + 2] = c[2] * v; im.data[o + 3] = c[3]; }
    tg.putImageData(im, 0, 0); g.imageSmoothingEnabled = true; g.drawImage(t, -C.LC * k, -C.LC * k, n * C.LC * k, n * C.LC * k);
    const lines = (Q, i) => { g.moveTo(X(Q.x[i]), Z(Q.z[i])); g.lineTo(X(Q.x[i + 1]), Z(Q.z[i + 1])); };
    const seen = new Set(), rv = new Map(), rd = new Map();
    for (let z = z0 + 32; z < z0 + size; z += 64) for (let x = x0 + 32; x < x0 + size; x += 64) {
      const c = C.cellOf(x, z); if (c < 0) continue;
      for (let m = C.riverGrid.cnt[c]; m < C.riverGrid.cnt[c + 1]; m++) { const i = C.riverGrid.ids[m], w = rivers[C.rivOf[i]].w; (rv.get(w) || rv.set(w, new Set()).get(w)).add(i); }
      for (let m = C.roadGrid.cnt[c]; m < C.roadGrid.cnt[c + 1]; m++) { const i = C.roadGrid.ids[m], s = strokes[C.segStroke[i]].cls; (rd.get(s) || rd.set(s, new Set()).get(s)).add(i); }
      if (far) for (let m = C.bGrid.cnt[c]; m < C.bGrid.cnt[c + 1]; m++) seen.add(C.bGrid.ids[m]);
    }
    g.lineCap = 'round';
    for (const [w, S] of rv) { g.strokeStyle = '#5a5f45'; g.lineWidth = Math.max(1, (w + 5) * k); g.beginPath(); for (const i of S) lines(V, i); g.stroke(); if (far) { g.strokeStyle = '#6f8587'; g.lineWidth = Math.max(.8, w * k); g.beginPath(); for (const i of S) lines(V, i); g.stroke(); } }
    for (const [c, S] of rd) if (far || c > 3) { g.strokeStyle = far ? '#8b8b80' : '#7b7355'; g.globalAlpha = c > 3 ? .5 : .9; g.lineWidth = Math.max(c > 3 ? .5 : .8, [9, 7, 6, 4.5, 3.4, 3, 4][c] * k * 1.2); g.beginPath(); for (const i of S) lines(P, i); g.stroke(); g.globalAlpha = 1; }
    for (const i of seen) { const b = C.B[i]; g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.a); const l = Math.max(1.6, b.l * k), w = Math.max(1.6, b.w * k); g.fillStyle = b.k === 1 ? '#8f9a93' : '#dcdad2'; g.fillRect(-l / 2, -w / 2, l, w); g.restore(); }
  }, false);
}

// ---- things that get instanced ----
const lib = {};
{
  const M = (x, y, z, sx, sy, sz, ry = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(sx, sy, sz));
  let g = new Geo(); const ico = new THREE.IcosahedronGeometry(1, 0), cone = new THREE.ConeGeometry(1, 1, 6, 1, true), cyl = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true), blob = new THREE.IcosahedronGeometry(1, 1); { const q = blob.attributes.position; for (let n = 0; n < q.count; n++) { const v = new THREE.Vector3().fromBufferAttribute(q, n), e = .86 + rnd(Math.round(v.x * 50), Math.round(v.y * 50), Math.round(v.z * 50)) * .26; q.setXYZ(n, v.x * e, v.y * e, v.z * e); } }
  const shade = (s, lo, hi, dk) => { for (let n = s; n < g.p.length / 3; n++) { const t = Math.max(0, Math.min(1, (g.p[n * 3 + 1] - lo) / (hi - lo))), f = dk + (1.12 - dk) * t; for (let e = 0; e < 3; e++) g.c[n * 3 + e] *= f; } };
  g.add(cyl, M(0, 1.5, 0, .22, 3, .22), rgb('#5b4a38')); const t0 = g.p.length / 3; g.add(blob, M(0, 4.6, 0, 2.8, 2.3, 2.7), rgb('#577d36')); g.add(ico, M(.9, 6.3, .5, 1.9, 1.7, 1.8, 1), rgb('#5b8238')); g.add(ico, M(-1.2, 5.6, -.7, 1.7, 1.5, 1.7, 2), rgb('#507431')); shade(t0, 2.4, 7.4, .55); for (let n = 0; n < g.u.length; n++) g.u[n] *= n % 2 ? 2.5 : 4; lib.ash = g.build();
  g = new Geo(); g.add(cone, M(0, 4.4, 0, 1.9, 6.4, 1.9), rgb('#2f4d2a')); g.add(cone, M(0, 7.6, 0, 1.25, 5, 1.25, .5), rgb('#3a5b31')); shade(0, 1, 9, .5); for (let n = 0; n < g.u.length; n++) g.u[n] *= n % 2 ? 3 : 4; lib.spruce = g.build();
  g = new Geo(); const w = rgb('#f1efe8'), k = rgb('#25221f'); // Friesian
  g.box(0, 1.05, 0, .62, .7, .85, k); g.box(0, 1.05, .62, .6, .68, .42, w); g.box(0, 1.05, -.62, .6, .68, .42, w); g.box(0, 1.35, 1.08, .3, .34, .56, k); g.box(0, 1.28, 1.38, .26, .22, .12, w); for (const x of [-.2, .2]) for (const z of [-.68, .68]) g.box(x, .36, z, .14, .74, .14, w); lib.cow = g.build();
  g = new Geo(); g.add(new THREE.CylinderGeometry(.65, .65, 1.2, 10).rotateX(Math.PI / 2), M(0, .65, 0, 1, 1, 1), rgb('#20242a')); lib.bale = g.build();
}
const STONE = rgb('#9c968a');
const streety = (x, z) => cover(x, z) === 4 || C.CORE.some(t => Math.hypot(t.x - x, t.z - z) < (t.k === 'town' ? 480 : 260));

// ---- name boards ----
function board(lines, bg, fg, w, h, border) {
  return canvasTex(512, Math.round(512 * h / w), (g, W_, H_) => {
    g.fillStyle = bg; g.fillRect(0, 0, W_, H_); g.strokeStyle = border; g.lineWidth = 10; g.strokeRect(9, 9, W_ - 18, H_ - 18); g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach(([t, style], i) => { let s = H_ / lines.length * .62; do { g.font = `${style} ${s}px Overpass,Arial,sans-serif`; s *= .94; } while (g.measureText(t).width > W_ - 50); g.fillText(t, W_ / 2, H_ * (i + .56) / lines.length); });
  }, false);
}
function sign(group, x, y, z, yaw, w, h, tex, posts) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map: tex })); m.position.set(x, y + h / 2, z); m.rotation.y = yaw; m.userData.own = true; group.add(m);
  if (posts) { const g = new Geo(), c = rgb('#8d9092'); g.box(-w * .36, -1.2, -.06, .08, h + 2.4, .08, c); g.box(w * .36, -1.2, -.06, .08, h + 2.4, .08, c); g.box(0, 0, -.03, w, h, .03, c); const q = new THREE.Mesh(g.build(), mats.plain); m.add(q); }
}

// ---- per-chunk index ----
const bucket = new Map(), key = (i, j) => i * 4096 + j, slot = (i, j) => { const k = key(i, j); let b = bucket.get(k); if (!b) bucket.set(k, b = { road: [], riv: [], b: [], poi: [], signs: [], t: {} }); return b; };
const ci = x => Math.floor((x - C.X0) / NEAR), cj = z => Math.floor((z - C.Z0) / NEAR);
for (const [Q, L, f] of [[P, strokes, 'road'], [V, rivers, 'riv']]) L.forEach((s, k) => {
  let a = s.s, k0 = null; const last = s.s + s.n - 1;
  for (let i = s.s; i <= last; i++) { const q = i < last ? key(ci((Q.x[i] + Q.x[i + 1]) / 2), cj((Q.z[i] + Q.z[i + 1]) / 2)) : -1; if (k0 !== null && q !== k0) { slot(Math.floor(k0 / 4096), k0 % 4096)[f].push([k, a, i]); a = i; } k0 = q; }
});
C.B.forEach((b, i) => { if (!b.prop) slot(ci(b.x), cj(b.z)).b.push(i); });
for (const [k, L] of Object.entries({ parked: C.PARKED, fuel: C.TOWNS.fuel, bays: C.TOWNS.bays, lamps: C.TOWNS.lamps, zebra: C.TOWNS.zebra, post: C.TOWNS.post, totem: C.TOWNS.totem })) for (const q of L) (slot(ci(q[0]), cj(q[1])).t[k] ||= []).push(q);
for (const q of C.YARD) (slot(ci(q[1]), cj(q[2])).t.yard ||= []).push(q);
for (const p of C.TOWNS.park) for (let a = ci(Math.min(...p.map(q => q[0]))); a <= ci(Math.max(...p.map(q => q[0]))); a++) for (let b = cj(Math.min(...p.map(q => q[1]))); b <= cj(Math.max(...p.map(q => q[1]))); b++) (slot(a, b).t.park ||= []).push(p);
for (const p of W.poi) slot(ci(p.x), cj(p.z)).poi.push(p);
for (const s of W.signs) slot(ci(s[0]), cj(s[1])).signs.push(s);
for (const s of W.stn) slot(ci(s.x), cj(s.z)).poi.push({ k: 'station', ...s });

function normalAt(Q, s, i) { // unit left-hand normal of a polyline at a point
  const a = Math.max(s.s, i - 1), b = Math.min(s.s + s.n - 1, i + 1); let dx = Q.x[b] - Q.x[a], dz = Q.z[b] - Q.z[a]; const l = Math.hypot(dx, dz) || 1; return [dz / l, -dx / l];
}
const GV = rgb('#6b8f3c'), GD = rgb('#5d7a35'), KERB = rgb('#a5a39b'), KERB2 = rgb('#8b8a84'), TAR = rgb('#626464'), BALLAST = rgb('#77716a'), LEAF = ['#4a6b2b', '#557a30', '#5f7f38', '#48652c'].map(rgb), WH = [1, 1, 1];

function* buildNear(i, j) {
  const ox = C.X0 + i * NEAR, oz = C.Z0 + j * NEAR, group = new THREE.Group(); group.position.set(ox, 0, oz); const S = bucket.get(key(i, j)) || { road: [], riv: [], b: [], poi: [], signs: [], t: {} }, o = {};
  // terrain, 8 m grid
  const N = 65, st = 8, hh = new Float32Array((N + 2) * (N + 2));
  for (let z = -1; z <= N; z++) { for (let x = -1; x <= N; x++) { ground(ox + x * st, oz + z * st, o); hh[(z + 1) * (N + 2) + x + 1] = o.h - (o.edge < 5.8 ? .26 : 0); } if (z % 12 === 11) yield; }
  let g = new Geo(); g.n = [];
  const at = (x, z) => hh[(z + 1) * (N + 2) + x + 1];
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { g.v(x * st, at(x, z), z * st, WH, x / (N - 1), 1 - z / (N - 1)); const nx = at(x - 1, z) - at(x + 1, z), nz = at(x, z - 1) - at(x, z + 1), l = Math.hypot(nx, 2 * st, nz); g.n.push(nx / l, 2 * st / l, nz / l); }
  for (let z = 0; z < N - 1; z++) for (let x = 0; x < N - 1; x++) { const a = z * N + x; g.quad(a, a + N, a + N + 1, a + 1); }
  // skirt
  for (const [f, dx, dz] of [[k => [k, 0], 0, 0], [k => [N - 1 - k, N - 1], 0, 0], [k => [0, N - 1 - k], 0, 0], [k => [N - 1, k], 0, 0]]) for (let k = 0; k < N; k++) { const [x, z] = f(k), e = z * N + x; const b = g.v(x * st, at(x, z) - 12, z * st, WH, x / (N - 1), 1 - z / (N - 1)); g.n.push(0, 1, 0); if (k) g.quad(g.pe, g.pb, b, e); g.pe = e; g.pb = b; }
  yield;
  const mt = groundMat(paint(NEAR, 512, ox, oz, false), false); const terr = new THREE.Mesh(g.build(), mt); terr.receiveShadow = true; terr.userData.own = true; group.add(terr);
  yield;
  const out = { verge: new Geo(), path: new Geo(), hedge: new Geo(), wall: new Geo(), plain: new Geo(), roof: new Geo(), tin: new Geo(), trim: new Geo(), fac: new Geo(), line: new Geo(), signs: new Tn.Signs() }, road = new Map(), inst = { ash: [], spruce: [], cow: [], bale: [], parked: [], lamp: [] };
  // roads
  let cnt = 0;
  for (const [k, a, b] of S.road) {
    const s = strokes[k], hw = s.w / 2, built = streety(P.x[(a + b) >> 1], P.z[(a + b) >> 1]), rk = s.res || (built && s.cls > 2 && s.cls < 5) ? 'street' : s.cls, R = road.get(rk) || road.set(rk, new Geo()).get(rk), y = .05 - s.cls * .006, v0 = Math.floor(P.d[a] / 12); let pr = null;
    for (let q = a; q <= b; q++) {
      const [nx, nz] = normalAt(P, s, q), x = P.x[q] - ox, z = P.z[q] - oz, h = P.h[q] + y, v = P.d[q] / 12 - v0, town = s.cls < 5 && (s.res || streety(P.x[q], P.z[q])), vg = out.verge, vw = s.cls === 6 ? 2.4 : verge2(s), hy = -.02, oy = -.42;
      const L = R.v(x + nx * hw, h, z + nz * hw, WH, 0, v), r = R.v(x - nx * hw, h, z - nz * hw, WH, 1, v);
      if (town) { // kerb, pavement up to the shopfronts where they are close, and a parking lane where the street is wide
        const e = [1, -1].map(sg => { const X = P.x[q], Z = P.z[q], ux = nx * sg, uz = nz * sg; let g = 0; while (g < 9 && C.buildingDist(X + ux * (hw + g), Z + uz * (hw + g)) > .12) g += .4; const cut = ground(X + ux * (hw + .9), Z + uz * (hw + .9), o).edge < .55, lane = g > 4 && g < 9 && s.cls < 4 ? 2.35 : 0, w0 = hw + lane, w1 = g < 9 ? hw + Math.max(g + .3, 1) : hw + 1.8, F = d => [x + ux * d, z + uz * d], [ax, az] = F(hw), [bx, bz] = F(w0), [cx, cz] = F(w1), vv = v * 6;
          const gh = g < 9 && w1 > hw + 3 ? ground(X + ux * w1, Z + uz * w1, o).h + .06 : h + .1;
          return { lane, cut, k: [out.trim.v(ax, h - .02, az, TAR), out.trim.v(bx, h - .02, bz, TAR), out.path.v(bx, h - .03, bz, KERB2, 0, vv), out.path.v(bx, h + .1, bz, KERB2, .06, vv), out.path.v(bx, h + .1, bz, KERB, 0, vv), out.path.v(cx, Math.max(gh, h - .5), cz, KERB, (w1 - w0) / 2, vv), out.path.v(cx, Math.max(gh, h - .5) - .7, cz, KERB2, (w1 - w0) / 2 + .4, vv)] }; });
        if (pr?.t) [0, 1].forEach(m => { const A = pr.t[m], E = e[m], qd = (g, i, j) => m ? g.quad(A.k[i], A.k[j], E.k[j], E.k[i]) : g.quad(A.k[j], A.k[i], E.k[i], E.k[j]); if (A.cut || E.cut) return; if (A.lane || E.lane) qd(out.trim, 0, 1); qd(out.path, 2, 3); qd(out.path, 4, 5); qd(out.path, 5, 6); });
        if (pr) R.quad(pr[0], pr[1], r, L); pr = [L, r]; pr.t = e; if (++cnt % 60 === 0) yield; continue;
      }
      const e = [1, -1].map(sg => [vg.v(x + sg * nx * hw, h + hy, z + sg * nz * hw, (s.cls === 6 ? BALLAST : GV), 0, v * 4), vg.v(x + sg * nx * (hw + vw), h + oy, z + sg * nz * (hw + vw), GD, 1, v * 4)]);
      if (pr) { R.quad(pr[0], pr[1], r, L); if (s.cls < 5 && pr[2]) { vg.quad(pr[2][0][1], pr[2][0][0], e[0][0], e[0][1]); vg.quad(pr[2][1][0], pr[2][1][1], e[1][1], e[1][0]); } }
      pr = [L, r, e];
    }
    // roadside hedges
    if (s.cls < 5) {
      const off = hw + C.verge(s) + .5;
      for (const [sg, bit] of [[1, 1], [-1, 2]]) {
        let pv = null;
        for (let q = a; q < b; q++) for (let m = 0; m < (q === b - 1 ? 3 : 2); m++) {
          const t = m / 2, n0 = normalAt(P, s, q), n1 = normalAt(P, s, q + 1), nx = (n0[0] + (n1[0] - n0[0]) * t) * sg, nz = (n0[1] + (n1[1] - n0[1]) * t) * sg, x = P.x[q] + (P.x[q + 1] - P.x[q]) * t, z = P.z[q] + (P.z[q + 1] - P.z[q]) * t;
          const ok = C.roadHedgeOK(x + nx * off, z + nz * off, k, off - hw), idx = Math.min(b, q + (m > 0 ? 1 : 0)); if (m < 2) P.hedge[q] = ok ? P.hedge[q] | bit << (m * 2) : P.hedge[q] & ~(bit << (m * 2));
          pv = hedgePt(out.hedge, ok, x + nx * off - ox, P.h[q] + (P.h[q + 1] - P.h[q]) * t - .25, z + nz * off - oz, nx, nz, P.d[q] + t * 8, pv, 1);
          if (ok && rnd(Math.round(x), Math.round(z), 6) < (s.cls < 2 ? .09 : .06)) inst.ash.push([x + nx * (off + 1) - ox, P.h[q] - .3, z + nz * (off + 1) - oz, .7 + rnd(q, k, 8) * .7]);
          if (++cnt % 260 === 0) yield;
        }
      }
    }
    for (const r of s.runs) if (r.br && s.cls < 5) for (const sg of [1, -1]) for (let q = Math.max(a, r.a); q < Math.min(b, r.b); q++) { // bridge parapets
      const n0 = normalAt(P, s, q), n1 = normalAt(P, s, q + 1), e = hw + .7, A = [P.x[q] + sg * n0[0] * e - ox, P.h[q], P.z[q] + sg * n0[1] * e - oz], D = [P.x[q + 1] + sg * n1[0] * e - ox, P.h[q + 1], P.z[q + 1] + sg * n1[1] * e - oz], l = Math.hypot(D[0] - A[0], D[2] - A[2]), G2 = new Geo(); G2.box(0, .2, 0, .4, 1.8, l + .2, STONE);
      out.plain.add(G2.build(), new THREE.Matrix4().makeRotationY(Math.atan2(D[0] - A[0], D[2] - A[2])).setPosition((A[0] + D[0]) / 2, (A[1] + D[1]) / 2, (A[2] + D[2]) / 2), STONE);
    }
  }
  function verge2(s) { return C.verge(s); }
  yield;
  // field hedges, cattle, bales
  const [u, v] = C.lattice(ox + NEAR / 2, oz + NEAR / 2), Rn = 4;
  for (let a = Math.floor(u) - Rn; a <= u + Rn; a++) for (let b = Math.floor(v) - Rn; b <= v + Rn; b++) {
    const p0 = C.corner(a, b);
    for (let q = 0; q < 2; q++) {
      const p1 = q ? C.corner(a, b + 1) : C.corner(a + 1, b), mx = (p0[0] + p1[0]) / 2, mz = (p0[1] + p1[1]) / 2;
      if (ci(mx) !== i || cj(mz) !== j || !C.hedgeRow(a, b, q)) continue;
      const l = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), n = Math.ceil(l / 6), nx = (p1[1] - p0[1]) / l, nz = -(p1[0] - p0[0]) / l; let pv = null;
      for (let m = 0; m <= n; m++) { const x = p0[0] + (p1[0] - p0[0]) * m / n, z = p0[1] + (p1[1] - p0[1]) * m / n, ok = C.fieldHedgeOK(x, z); if (ok) ground(x, z, o); pv = hedgePt(out.hedge, ok, x - ox, o.h - .2, z - oz, nx, nz, m * 6, pv, 1.15); if (ok && rnd(a * 31 + m, b, 12 + q) < .16) inst.ash.push([x - ox, o.h - .2, z - oz, .7 + rnd(m, a, b) * .8]); }
      if (++cnt % 4 === 0) yield;
    }
    const cx = p0[0] + 60 * (FCS - FSN), cz = p0[1] + 60 * (FCS + FSN); if (ci(cx) !== i || cj(cz) !== j || !C.hedgeLand(cx, cz)) continue;
    const r = rnd(a, b, 20), kind = r < .2 ? 'cow' : r < .28 ? 'bale' : null; if (kind) for (let m = 0; m < 14; m++) { const x = cx + (rnd(a, b, 30 + m) - .5) * 66, z = cz + (rnd(a, b, 50 + m) - .5) * 66; ground(x, z, o); if (o.edge > 7 && o.river > 3 && C.buildingDist(x, z) > 4 && C.fieldHedgeDist(x, z) > 4) inst[kind].push([x - ox, o.h, z - oz, .95 + rnd(m, a) * .15]); }
  }
  // forests
  for (let z = 0; z < NEAR; z += 8) { for (let x = 0; x < NEAR; x += 8) { const X = ox + x + rnd(x + ox, z + oz, 1) * 7, Z = oz + z + rnd(x + ox, z + oz, 2) * 7, c = cover(X, Z); if (c === 1 || (c === 5 && rnd(x, z, 3) < .3) || (c === 0 && rnd(x + ox, z + oz, 4) < .0012)) { ground(X, Z, o); if (o.edge > 4.5 && o.river > 2 && C.buildingDist(X, Z) > 5) inst[c === 1 && rnd(ci(X), cj(Z), 77) < .85 ? 'spruce' : 'ash'].push([X - ox, o.h - .2, Z - oz, .75 + rnd(x, z, i) * .7]); } } if (z % 128 === 120) yield; }
  for (let m = 0; m < S.b.length; m++) { Tn.building(C.B[S.b[m]], S.b[m], out, ox, oz); if (m % 12 === 11) yield; }
  const t = S.t; yield;
  for (const p of t.park || []) { Tn.carpark(p, out, ox, oz, at, N, st); yield; } const lie = (x, z) => { const u = Math.max(0, Math.min(N - 1.001, x / st)), v = Math.max(0, Math.min(N - 1.001, z / st)), a = Math.floor(u), b = Math.floor(v), p = u - a, w = v - b, h0 = at(a, b), h2 = at(a + 1, b + 1); return w > p ? h0 + (at(a, b + 1) - h0) * w + (h2 - at(a, b + 1)) * p : h0 + (at(a + 1, b) - h0) * p + (h2 - at(a + 1, b)) * w; }; // height of the terrain mesh itself
  for (const q of t.bays || []) Tn.bay(q, out, ox, oz, lie); yield;
  for (const q of t.fuel || []) Tn.canopy(q, out, ox, oz); for (const q of t.totem || []) Tn.totem(q, out, ox, oz); for (const q of t.zebra || []) Tn.crossing(q, out, ox, oz); for (const q of t.post || []) Tn.postbox(q, out, ox, oz);
  for (const [x, z, yaw, n, lot] of t.parked || []) { const s = Math.sin(yaw), c = Math.cos(yaw), H = (a, b) => { const X = x + s * a + c * b, Z = z + c * a - s * b; return lot ? lie(X - ox, Z - oz) + .06 : ground(X, Z, o).h + .04; }, f = H(1.3, 0), k = H(-1.3, 0), l = H(0, .8), r = H(0, -.8); inst.parked.push([x - ox, (f + k) / 2, z - oz, .97 + rnd(n, 4) * .09, yaw, n, Math.atan2(k - f, 2.6), Math.atan2(l - r, 1.6)]); } for (const [x, z, yaw] of t.lamps || []) { ground(x, z, o); inst.lamp.push([x - ox, o.h, z - oz, 1, yaw]); }
  for (const [kind, x, z, yaw] of t.yard || []) { const s = Math.sin(yaw), c = Math.cos(yaw), H = (a, b) => ground(x + s * a + c * b, z + c * a - s * b, o).h, f = H(1.4, 0), k = H(-1.4, 0), l = H(0, .8), r = H(0, -.8), m = yardThing(kind); if (kind === 'p924') { const q = gravel(x - ox, z - oz, yaw, lie); q.userData.own = true; group.add(q); } m.position.set(x - ox, (f + k) / 2 + (kind === 'p924' ? .05 : .02), z - oz); m.rotation.set(Math.atan2(k - f, 2.8), yaw, Math.atan2(l - r, 1.6), 'YXZ'); group.add(m); }
  // rivers
  const wt = new Geo();
  for (const [k, a, b] of S.riv) { const s = rivers[k], hw = s.w / 2 + 1.6; let pr = null; for (let q = a; q <= b; q++) { const [nx, nz] = normalAt(V, s, q), x = V.x[q] - ox, z = V.z[q] - oz, y = V.h[q] - .7, L = wt.v(x + nx * hw, y, z + nz * hw, WH), r = wt.v(x - nx * hw, y, z - nz * hw, WH); if (pr) wt.quad(pr[0], pr[1], r, L); pr = [L, r]; } }
  // boards
  for (const s of S.signs) { ground(s[0], s[1], o); sign(group, s[0] - ox, o.h + 1.3, s[1] - oz, s[2] + Math.PI, 2.5, s[4] ? 1.15 : .75, board(s[4] ? [[s[4], 'italic 700'], [s[3].toUpperCase(), '900']] : [[s[3].toUpperCase(), '900']], '#fbfbf7', '#111', 2.5, s[4] ? 1.15 : .75, '#111'), true); }
  for (const p of S.poi) if (['castle', 'station'].includes(p.k)) {
    ground(p.x, p.z, o); let dx = 0, dz = 1, d = 99; // face the nearest road and step out of the building towards it
    for (const [k, a, b] of S.road) if (strokes[k].cls < 4) for (let q = a; q <= b; q++) { const e = Math.hypot(P.x[q] - p.x, P.z[q] - p.z); if (e < d) { d = e; dx = (P.x[q] - p.x) / e; dz = (P.z[q] - p.z) / e; } }
    let t = 0; while (t < 30 && C.buildingDist(p.x + dx * t, p.z + dz * t) < .15) t += .25; if (t > d - 1.5) t = Math.max(0, d - 5);
    const st = { castle: ['#6b3f1d', '#fff', '#fff'], station: ['#fff', '#14663f', '#14663f'] }[p.k], x = p.x + dx * t, z = p.z + dz * t; ground(x, z, o);
    sign(group, x - ox, o.h + 1.6, z - oz, Math.atan2(dx, dz), 4.2, .75, board([[p.n, '700']], st[0], st[1], 4.2, .75, st[2]), true);
  }
  yield;
  const put = (geo, m, cast) => { if (!geo.i.length) return; const x = new THREE.Mesh(geo.build(), m); x.receiveShadow = true; x.castShadow = !!cast; group.add(x); };
  for (const [k, R] of road) put(R, k === 'street' ? mats.street : mats.road[k]);
  yield;
  put(out.verge, mats.verge); put(out.path, mats.path); put(out.hedge, mats.hedge, true); yield; put(out.wall, mats.wall, true); put(out.plain, mats.plain, true); put(out.roof, mats.roof, true); put(out.tin, mats.tin, true); put(wt, mats.water); yield; put(out.trim, mats.trim); put(out.fac, mats.fac); put(out.line, mats.line); const sm = out.signs.mesh(); if (sm) group.add(sm); yield;
  const E3 = new THREE.Euler(), M4 = new THREE.Matrix4(), Q4 = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), a = new THREE.Vector3(), b = new THREE.Vector3();
  for (const k of ['ash', 'spruce', 'cow', 'bale']) if (inst[k].length) { const m = new THREE.InstancedMesh(lib[k], k === 'cow' || k === 'bale' ? mats.plain : mats.tree, inst[k].length); inst[k].forEach((t, n) => { M4.compose(a.set(t[0], t[1], t[2]), Q4.setFromAxisAngle(up, rnd(n, i, j) * 6.28), b.set(t[3], t[3], t[3])); m.setMatrixAt(n, M4); }); m.computeBoundingSphere(); m.castShadow = k !== 'spruce'; group.add(m); }
  for (const [k, L] of [['parked', inst.parked], ['lamp', inst.lamp], ['lampHead', inst.lamp], ['pool', inst.lamp]]) if (L.length) { const m = new THREE.InstancedMesh(Tn.lib[k], Tn.mats[Tn.INST[k]], L.length); L.forEach((t, n) => { M4.compose(a.set(t[0], t[1], t[2]), k === 'parked' ? Q4.setFromEuler(E3.set(t[6], t[4], t[7], 'YXZ')) : Q4.setFromAxisAngle(up, t[4]), b.set(t[3], t[3], t[3])); m.setMatrixAt(n, M4); if (k === 'parked') m.setColorAt(n, Tn.CARS[Math.floor(rnd(t[5], 7) * Tn.CARS.length)]); }); m.computeBoundingSphere(); m.castShadow = k === 'parked'; m.receiveShadow = k === 'parked'; group.add(m); }
  group.traverse(m => { m.updateMatrix(); m.matrixAutoUpdate = false; });
  return group;
}
const FCS = C.FC, FSN = C.FN;
function hedgePt(g, ok, x, y, z, nx, nz, d, pv, f) { // one cross-section of a hedge, joined to the previous one
  if (!ok) return null;
  const j = rnd(Math.round(x * 3), Math.round(z * 3), 1), k = rnd(Math.round(x * 3), Math.round(z * 3), 2), h = (1.15 + j * .85) * f, w = .5 + k * .3, c = LEAF[Math.floor(j * 4)], dk = mul(c, .5), u = d / 2.4;
  const r = [g.v(x - nx * (w + .15), y - .3, z - nz * (w + .15), dk, u, 0), g.v(x - nx * w, y + h * .72, z - nz * w, c, u, .7), g.v(x + (k - .5) * .2, y + h, z, mul(c, 1.25), u, 1), g.v(x + nx * w, y + h * .72, z + nz * w, c, u, 1.3), g.v(x + nx * (w + .15), y - .3, z + nz * (w + .15), dk, u, 2)];
  if (pv) for (let q = 0; q < 4; q++) g.quad(pv[q], pv[q + 1], r[q + 1], r[q]);
  return r;
}
function buildFar(i, j, px) {
  const ox = C.X0 + i * FAR, oz = C.Z0 + j * FAR, N = 65, st = FAR / 64, g = new Geo();
  for (let z = 0; z < N; z++) for (let x = 0; x < N; x++) { const X = ox + x * st, Z = oz + z * st; g.v(x * st, baseHeight(X, Z) + (cover(X, Z) === 1 ? 5 : -1.5), z * st, WH, x / 64, 1 - z / 64); }
  for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) { const a = z * N + x; g.quad(a, a + N, a + N + 1, a + 1); }
  const m = new THREE.Mesh(g.build(), groundMat(paint(FAR, px, ox, oz, true), true)); m.position.set(ox, 0, oz); m.updateMatrix(); m.matrixAutoUpdate = false; m.userData.own = true; return m;
}
const dispose = g => g.traverse(m => { if (m.isInstancedMesh) m.dispose(); else if (m.geometry) { m.geometry.dispose(); if (m.userData.own) { m.material.map?.dispose(); m.material.dispose(); } } });

export class Scenery {
  constructor(scene) {
    this.scene = scene; this.near = new Map(); this.far = new Map(); this.R = 2; this.farR = 13000; this.farPx = 1024; this.job = null; this.centers = []; this.was = 1;
    // wind turbines, at their mapped positions
    const g = new Geo(), wc = rgb('#eceeee'); g.add(new THREE.CylinderGeometry(1.2, 2.2, 80, 8), new THREE.Matrix4().makeTranslation(0, 40, 0), wc); g.box(0, 81, -1, 3, 3, 8, wc);
    const b = new Geo(); for (let k = 0; k < 3; k++) b.add(new THREE.ConeGeometry(1.5, 42, 4).scale(1, 1, .3), new THREE.Matrix4().makeRotationZ(k * Math.PI * 2 / 3).multiply(new THREE.Matrix4().makeTranslation(0, 21, 0)), wc);
    this.tower = new THREE.InstancedMesh(g.build(), mats.plain, W.turb.length); this.blades = new THREE.InstancedMesh(b.build(), mats.plain, W.turb.length); this.tower.frustumCulled = this.blades.frustumCulled = false;
    this.turb = W.turb.map(([x, z], i) => { const y = baseHeight(x, z); this.tower.setMatrixAt(i, new THREE.Matrix4().makeRotationY(.7).setPosition(x, y, z)); return [x, y + 81, z, rnd(i, 1) * 6]; }); scene.add(this.tower, this.blades);
  }
  need(x, z) { const i = ci(x), j = cj(z), l = []; for (let a = -this.R; a <= this.R; a++) for (let b = -this.R; b <= this.R; b++) l.push([a * a + b * b, i + a, j + b]); return l.sort((p, q) => p[0] - q[0]); }
  update(x, z, budget, t = 0) { return this.follow([[x, z]], budget, t); }
  // Works on missing chunks around every point for up to `budget` ms; returns how many near chunks are still missing.
  follow(pts, budget, t = 0) {
    const t0 = performance.now(), has = w => this.near.has(key(w[1], w[2])), wants = pts.map(p => this.need(p[0], p[1])); this.centers.length = pts.length;
    let miss = wants.flat().filter(w => !has(w)).sort((p, q) => p[0] - q[0]);
    do {
      if (!this.job && miss.length) { const [, i, j] = miss[0]; this.job = { k: key(i, j), it: buildNear(i, j) }; }
      if (!this.job) break;
      const r = this.job.it.next();
      if (r.done) { this.near.set(this.job.k, r.value); this.scene.add(r.value); this.job = null; miss = miss.filter(w => !has(w)); }
    } while (performance.now() - t0 < budget);
    let moved = false; // a view switches to its new surroundings only once all of them are built
    pts.forEach(([x, z], n) => {
      const c = key(ci(x), cj(z)) + this.R / 10, o = this.centers[n], keys = wants[n].map(w => key(w[1], w[2]));
      if (o?.c === c) return; if (!wants[n].every(has)) { this.centers[n] = { ...(o || { box: null, keys: new Set() }), next: new Set(keys) }; return; }
      const s = this.R * NEAR, a = C.X0 + ci(x) * NEAR, b = C.Z0 + cj(z) * NEAR; this.centers[n] = { c, keys: new Set(keys), box: [a - s + 4, b - s + 4, a + s + NEAR - 4, b + s + NEAR - 4] }; moved = true;
    });
    if (moved || pts.length !== this.was) { this.was = pts.length; for (const [k, g] of this.near) if (!this.centers.some(c => c && (c.keys.has(k) || c.next?.has(k)))) { this.scene.remove(g); dispose(g); this.near.delete(k); } }
    if (pts.length === 1) this.view(0);
    // far tiles
    const n = Math.ceil(this.farR / FAR), F = pts.map(([x, z]) => [(x - C.X0) / FAR, (z - C.Z0) / FAR]); let best = null;
    for (const [fi, fj] of F) for (let a = Math.floor(fi) - n; a <= fi + n; a++) for (let b = Math.floor(fj) - n; b <= fj + n; b++) { if (a < 0 || b < 0 || a * FAR >= (C.NX - 1) * C.CELL || b * FAR >= (C.NZ - 1) * C.CELL) continue; const d = Math.hypot(a + .5 - fi, b + .5 - fj) * FAR; if (d < this.farR && !this.far.has(key(a, b)) && (!best || d < best[0])) best = [d, a, b]; }
    this.farMissing = !!best;
    if (best && (budget > 50 || !miss.length)) { const m = buildFar(best[1], best[2], this.farPx); this.far.set(key(best[1], best[2]), m); this.scene.add(m); }
    if (this.far.size > 60) for (const [k, m] of this.far) { const a = Math.floor(k / 4096), b = k % 4096; if (F.every(([fi, fj]) => Math.hypot(a + .5 - fi, b + .5 - fj) * FAR > this.farR * 1.4)) { this.scene.remove(m); dispose(m); this.far.delete(k); } }
    const M = new THREE.Matrix4(), R = new THREE.Matrix4(); this.turb.forEach((q, i) => { M.makeRotationY(.7).setPosition(q[0] + 4 * Math.sin(.7), q[1], q[2] + 4 * Math.cos(.7)); this.blades.setMatrixAt(i, M.multiply(R.makeRotationZ(q[3] + t * 1.1))); }); this.blades.instanceMatrix.needsUpdate = true;
    return miss.length;
  }
  view(n) { const c = this.centers[n]; if (!c) return; if (c.box) uniforms.box.value.set(...c.box); const all = this.centers.length < 2; for (const [k, g] of this.near) g.visible = all || c.keys.has(k) || !!c.next?.has(k); }
}
export { mats };
