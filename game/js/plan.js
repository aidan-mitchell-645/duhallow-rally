// Custom races: finds places, and the way by road between any two points. A race is just its two ends, "c:x1:z1:x2:z2" in
// metres, so it can be stored or sent to other players, and every copy of the game works out the same road from it.
import * as C from './core.js';
import EIR from '../data/eircodes.js';
const { W, P, strokes, TOWNS, B } = C;

// ---- the road network: points shared by two roads are junctions ----
let net = null;
function build() {
  const at = new Map(), X = [], Z = [], H = [], adj = [];
  const node = i => { const k = Math.round(P.x[i] * 10) + ',' + Math.round(P.z[i] * 10); let n = at.get(k); if (n === undefined) { at.set(k, n = X.length); X.push(P.x[i]); Z.push(P.z[i]); H.push(P.h[i]); adj.push([]); } return n; };
  strokes.forEach((s, si) => { if (s.cls > 3) return; let a = node(s.s); for (let i = s.s + 1; i < s.s + s.n; i++) { const b = node(i); if (a !== b) { const L = Math.hypot(X[a] - X[b], Z[a] - Z[b]); adj[a].push([b, L, si, i - 1]); adj[b].push([a, L, si, i - 1]); } a = b; } });
  const seen = new Uint8Array(X.length); let best = []; for (let r = 0; r < X.length; r++) if (!seen[r]) { const q = [r]; seen[r] = 1; for (let i = 0; i < q.length; i++) for (const [b] of adj[q[i]]) if (!seen[b]) { seen[b] = 1; q.push(b); } if (q.length > best.length) best = q; } // only roads that all join up
  return { X, Z, H, adj, main: best };
}
const roads = () => net ||= build();
export function snap(x, z) { // nearest point on a road: { n, x, z, d }
  const { X, Z, main } = roads(); let m = 1e18, r = 0; for (const n of main) { const d = (X[n] - x) ** 2 + (Z[n] - z) ** 2; if (d < m) { m = d; r = n; } } return { n: r, x: X[r], z: Z[r], d: Math.sqrt(m) };
}
const COST = [1.15, 1, 1.12, 1.35]; // a taste for good racing roads
function way(from, to) { // Dijkstra with a binary heap; returns [node, edge it was reached by]
  const { X, adj } = roads(), D = new Float64Array(X.length).fill(Infinity), via = new Array(X.length), hd = [0], hn = [from]; D[from] = 0;
  const push = (d, n) => { let i = hd.length; hd.push(d); hn.push(n); while (i) { const p = (i - 1) >> 1; if (hd[p] <= d) break; hd[i] = hd[p]; hn[i] = hn[p]; i = p; } hd[i] = d; hn[i] = n; };
  const pop = () => { const d = hd[0], n = hn[0], e = hd.pop(), m = hn.pop(); if (hd.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hd.length) break; if (c + 1 < hd.length && hd[c + 1] < hd[c]) c++; if (hd[c] >= e) break; hd[i] = hd[c]; hn[i] = hn[c]; i = c; } hd[i] = e; hn[i] = m; } return [d, n]; };
  while (hd.length) { const [d, u] = pop(); if (u === to) break; if (d > D[u]) continue; for (const e of adj[u]) { const s = strokes[e[2]], c = d + e[1] * (s.res ? 1.6 : COST[s.cls]); if (c < D[e[0]]) { D[e[0]] = c; via[e[0]] = [u, e]; push(c, e[0]); } } }
  const out = []; for (let n = to; n !== from; n = via[n][0]) { if (!via[n]) return null; out.push([n, via[n][1]]); } out.push([from, null]); return out.reverse();
}
function runOn(path, len) { // carries on past the last point along the straightest road, so the line itself is at the place chosen
  const { X, Z, adj } = roads(), used = new Set(path.map(p => p[0]));
  while (len > 0) { const a = path.at(-2)[0], b = path.at(-1)[0], ux = X[b] - X[a], uz = Z[b] - Z[a], u = Math.hypot(ux, uz) || 1; let best = null, m = -.2; for (const e of adj[b]) { if (used.has(e[0])) continue; const c = ((X[e[0]] - X[b]) * ux + (Z[e[0]] - Z[b]) * uz) / u / e[1]; if (c > m) { m = c; best = e; } } if (!best) return; path.push([best[0], best]); used.add(best[0]); len -= best[1]; }
}
const RUN = [62, 50]; // room before the start line and after the finish line, as Route and start() expect
export const idOf = (a, b) => 'c:' + [a.x, a.z, b.x, b.z].map(v => Math.round(v)).join(':');
export const isCustom = id => typeof id === 'string' && /^c(:-?\d{1,5}){4}$/.test(id);
export const ends = id => { const v = id.split(':').slice(1).map(Number); return [{ x: v[0], z: v[1] }, { x: v[2], z: v[3] }]; };
export function plan(id) { // the race as data for Route, or { error }
  const [p, q] = ends(id), a = snap(p.x, p.z), b = snap(q.x, q.z); if (a.d > FAR || b.d > FAR) return { error: 'That is too far from any road in the game.' }; if (a.n === b.n) return { error: 'The start and finish are the same place.' };
  let path = way(a.n, b.n); if (!path) return { error: 'There is no road between those two places.' };
  const len = path.reduce((s, x) => s + (x[1]?.[1] || 0), 0); if (len < 400) return { error: 'Those are too close together. Pick places at least 400 metres apart by road.' };
  runOn(path, RUN[1]); const back = path.map((x, i) => [x[0], path[i + 1]?.[1] || null]).reverse(); runOn(back, RUN[0]); path = back.map((x, i) => [x[0], back[i + 1]?.[1] || null]).reverse(); // turned round, lengthened, and turned back: each point keeps the road that led to it
  for (let i = path.length - 1; i > 0; i--) path[i][1] ||= path[i - 1][1]; 
  const { X, Z, H } = roads(), pts = path.map(([n], i) => { const e = path[Math.min(path.length - 1, i + 1)][1] || path[i][1]; return [X[n], Z[n], H[n], strokes[e[2]].w]; }), refs = [];
  let climb = 0, h0 = pts[0][2]; for (const t of pts) { if (t[2] > h0 + 1.5) { climb += t[2] - h0; h0 = t[2]; } else if (t[2] < h0) h0 = t[2]; } for (const [, e] of path) if (e) { const r = strokes[e[2]].ref; if (r && !refs.includes(r)) refs.push(r); }
  const names = [name(a.x, a.z), name(b.x, b.z)]; if (names[0] === names[1]) { const r = [path[1][1], path.at(-1)[1]].map(e => C.roadName(e[2], e[3])); if (r[0] !== r[1]) { names[0] = `${r[0]}, ${names[0]}`; names[1] = `${r[1]}, ${names[1]}`; } }
  return { id, title: 'Your own race', a: names[0], b: names[1], via: [], km: +(len / 1000).toFixed(1), lo: Math.round(Math.min(...pts.map(t => t[2]))), hi: Math.round(Math.max(...pts.map(t => t[2]))), climb: Math.round(climb), refs, p: pts };
}
export const FAR = 1500; // how far from a road a chosen place may be, in metres

// ---- names and searching ----
const SETTLED = ['town', 'village', 'hamlet', 'locality'], REACH = { town: 1100, village: 700, hamlet: 600, locality: 600 };
function name(x, z) { let r = null, m = 1e9, f = null, fm = 1e9; for (const p of W.poi) if (SETTLED.includes(p.k)) { const d = Math.hypot(p.x - x, p.z - z), s = d / REACH[p.k]; if (s < 1 && s < m) { m = s; r = p; } if (d < fm) { fm = d; f = p; } } return r ? r.n : 'Near ' + f.n; }
const flat = s => String(s).normalize('NFD').replace(/[\u0300-\u036f'’.]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let list = null;
export function places() { // everything with a name: [{ n, x, z }]
  if (list) return list; const out = new Map(), town = (x, z) => { let m = 1e9, r = ''; for (const p of W.poi) if (p.k === 'town' || p.k === 'village' || p.k === 'hamlet') { const d = Math.hypot(p.x - x, p.z - z); if (d < m) { m = d; r = p.n; } } return r; }, add = (n, x, z) => { if (n && !out.has(n)) out.set(n, { n, x, z, f: flat(n) }); };
  for (const k of [...SETTLED, 'peak']) for (const p of W.poi) if (p.k === k) add(p.n, p.x, p.z); for (const p of W.poi) if (!SETTLED.includes(p.k) && p.k !== 'peak' && p.n) add(`${p.n}, ${town(p.x, p.z)}`, p.x, p.z);
  for (const [b, , , , n] of TOWNS.shops) if (B[b]) add(`${n}, ${town(B[b].x, B[b].z)}`, B[b].x, B[b].z); for (const [x, z, , , , n] of TOWNS.fuel) if (n) add(`${n}, ${town(x, z)}`, x, z); return list = [...out.values()];
}
export const eircode = s => { const m = /^\s*([AC-FHKNPRTV-Y]\d[0-9W])[\s-]?([0-9AC-FHKNPRTV-Y]{4})\s*$/i.exec(s); return m && (m[1] + ' ' + m[2]).toUpperCase(); };
export function toGame(lat, lon) { // WGS84 to Irish Transverse Mercator, then to game metres
  const r = Math.PI / 180, a = 6378137, f = 1 / 298.257222101, n = f / (2 - f), k = .99982, A = a / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), e = 2 * Math.sqrt(n) / (1 + n), al = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
  const conf = p => Math.sinh(Math.atanh(Math.sin(p)) - e * Math.atanh(e * Math.sin(p))), up = (t, l) => { const xi = Math.atan2(t, Math.cos(l)), et = Math.atanh(Math.sin(l) / Math.sqrt(1 + t * t)); let X = xi, Y = et; al.forEach((q, i) => { const j = 2 * (i + 1); X += q * Math.sin(j * xi) * Math.cosh(j * et); Y += q * Math.cos(j * xi) * Math.sinh(j * et); }); return [k * A * X, k * A * Y]; };
  const [N, E] = up(conf(lat * r), (lon + 8) * r), [N0] = up(conf(53.5 * r), 0); return [600000 + E - W.meta.E0, W.meta.N0 - (750000 + N - N0)];
}
function coords(s) { // "52.17, -8.90", or a long Google Maps or OpenStreetMap link
  const m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(s) || /[?&](?:q|query|ll|destination)=(-?\d+\.\d+)(?:,|%2C)\s*(-?\d+\.\d+)/i.exec(s) || /@(-?\d+\.\d+),(-?\d+\.\d+)/.exec(s) || /#map=\d+\/(-?\d+\.\d+)\/(-?\d+\.\d+)/.exec(s) || /^\s*\(?(-?\d{1,2}\.\d+)\s*°?\s*N?\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*°?\s*(W?)\)?\s*$/i.exec(s);
  if (!m) return null; const lat = +m[1], lon = m[3] && +m[2] > 0 ? -m[2] : +m[2]; return Math.abs(lat) < 85 ? toGame(lat, lon) : [1e9, 1e9];
}
export function find(text, mine = {}) { // { x, z, n } or { error, code }; mine: Eircodes this player has placed before
  const s = String(text).trim(); if (!s) return { error: '' }; const code = eircode(s), ok = (x, z, n) => snap(x, z).d > FAR ? { error: `${n} is outside the map. The game covers Duhallow.` } : { x, z, n };
  if (code) { const p = EIR[code.replace(' ', '')] || mine[code]; return p ? ok(p[0], p[1], code) : { code, error: `${code} is not in the free Eircode data. Open it in Google Maps, copy the location (the two numbers) and paste it here, or pick the spot on the map.` }; }
  const c = coords(s); if (c) return ok(c[0], c[1], 'That location'); if (/^https?:/i.test(s)) return { error: 'That link does not say where it is. Copy the location (the two numbers) instead.' };
  const f = flat(s), l = places(), p = f && (l.find(q => q.f === f) || l.find(q => q.f.startsWith(f)) || l.find(q => q.f.includes(f)) || l.find(q => f.split(' ').every(w => q.f.includes(w)))); return p ? ok(p.x, p.z, p.n) : { error: `Nothing called “${s.slice(0, 40)}” on the map. Try a village, pub or shop, an Eircode, or pick the spot on the map.` };
}
export const spot = (x, z) => { const s = snap(x, z); return s.d > FAR ? { error: 'There is no road near there.' } : { x: s.x, z: s.z, n: name(s.x, s.z) }; };
