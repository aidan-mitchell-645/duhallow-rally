// World data: decoding plus the ground, road, river and building queries that everything else uses.
// 1 unit = 1 metre, x = east, z = south, y = height above sea level.
import W from '../data/world.js';
import TOWNS from '../data/towns.js';
export { W, TOWNS };
export const CORE = [...W.poi.filter(p => p.k === 'town' || p.k === 'village'), ...TOWNS.zones.map(([x, z, n]) => ({ k: 'village', x, z, n }))]; // places with streets
export const { X0, Z0, NX, NZ, CELL, LC, LW, LH } = W.meta;

function ints(b64) {
  const s = atob(b64), n = s.length;
  let i = 0;
  return () => {
    let v = 0, m = 1, b;
    do { b = s.charCodeAt(i++); v += (b & 127) * m; m *= 128; } while (b > 127 && i < n);
    return v % 2 ? -(v + 1) / 2 : v / 2;
  };
}

// ---- elevation ----
export const H = new Float32Array(NX * NZ);
{
  const r = ints(W.H), prev = new Int32Array(NX);
  let c0 = 0;
  for (let z = 0; z < NZ; z++) {
    c0 += r(); let h = c0; H[z * NX] = h / 5;
    for (let x = 1; x < NX; x++) { prev[x] += r(); h += prev[x]; H[z * NX + x] = h / 5; }
  }
}
export function baseHeight(x, z) {
  let u = (x - X0) / CELL, v = (z - Z0) / CELL;
  u = u < 0 ? 0 : u > NX - 1.001 ? NX - 1.001 : u; v = v < 0 ? 0 : v > NZ - 1.001 ? NZ - 1.001 : v;
  const i = u | 0, j = v | 0, k = j * NX + i; u -= i; v -= j;
  return (H[k] * (1 - u) + H[k + 1] * u) * (1 - v) + (H[k + NX] * (1 - u) + H[k + NX + 1] * u) * v;
}

// ---- land cover: 0 farmland 1 forest 2 heath/bog 3 water 4 built-up 5 scrub ----
const lc = new Uint8Array(LW * LH);
{ const r = ints(W.LC); let i = 0; while (i < lc.length) { const v = r(), n = r(); lc.fill(v, i, i + n); i += n; } }
export function cover(x, z) {
  const i = Math.floor((x - X0) / LC), j = Math.floor((z - Z0) / LC);
  return i < 0 || j < 0 || i >= LW || j >= LH ? 0 : lc[j * LW + i];
}

// ---- roads, rail and rivers: flat point arrays, one entry per "stroke" ----
// cls: 0 national 1 regional 2 local 3 minor 4 lane 5 track 6 railway
export const strokes = [];
export const rivers = [];
function points(total) { return { x: new Float64Array(total), z: new Float64Array(total), h: new Float32Array(total), d: new Float32Array(total), hedge: new Uint8Array(total) }; }
export let P, V;
{
  const tmp = { x: [], z: [], h: [] };
  const readPts = (r, n, l) => { for (let i = 0; i < n; i++) { l[0] += r(); l[1] += r(); l[2] += r(); tmp.x.push(l[0] / 10); tmp.z.push(l[1] / 10); tmp.h.push(l[2] / 20); } };
  let r = ints(W.R), l = [0, 0, 0];
  for (let k = 0; k < W.nR; k++) {
    const n = r(), cls = r(), w = r() / 10, ref = W.names[r()], res = r(), s = tmp.x.length;
    readPts(r, n, l);
    const runs = []; let at = s;
    for (let m = r(); m > 0; m--) { const name = W.names[r()], br = r(), c = r(); runs.push({ a: at, b: at + c, name, br }); at += c; }
    strokes.push({ s, n, cls, w, ref, res, runs });
  }
  r = ints(W.RL); l = [0, 0, 0];
  for (let k = 0; k < W.nRL; k++) { const n = r(), w = r() / 10, name = W.names[r()], s = tmp.x.length; readPts(r, n, l); strokes.push({ s, n, cls: 6, w, ref: '', res: 0, runs: [{ a: s, b: s + n - 1, name, br: 0 }] }); }
  const pack = () => {
    const o = points(tmp.x.length); o.x.set(tmp.x); o.z.set(tmp.z); o.h.set(tmp.h); tmp.x.length = tmp.z.length = tmp.h.length = 0; return o;
  };
  P = pack();
  r = ints(W.RV); l = [0, 0, 0];
  for (let k = 0; k < W.nRV; k++) { const n = r(), w = r() / 10, name = W.names[r()], s = tmp.x.length; readPts(r, n, l); rivers.push({ s, n, w, name }); }
  V = pack();
  for (const [Q, L] of [[P, strokes], [V, rivers]]) for (const s of L) for (let i = s.s + 1; i < s.s + s.n; i++) Q.d[i] = Q.d[i - 1] + Math.hypot(Q.x[i] - Q.x[i - 1], Q.z[i] - Q.z[i - 1]);
}
export function roadName(si, pi) {
  const s = strokes[si]; let nm = '';
  for (const r of s.runs) if (pi >= r.a && pi < r.b) nm = r.name;
  return s.ref && nm ? s.ref + ' ' + nm : s.ref || nm || ['National road', 'Regional road', 'Local road', s.res ? 'Street' : 'Boreen', 'Lane', 'Farm track', 'Railway line'][s.cls];
}

// ---- spatial hash (64 m cells, compressed rows) ----
const HC = 64, GW = Math.ceil((NX - 1) * CELL / HC), GH = Math.ceil((NZ - 1) * CELL / HC);
function grid(items) { // items(cb): cb(id, minx, minz, maxx, maxz)
  const cnt = new Uint32Array(GW * GH + 1);
  const each = f => items((id, a, b, c, d) => {
    const i0 = Math.max(0, Math.floor((a - X0) / HC)), i1 = Math.min(GW - 1, Math.floor((c - X0) / HC)), j0 = Math.max(0, Math.floor((b - Z0) / HC)), j1 = Math.min(GH - 1, Math.floor((d - Z0) / HC));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) f(j * GW + i, id);
  });
  each(c => cnt[c + 1]++);
  for (let i = 0; i < GW * GH; i++) cnt[i + 1] += cnt[i];
  const at = cnt.slice(), ids = new Uint32Array(cnt[GW * GH]);
  each((c, id) => { ids[at[c]++] = id; });
  return { cnt, ids };
}
export function cellOf(x, z) {
  const i = Math.floor((x - X0) / HC), j = Math.floor((z - Z0) / HC);
  return i < 0 || j < 0 || i >= GW || j >= GH ? -1 : j * GW + i;
}
const segStroke = new Uint32Array(P.x.length), rivOf = new Uint32Array(V.x.length);
const segItems = (Q, L, own, m) => cb => L.forEach((s, k) => {
  for (let i = s.s; i < s.s + s.n; i++) { own[i] = k; if (i < s.s + s.n - 1) { const e = m + s.w / 2; cb(i, Math.min(Q.x[i], Q.x[i + 1]) - e, Math.min(Q.z[i], Q.z[i + 1]) - e, Math.max(Q.x[i], Q.x[i + 1]) + e, Math.max(Q.z[i], Q.z[i + 1]) + e); } }
});
export const roadGrid = grid(segItems(P, strokes, segStroke, 17));
export const riverGrid = grid(segItems(V, rivers, rivOf, 13));
export { segStroke, rivOf };

const smooth = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
export const FLAT = 5, BLEND = 11;
// Ground under a point. Fills `o` with h, road info (seg, d = distance from centre line, side, hw) and river distance.
export function ground(x, z, o = {}) {
  let h = baseHeight(x, z);
  o.seg = -1; o.d = 1e9; o.hw = 0; o.t = 0; o.side = 0; o.river = 1e9; o.water = -1e9; o.edge = 1e9;
  const c = cellOf(x, z);
  if (c < 0) { o.h = h; return o; }
  for (let k = riverGrid.cnt[c]; k < riverGrid.cnt[c + 1]; k++) {
    const i = riverGrid.ids[k], ax = V.x[i], az = V.z[i], dx = V.x[i + 1] - ax, dz = V.z[i + 1] - az;
    let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const d = Math.hypot(x - ax - dx * t, z - az - dz * t) - rivers[rivOf[i]].w / 2;
    if (d < 11) {
      const rh = V.h[i] + (V.h[i + 1] - V.h[i]) * t, w = 1 - smooth((d - 1) / 9), bed = rh - 2.2;
      if (h > bed) h += (bed - h) * w;
      if (d < o.river) { o.river = d; o.water = rh - .7; }
    }
  }
  let sw = 0, sh = 0, mw = 0;
  for (let k = roadGrid.cnt[c]; k < roadGrid.cnt[c + 1]; k++) {
    const i = roadGrid.ids[k], ax = P.x[i], az = P.z[i], dx = P.x[i + 1] - ax, dz = P.z[i + 1] - az;
    let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const s = strokes[segStroke[i]], hw = s.w / 2, d = Math.hypot(x - ax - dx * t, z - az - dz * t);
    if (d > hw + FLAT + BLEND) continue;
    const w = 1 - smooth((d - hw - FLAT) / BLEND);
    if (w <= 0) continue;
    const q = 1 / (d * d + .3), g = w * q * q * (s.cls === 6 ? 1e-3 : s.cls > 3 ? .3 : 1);
    sw += g; sh += g * (P.h[i] + (P.h[i + 1] - P.h[i]) * t);
    if (w > mw) mw = w;
    const e = d - hw + (s.cls === 6 ? 3 : 0);
    if (e < o.edge) { o.edge = e; o.d = d; o.seg = i; o.hw = hw; o.t = t; o.side = (x - ax) * dz - (z - az) * dx > 0 ? 1 : -1; }
  }
  if (mw > 0) h += (sh / sw - h) * mw;
  o.h = h;
  return o;
}

// ---- buildings: oriented boxes ----
export const B = []; // x,z,l,w,a,kind(0 house 1 shed 2 church),levels
{ const r = ints(W.B); let x = 0, z = 0; for (let k = 0; k < W.meta.nBuild; k++) { x += r(); z += r(); const l = r() / 10, w = r() / 10, a = r() / 100, kl = r(); B.push({ x: x / 10, z: z / 10, l, w, a, ca: Math.cos(a), sa: Math.sin(a), k: kl & 3, lv: kl >> 2 }); } }
for (const [x, z, l, w, a, k, lv] of TOWNS.extra) B.push({ x, z, l, w, a, ca: Math.cos(a), sa: Math.sin(a), k, lv });
TOWNS.shops.forEach(([i, s, u, k, n]) => (B[i].shops ||= []).push({ s, u, k, n }));
// solid things that are not buildings: parked cars, pumps and canopy posts (yaw 0 = +z; box length runs along the yaw)
export const PROPS = [];
const prop = (x, z, yaw, l, w) => { const a = Math.PI / 2 - yaw; PROPS.push({ x, z, l, w, a, ca: Math.cos(a), sa: Math.sin(a), k: 0, lv: 0, prop: true }); };
export const PARKED = [...TOWNS.bays.filter((b, i) => rnd(i, 3, 61) < .42).map(b => [...b, 1]), ...TOWNS.street].map(([x, z, yaw, lot], i) => [x, z, yaw + (rnd(i, 1, 62) - .5) * .08, i, lot]);
for (const [x, z, yaw] of PARKED) prop(x, z, yaw, 4.1, 1.75);
for (const [x, z, yaw, l, w] of TOWNS.fuel) for (const u of l > 8 ? [-1, 1] : [0]) prop(x + Math.sin(yaw) * u * l * .27, z + Math.cos(yaw) * u * l * .27, yaw, 2.6, .9);
// in gardens at Shronebeha, outside Banteer, and on the Dromahane road: kind, x, z, yaw, length, width
export const YARD = [['wreck', 5413, 7531.2, .95, 4.1, 2], ['van', 5422.5, 7521, .3, 5.1, 2], ['p924', 18646.5, 8808.5, -.62, 4.2, 1.7]];
for (const [, x, z, yaw, l, w] of YARD) prop(x, z, yaw, l, w);
B.push(...PROPS);
export const bGrid = grid(cb => B.forEach((b, i) => { const r = Math.hypot(b.l, b.w) / 2 + 13; cb(i, b.x - r, b.z - r, b.x + r, b.z + r); }));
// distance from a point to the nearest building wall (0 inside), looking up to 13 m
export function buildingDist(x, z) {
  const c = cellOf(x, z); let m = 99; if (c < 0) return m;
  for (let k = bGrid.cnt[c]; k < bGrid.cnt[c + 1]; k++) {
    const b = B[bGrid.ids[k]]; if (b.prop) continue; const dx = x - b.x, dz = z - b.z, u = Math.abs(dx * b.ca + dz * b.sa) - b.l / 2, v = Math.abs(-dx * b.sa + dz * b.ca) - b.w / 2;
    const d = Math.hypot(Math.max(u, 0), Math.max(v, 0)); if (d < m) m = d;
  }
  return m;
}

// ---- fields: OSM has no field boundaries here, so the patchwork is generated (deterministically) ----
export function rnd(i, j, s = 0) {
  let h = (i * 374761393 + j * 668265263 + s * 974634821) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296;
}
export const FS = 128, FC = Math.cos(.46), FN = Math.sin(.46);
export function corner(i, j) {
  const u = (i + (rnd(i, j, 1) - .5) * .56) * FS, v = (j + (rnd(i, j, 2) - .5) * .56) * FS; return [u * FC - v * FN, u * FN + v * FC];
}
export const lattice = (x, z) => [(x * FC + z * FN) / FS, (-x * FN + z * FC) / FS];
export const hedgeRow = (i, j, dir) => rnd(i, j, 7 + dir) > .2; // some boundaries are only a wire fence
export function fieldHedgeDist(x, z) {
  const [u, v] = lattice(x, z), iu = Math.floor(u), iv = Math.floor(v); let m = 99;
  for (let i = iu - 1; i <= iu + 1; i++) for (let j = iv - 1; j <= iv + 1; j++) {
    const a = corner(i, j);
    for (let q = 0; q < 2; q++) if (hedgeRow(i, j, q)) {
      const b = q ? corner(i, j + 1) : corner(i + 1, j), dx = b[0] - a[0], dz = b[1] - a[1];
      let t = ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz); t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < m) m = d;
    }
  }
  return m;
}
const G = {};
// no hedges in the middle of a town or across a car park or forecourt
const parkBox = TOWNS.park.map(r => [Math.min(...r.map(p => p[0])) - 3, Math.min(...r.map(p => p[1])) - 3, Math.max(...r.map(p => p[0])) + 3, Math.max(...r.map(p => p[1])) + 3]), parkCell = new Map();
parkBox.forEach((b, i) => { for (let u = Math.floor(b[0] / 128); u <= b[2] / 128; u++) for (let v = Math.floor(b[1] / 128); v <= b[3] / 128; v++) { const k = u * 65536 + v; (parkCell.get(k) || parkCell.set(k, []).get(k)).push(i); } });
const urban = (x, z) => CORE.some(t => Math.abs(t.x - x) + Math.abs(t.z - z) < (t.k === 'town' ? 330 : 150)) || !!parkCell.get(Math.floor(x / 128) * 65536 + Math.floor(z / 128))?.some(i => { const b = parkBox[i]; return x > b[0] && z > b[1] && x < b[2] && z < b[3]; });
export const hedgeLand = (x, z) => { if (urban(x, z)) return false;  const c = cover(x, z); return (c === 0 || c === 5) && baseHeight(x, z) < 325; };
export function fieldHedgeOK(x, z) {
  if (!hedgeLand(x, z)) return false;
  ground(x, z, G); return G.edge > 3.2 && G.river > 2 && buildingDist(x, z) > 4;
}
export const verge = s => s.cls === 0 ? 3.2 : s.cls === 1 ? 2.3 : 1.7;
export function roadHedgeOK(x, z, self, off) {
  if (!hedgeLand(x, z) || rnd(Math.round(x / 9), Math.round(z / 9), 5) < .05 || buildingDist(x, z) < 11) return false;
  const c = cellOf(x, z); if (c < 0) return false;
  for (let k = roadGrid.cnt[c]; k < roadGrid.cnt[c + 1]; k++) {
    const i = roadGrid.ids[k], ax = P.x[i], az = P.z[i], dx = P.x[i + 1] - ax, dz = P.z[i + 1] - az;
    let t = ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz + 1e-9); t = t < 0 ? 0 : t > 1 ? 1 : t;
    const s = strokes[segStroke[i]], d = Math.hypot(x - ax - dx * t, z - az - dz * t) - s.w / 2;
    if (d < (segStroke[i] === self ? off - .7 : 2.4)) return false;
  }
  return true;
}
const PL = W.poi.filter(p => ['town', 'village', 'hamlet', 'locality'].includes(p.k));
export function nearestPlace(x, z) {
  let m = 1e9, r = null; for (const p of PL) { const d = Math.hypot(p.x - x, p.z - z) * (p.k === 'locality' ? 1.6 : p.k === 'town' ? .6 : 1); if (d < m) { m = d; r = p; } } return r;
}
