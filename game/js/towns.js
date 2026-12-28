// Buildings and streets: houses, terraces, named shopfronts, supermarkets, filling stations and street furniture.
// Which premises stand where comes from OpenStreetMap (game/data/towns.js). Shop names are set in ordinary lettering, not logos.
import * as THREE from '../lib/three.module.min.js';
import * as C from './core.js';
import { Geo, rgb, mul, canvasTex } from './geo.js';
const { rnd, ground, buildingDist, W, TOWNS } = C, WH = [1, 1, 1];
export const NIGHT = { v: 0 };

// ---- facade atlas: 8 x 6 cells of 128 px, drawn once by day and once as the glow of lit windows ----
const AW = 1024, AH = 768, HASH = (a, b) => rnd(a, b, 91);
function atlas(lit) {
  return canvasTex(AW, AH, (g) => {
    g.fillStyle = lit ? '#000' : '#888'; g.fillRect(0, 0, AW, AH);
    const R = (d, n, x, y, w, h) => { g.fillStyle = lit ? n || '#000' : d; g.fillRect(x, y, w, h); }, pane = (x, y, w, h, on, dark = '#1d2830') => { R(dark, on, x, y, w, h); if (!lit) { const q = g.createLinearGradient(x, y, x + w, y + h); q.addColorStop(0, 'rgba(190,212,228,.62)'); q.addColorStop(.45, 'rgba(120,145,165,.18)'); q.addColorStop(1, 'rgba(20,28,36,.1)'); g.fillStyle = q; g.fillRect(x, y, w, h); } };
    const WARM = '#ffcf87', DIM = '#7a4a1c', at = (cx, cy, f) => { g.save(); g.translate(cx * 128, cy * 128); f(); g.restore(); };
    // windows: frame, glass, curtains, sill
    const win = (cols, rows, on, cur, frame = '#f4f3ee') => { R(frame, 0, 0, 0, 128, 128); R('#6c6c68', 0, 5, 4, 118, 4); pane(9, 9, 110, 106, on); if (cur) { R(cur, on && '#ffdf9f', 10, 10, 24, 104); R(cur, on && '#ffdf9f', 94, 10, 24, 104); } g.fillStyle = lit ? '#000' : frame; for (let i = 1; i < cols; i++) g.fillRect(9 + 110 * i / cols - 2.5, 9, 5, 106); for (let i = 1; i < rows; i++) g.fillRect(9, 9 + 106 * i / rows - (i * 2 === rows ? 4 : 2.5), 110, i * 2 === rows ? 8 : 5); R('#dcdad2', 0, 0, 117, 128, 11); };
    at(0, 0, () => win(2, 2, 0, '#d9d2c4')); at(1, 0, () => win(3, 4, WARM, 0)); at(2, 0, () => win(1, 2, 0, '#c9b9a6')); at(3, 0, () => { win(2, 1, WARM, '#b7a48c'); R('#f4f3ee', 0, 9, 36, 110, 7); }); at(4, 0, () => win(2, 2, WARM, '#efe9dc', '#5b4a3a')); at(5, 0, () => win(2, 1, 0, 0, '#3c4247'));
    at(6, 0, () => { R('#f4f3ee', 0, 0, 0, 128, 128); pane(8, 8, 112, 104, DIM, '#5d6b70'); R('rgba(235,240,240,.55)', 0, 8, 50, 112, 62); R('#dcdad2', 0, 0, 117, 128, 11); });
    at(7, 0, () => { R('#9c968a', 0, 0, 0, 128, 128); g.beginPath(); g.moveTo(24, 124); g.lineTo(24, 52); g.quadraticCurveTo(26, 14, 64, 2); g.quadraticCurveTo(102, 14, 104, 52); g.lineTo(104, 124); g.closePath(); g.fillStyle = lit ? '#5a3a20' : '#2b3a4c'; g.fill(); g.save(); g.clip(); if (!lit) for (let i = 0; i < 60; i++) { g.fillStyle = ['#7a2f38', '#2f5a86', '#b08a36', '#3c6b4a', '#54407a'][i % 5]; g.globalAlpha = .75; g.fillRect(24 + (i % 6) * 14, 4 + Math.floor(i / 6) * 13, 12, 11); } g.restore(); g.globalAlpha = 1; });
    // doors
    ['#7b2f25', '#23415c', '#2f5140', '#1f2326', '#a23a30', '#5b4a3a'].forEach((c, i) => at(i, 1, () => { R('#efeee8', 0, 0, 0, 128, 128); pane(16, 6, 96, 18, i % 2 ? WARM : 0); R(c, 0, 16, 30, 96, 98); g.fillStyle = lit ? '#000' : 'rgba(0,0,0,.28)'; for (const [x, y, w, h] of [[26, 74, 34, 44], [68, 74, 34, 44]]) g.fillRect(x, y, w, h); if (i % 3 === 0) for (const x of [26, 68]) g.fillRect(x, 38, 34, 28); else pane(28, 38, 72, 26, i % 2 ? WARM : 0); R('#d8b45a', 0, 100, 66, 6, 6); }));
    at(6, 1, () => { R('#30363b', 0, 0, 0, 128, 128); pane(10, 8, 108, 24, WARM); pane(10, 38, 50, 84, WARM); pane(68, 38, 50, 84, WARM); R('#d5d8da', 0, 56, 74, 3, 24); R('#d5d8da', 0, 69, 74, 3, 24); }); at(7, 1, () => { R('#b9bdbf', 0, 0, 0, 128, 128); for (let y = 0; y < 128; y += 16) R('#8d9295', 0, 0, y, 128, 3); });
    // shop windows, two cells wide: stock on shelves seen through plate glass
    const shop = (cx, cy, wall, lay, on = '#ffe2ad') => at(cx, cy, () => { R('#2b2f33', 0, 0, 0, 256, 128); R(wall, on, 7, 7, 242, 114); lay(); if (!lit) { g.fillStyle = 'rgba(200,220,235,.2)'; g.beginPath(); g.moveTo(20, 7); g.lineTo(90, 7); g.lineTo(40, 121); g.lineTo(7, 121); g.lineTo(7, 60); g.fill(); g.fillStyle = 'rgba(10,14,20,.2)'; g.fillRect(7, 7, 242, 18); } R('#2b2f33', 0, 126, 0, 5, 128); });
    const goods = (cols, y0, step, hmax, w) => { for (let y = y0, r = 0; y < 120; y += step, r++) { for (let x = 12; x < 244; x += w + 2) { const h = hmax * (.6 + .4 * HASH(x, y)); const c = cols[Math.floor(HASH(x + 5, y) * cols.length)]; g.globalAlpha = lit ? .45 : 1; g.fillStyle = c; g.fillRect(x, y - h, w, h); g.globalAlpha = 1; } R('#8d8578', '#60401c', 8, y, 240, 3); } };
    shop(0, 2, '#6f6a5e', () => goods(['#d94f3d', '#e9c04a', '#5fa04e', '#e8e4d8', '#4a7fb5', '#c96f2e'], 46, 25, 20, 11));
    shop(2, 2, '#d9d2c6', () => { for (let i = 0; i < 6; i++) { const x = 26 + i * 40, c = ['#8b3a4a', '#2f4f6f', '#d9c9a8', '#3f6b5c', '#b88a3a', '#444'][i]; g.globalAlpha = lit ? .5 : 1; g.fillStyle = c; g.beginPath(); g.moveTo(x - 9, 46); g.lineTo(x + 9, 46); g.lineTo(x + 7, 70); g.lineTo(x + 14, 108); g.lineTo(x - 14, 108); g.lineTo(x - 7, 70); g.fill(); g.fillStyle = '#e8d8c8'; g.beginPath(); g.arc(x, 38, 6, 0, 7); g.fill(); g.globalAlpha = 1; } });
    shop(4, 2, '#e9efec', () => { goods(['#fff', '#9fd0b8', '#b8d4ea', '#f0b8c4', '#e6e0c8'], 60, 28, 20, 9); R('#1f8a4c', '#4dff9a', 108, 14, 9, 27); R('#1f8a4c', '#4dff9a', 99, 23, 27, 9); });
    shop(6, 2, '#5c564c', () => { goods(['#c0392b', '#e0a030', '#7a8a90', '#3a6ea5', '#9a6b3c'], 60, 30, 26, 16); });
    shop(0, 3, '#2a1d15', () => { R('#6b4a2c', '#8a4e1e', 8, 78, 240, 42); R('#c9a24a', '#ffb347', 8, 74, 240, 3); for (let i = 0; i < 12; i++) R(['#7a4a1c', '#3f6b3a', '#a33', '#c9a24a'][i % 4], '#c06a1e', 16 + i * 19, 52, 7, 20); }, '#b8641e');
    shop(2, 3, '#7a5a40', () => { R('#3a2a1e', '#6b3a14', 8, 88, 240, 32); for (let i = 0; i < 5; i++) { R('#e8e0d0', '#ffe9b0', 24 + i * 46, 28, 16, 9); R('#4a3626', '#7a4a20', 18 + i * 46, 78, 30, 4); } });
    shop(4, 3, '#cfd6da', () => { for (let x = 9; x < 248; x += 9) R('#e8ecee', '#fff0cc', x, 8, 5, 74); R('#6e7a84', '#a08a5a', 8, 92, 240, 28); });
    shop(6, 3, '#8a8f94', () => { for (let i = 0; i < 6; i++) R(['#e8c53a', '#fff', '#d9534a', '#4a8fc0', '#fff', '#6fae5a'][i], '#ffe9b0', 14 + i * 39 + (i > 2 ? 4 : 0), 26 + (i % 2) * 8, 32, 46); });
    // supermarket glazing (4 cells) and a school or office window band (4 cells)
    at(0, 4, () => { R('#3a4046', 0, 0, 0, 512, 128); for (let i = 0; i < 6; i++) { const x = 5 + i * 84.5; R('#c9cdc9', '#fff1d0', x, 6, 79, 116); for (let y = 52; y < 116; y += 21) for (let k = 0; k < 8; k++) { g.globalAlpha = lit ? .4 : .9; g.fillStyle = ['#d94f3d', '#e9c04a', '#5fa04e', '#f4f0e4', '#4a7fb5', '#c96f2e'][Math.floor(HASH(i * 9 + k, y) * 6)]; g.fillRect(x + 4 + k * 9.2, y, 8, 16); g.globalAlpha = 1; } R('#fff', '#fff', x, 14, 79, 4); if (!lit) { g.fillStyle = 'rgba(170,195,215,.38)'; g.fillRect(x, 6, 79, 116); g.fillStyle = 'rgba(255,255,255,.2)'; g.beginPath(); g.moveTo(x + 10, 6); g.lineTo(x + 40, 6); g.lineTo(x + 14, 122); g.lineTo(x, 122); g.fill(); } } });
    at(4, 4, () => { R('#e9e9e4', 0, 0, 0, 512, 128); for (let i = 0; i < 6; i++) { pane(7 + i * 84, 8, 76, 106, i % 3 ? 0 : '#dfe8c8', '#28343c'); R('#e9e9e4', 0, 7 + i * 84, 38, 76, 5); if (i % 3 === 1) R('#e6dcae', 0, 9 + i * 84, 46, 72, 18); } });
    at(0, 5, () => { R('#30363b', 0, 0, 0, 256, 128); for (let i = 0; i < 4; i++) pane(6 + i * 62, 8, 57, 116, '#fff1d0', '#55606a'); for (const x of [82, 150]) R('#e23b2e', 0, x, 62, 20, 6); });
    at(2, 5, () => { R('#23282c', 0, 0, 0, 128, 128); R('#0c1216', '#1f5a70', 14, 10, 100, 40); R('#dfe8c0', '#dfffb0', 24, 18, 58, 8); R('#dfe8c0', '#dfffb0', 24, 32, 44, 8); R('#c33', 0, 16, 62, 22, 50); R('#2a2', 0, 46, 62, 22, 50); R('#e6b52c', 0, 76, 62, 22, 50); });
  }, false);
}
const tile = (cx, cy, w = 1, h = 1) => { const e = 1.5, a = (cx * 128 + e) / AW, b = ((cx + w) * 128 - e) / AW, c = 1 - ((cy + h) * 128 - e) / AH, d = 1 - (cy * 128 + e) / AH; return [[a, c], [b, c], [b, d], [a, d]]; };
const WIN = [0, 1, 2, 3, 4, 5, 6].map(i => tile(i, 0)), LANCET = tile(7, 0), DOOR = [0, 1, 2, 3, 4, 5].map(i => tile(i, 1)), GDOOR = tile(6, 1), ROLL = tile(7, 1), GLAZE = tile(0, 4, 4), RIBBON = tile(4, 4, 4), SLIDE = tile(0, 5, 2), PUMP = tile(2, 5);
const DISP = { conv: tile(0, 2, 2), super: tile(0, 2, 2), butch: tile(0, 2, 2), cloth: tile(2, 2, 2), chem: tile(4, 2, 2), hard: tile(6, 2, 2), pub: tile(0, 3, 2), food: tile(2, 3, 2), bank: tile(4, 3, 2), hair: tile(4, 3, 2), post: tile(6, 3, 2), book: tile(6, 3, 2) };

const lam = o => new THREE.MeshLambertMaterial({ vertexColors: true, ...o }), glowing = (m, k) => { Object.defineProperty(m, 'emissiveIntensity', { get: () => NIGHT.v * k, set() {} }); return m; };
const render = canvasTex(256, 256, (g, w, h) => { g.fillStyle = '#fbfbfb'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.globalAlpha = Math.random() * .1; g.fillStyle = i % 2 ? '#777' : '#fff'; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); } for (let i = 0; i < 26; i++) { g.globalAlpha = .05; g.fillStyle = '#4a4a40'; g.fillRect(Math.random() * w, 0, 2 + Math.random() * 5, 40 + Math.random() * 190); } g.globalAlpha = 1; });
export const mats = {
  render: lam({ map: render }), trim: lam({ polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6 }),
  fac: glowing(lam({ map: atlas(false), emissiveMap: atlas(true), emissive: 0xffffff, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10 }), 1),
  line: lam({ polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -40 }),
  car: lam({}), lampHead: new THREE.MeshBasicMaterial({ color: 0xffd9a0, visible: false }),
  pool: new THREE.MeshBasicMaterial({ map: canvasTex(64, 64, (g) => { const q = g.createRadialGradient(32, 32, 0, 32, 32, 32); q.addColorStop(0, 'rgba(255,205,130,.55)'); q.addColorStop(.5, 'rgba(255,190,110,.2)'); q.addColorStop(1, 'rgba(255,190,110,0)'); g.fillStyle = q; g.fillRect(0, 0, 64, 64); }, false), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -60, visible: false }),
};
export function setNight(v) { NIGHT.v = v; mats.pool.visible = mats.lampHead.visible = v > .5; }

// ---- signs: one canvas per chunk, so a whole street of names costs one draw call ----
export class Signs {
  constructor() { this.list = []; this.geo = new Geo(); this.y = 0; this.half = null; this.memo = new Map(); }
  slot(text, bg, fg, font = '800', tall = false) { // returns the pixel box of a sign; wide 8:1, or 4:1 when tall
    const k = [text, bg, fg, font, tall].join('|'); let s = this.memo.get(k); if (s) return s; const h = tall ? 128 : 64; let x = 0, y = this.y;
    if (this.half && this.half.h === h) { x = 512; y = this.half.y; this.half = null; } else { this.half = { y, h }; this.y += h; }
    s = { x, y, w: 512, h, text, bg, fg, font }; this.list.push(s); this.memo.set(k, s); return s;
  }
  face(F, s, s0, s1, y0, y1, d) { const e = 1.5; this.geo.face(pt(F, s0, y0, d), pt(F, s1, y0, d), pt(F, s1, y1, d), pt(F, s0, y1, d), WH, [[s.x + e, s.y + s.h - e], [s.x + s.w - e, s.y + s.h - e], [s.x + s.w - e, s.y + e], [s.x + e, s.y + e]]); }
  mesh() {
    if (!this.list.length) return null; const H = this.y, u = this.geo.u; for (let i = 0; i < u.length; i += 2) { u[i] /= 1024; u[i + 1] = 1 - u[i + 1] / H; }
    const map = canvasTex(1024, H, g => { g.textAlign = 'center'; g.textBaseline = 'middle'; for (const s of this.list) { g.fillStyle = s.bg; g.fillRect(s.x, s.y, s.w, s.h); g.fillStyle = s.fg; let z = s.h * (s.font.includes('serif') ? .78 : .72); const f = s.font.includes('serif') ? s.font : null; do { g.font = f ? f.replace('$', z + 'px') : `${s.font} ${z}px Overpass,Arial,sans-serif`; z *= .95; } while (g.measureText(s.text).width > s.w - 34); g.fillText(s.text, s.x + s.w / 2, s.y + s.h * .55); } }, false);
    const m = new THREE.Mesh(this.geo.build(), glowing(new THREE.MeshLambertMaterial({ vertexColors: true, map, emissiveMap: map, emissive: 0xffffff, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -14 }), .75)); m.userData.own = true; return m;
  }
}

// ---- frames: a wall seen from outside; s runs to the right, y up, d out from the wall ----
const pt = (F, s, y, d) => [F.x + F.tx * s + F.nx * d, y, F.z + F.tz * s + F.nz * d];
const frame = (x, z, nx, nz, len) => ({ x, z, nx, nz, tx: nz, tz: -nx, len });
const rect = (g, F, s0, s1, y0, y1, d, c, uv) => g.face(pt(F, s0, y0, d), pt(F, s1, y0, d), pt(F, s1, y1, d), pt(F, s0, y1, d), c, uv);
function fbox(g, F, s0, s1, y0, y1, d0, d1, c, back = false) {
  rect(g, F, s0, s1, y0, y1, d1, c); g.face(pt(F, s0, y1, d1), pt(F, s1, y1, d1), pt(F, s1, y1, d0), pt(F, s0, y1, d0), mul(c, 1.08)); g.face(pt(F, s0, y0, d0), pt(F, s1, y0, d0), pt(F, s1, y0, d1), pt(F, s0, y0, d1), mul(c, .6));
  g.face(pt(F, s0, y0, d0), pt(F, s0, y0, d1), pt(F, s0, y1, d1), pt(F, s0, y1, d0), c); g.face(pt(F, s1, y0, d1), pt(F, s1, y0, d0), pt(F, s1, y1, d0), pt(F, s1, y1, d1), c); if (back) g.face(pt(F, s1, y0, d0), pt(F, s0, y0, d0), pt(F, s0, y1, d0), pt(F, s1, y1, d0), c);
}

// ---- who looks like what: [fascia, lettering, frame, font] ----
const SER = '700 $ Georgia,"Times New Roman",serif', BRAND = [[/supervalu/i, '#c7202f', '#ffffff', '#23262a'], [/centra/i, '#009aa0', '#ffe12e', '#2f3a3f'], [/^mace/i, '#0f6cb0', '#ffffff', '#e8e8e4'], [/^gala/i, '#73b52b', '#ffffff', '#3a3f3a'], [/costcutter/i, '#005941', '#ffcf01', '#e9e9e4'], [/^spar/i, '#0b7a3b', '#ffffff', '#c9202c'], [/aldi/i, '#0b1f63', '#ffffff', '#e7e9ea'], [/lidl/i, '#0050aa', '#ffe600', '#e7e9ea'], [/^aib/i, '#6d2077', '#ffffff', '#d9d6cf'], [/^top$|^top oil/i, '#00704f', '#ffffff', '#f4f4f0'], [/inver/i, '#0054a6', '#ffffff', '#f58025'], [/maxol/i, '#12337f', '#ffffff', '#f0c62e'], [/applegreen/i, '#62b32e', '#ffffff', '#f4f4f0'], [/amber/i, '#e79a1c', '#ffffff', '#333333'], [/ladbrokes/i, '#c8102e', '#ffffff', '#33373b'], [/post office/i, '#0c7a4b', '#ffffff', '#e9e6d8'], [/credit union/i, '#23479b', '#ffffff', '#d9d6cf'], [/co-?op/i, '#1d6b3a', '#ffffff', '#e8e4d8']];
const SKIN = { pub: [['#17352a', '#e8c766', '#102720'], ['#5a1a1c', '#f0d48a', '#3d1012'], ['#1c2530', '#e8d9b0', '#12181f'], ['#20201e', '#d9b64a', '#6b4a2a']], food: [['#7a2a1e', '#fff1cf', '#4a1a12'], ['#24473a', '#ffffff', '#e7e0cf'], ['#c4542a', '#ffffff', '#3a2a22']], chem: [['#0f7a55', '#ffffff', '#eef2ef']], butch: [['#8c1c22', '#ffffff', '#f0ece2'], ['#2f6b34', '#ffffff', '#e9e4d4']], bank: [['#2b3f57', '#ffffff', '#cfcabd']], hair: [['#2a2a2e', '#f0dfe4', '#d9d0d4'], ['#7a5a7a', '#ffffff', '#ece6ea']], hard: [['#a8341f', '#ffffff', '#3a3a38'], ['#2a4f7a', '#ffffff', '#e2dfd6']], cloth: [['#e9e2d2', '#33302c', '#4a4038'], ['#3a4a5a', '#ffffff', '#d9d4c8'], ['#5a2f45', '#f4e6d0', '#3a1e2c']], book: [['#1e6b3a', '#ffffff', '#33373b']], post: [['#0c7a4b', '#ffffff', '#e9e6d8']], conv: [['#b5392a', '#ffffff', '#e4e0d6'], ['#245a8a', '#ffffff', '#e4e0d6']], super: [['#8a2a22', '#ffffff', '#d9d9d4']], fuel: [['#1d4d8f', '#ffffff', '#f0f0ec']], garda: [['#0e2f6b', '#ffffff', '#fff']], school: [['#ffffff', '#1c3f73', '#1c3f73']], lib: [['#4a2f5a', '#ffffff', '#fff']], hall: [['#f4f1e6', '#2a3a30', '#2a3a30']], med: [['#ffffff', '#1a6a8a', '#1a6a8a']], garage: [['#e9e9e6', '#1f3f7a', '#1f3f7a']] };
export function look(kind, name) { const b = BRAND.find(r => r[0].test(name)); if (b) return { bg: b[1], fg: b[2], fr: b[3], font: '900', brand: true }; const l = SKIN[kind] || SKIN.hall; let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 9973; const s = l[h % l.length]; return { bg: s[0], fg: s[1], fr: s[2], font: kind === 'pub' || kind === 'butch' || kind === 'cloth' ? SER : '800' }; }

const HOUSE = ['#f3f1ea', '#efe9d8', '#e9e6df', '#f6f4ef', '#e6dcc3', '#d9d6cf', '#f1ead0'].map(rgb);
const TOWN = ['#f0cf85', '#a63a4c', '#5c86a8', '#f0e8d2', '#86a783', '#cf8463', '#f2f0ea', '#e9e2d0', '#dfc98f', '#c4d2d4', '#3f6b5c', '#e8d9d2', '#f4f1e8', '#d8d4ca', '#efe3c0', '#b9574a', '#8d9fb8', '#ece6d8', '#f0dcc0', '#7d6a8c'].map(rgb);
const TRIM = ['#f7f6f1', '#f7f6f1', '#2f3a44', '#e9e2cf', '#5a3a2c', '#33506b'].map(rgb), SLATE = ['#4a4f57', '#56585c', '#5d544e', '#43484f'].map(rgb), TIN = ['#7d9087', '#8a4a3c', '#9aa1a3', '#5f7f63', '#a8aaa6'].map(rgb), STONE = rgb('#9c968a'), POT = rgb('#b0603c'), LEAD = rgb('#565b60');
const places = C.CORE, o = {}, SH = new Set(['super', 'conv', 'pub', 'food', 'hair', 'chem', 'hard', 'cloth', 'book', 'butch', 'bank', 'post']);

function shopfront(F, u, w, y, sh, out) { // a street-level front between s = u - w/2 and u + w/2
  const L = look(sh.k, sh.n), bg = rgb(L.bg), fr = rgb(L.fr), a = u - w / 2, b = u + w / 2, chain = L.brand && (sh.k === 'conv' || sh.k === 'super'), fh = chain ? .95 : .62, y1 = y + 2.5, P = out.plain, T = DISP[sh.k] || DISP.conv, pub = sh.k === 'pub';
  for (const s of [a, b - .3]) fbox(P, F, s, s + .3, y - .3, y1, 0, .16, fr);
  const sill = pub ? .85 : .5; fbox(P, F, a + .3, b - .3, y - .3, y + sill, 0, .1, mul(chain ? fr : bg, .8)); fbox(P, F, a + .3, b - .3, y1 - .12, y1, 0, .12, fr);
  const inner = w - .6, side = inner < 4.2, dw = 1.15, dc = side ? b - .3 - dw / 2 - .1 : u, seg = side ? [[a + .3, dc - dw / 2 - .08]] : [[a + .3, dc - dw / 2 - .08], [dc + dw / 2 + .08, b - .3]];
  for (const [p, q] of seg) { const n = Math.max(1, Math.round((q - p) / 3.2)); for (let i = 0; i < n; i++) rect(out.fac, F, p + (q - p) * i / n + .04, p + (q - p) * (i + 1) / n - .04, y + sill, y1 - .12, .1, WH, T); }
  rect(out.fac, F, dc - dw / 2, dc + dw / 2, y, y1 - .12, .125, WH, pub ? DOOR[3] : GDOOR);
  fbox(P, F, a, b, y1, y1 + fh, 0, .24, bg); fbox(P, F, a - .05, b + .05, y1 + fh, y1 + fh + .1, 0, .34, chain ? bg : fr);
  const sw = Math.min(w - .5, fh * 8 * .94), hh = sw / 16; out.signs.face(F, out.signs.slot(sh.n, L.bg, L.fg, L.font), u - sw / 2, u + sw / 2, y1 + fh / 2 - hh, y1 + fh / 2 + hh, .25);
  if (pub || sh.k === 'chem' || sh.k === 'butch') { const h = frame(F.x + F.tx * (b - .25) + F.nx * .75, F.z + F.tz * (b - .25) + F.nz * .75, F.tx, F.tz, 1), S = out.signs.slot(pub ? 'Bar' : sh.k === 'chem' ? '+' : 'Fresh', L.bg, L.fg, L.font); fbox(P, h, -.42, .42, y + 3.55, y + 4.05, -.03, .03, bg, true); out.signs.face(h, S, -.4, .4, y + 3.7, y + 3.9, .045); const h2 = { ...h, nx: -h.nx, nz: -h.nz, tx: -h.tx, tz: -h.tz }; out.signs.face(h2, S, -.4, .4, y + 3.7, y + 3.9, .045); fbox(P, F, b - .28, b - .22, y + 4.05, y + 4.1, 0, 1.2, rgb('#222222')); }
  if (sh.k === 'food' || sh.k === 'cloth') { const c = sh.k === 'food' ? bg : fr; for (let i = 0; i < 8; i++) { const p = a + w * i / 8, q = a + w * (i + 1) / 8; P.face(pt(F, p, y1 - .35, 1.05), pt(F, q, y1 - .35, 1.05), pt(F, q, y1 + .02, .24), pt(F, p, y1 + .02, .24), i % 2 ? c : rgb('#f4efe2')); } }
}
function bigfront(F, u, w, y, top, sh, out) { // supermarkets: glazed front, entrance canopy, tall coloured panel
  const L = look(sh.k, sh.n), bg = rgb(L.bg), dk = rgb(L.fr), a = u - w / 2, b = u + w / 2, P = out.plain, n = Math.max(1, Math.round((w - 3) / 8)), e = Math.min(w * .5, 9), h = Math.max(top + .7, y + 5);
  fbox(P, F, a, b, y - .3, y + .3, 0, .12, rgb('#5a5e60')); for (let i = 0; i < n; i++) rect(out.fac, F, a + w * i / n, a + w * (i + 1) / n, y + .3, y + 3, .1, WH, GLAZE);
  fbox(P, F, u - e / 2, u + e / 2, y + 3.1, h, 0, .5, bg); fbox(P, F, a, b, y + 3, y + 3.35, 0, 1.7, dk); for (const s of [a + .3, b - .3]) fbox(P, F, s - .1, s + .1, y - .3, y + 3, 1.45, 1.65, rgb('#8d9396'));
  rect(out.fac, F, u - 1.9, u + 1.9, y, y + 2.75, .16, WH, SLIDE); const sw = Math.min(e - .5, (h - y - 3.6) * 4), sh2 = sw / 8, c = (y + 3.35 + h) / 2; out.signs.face(F, out.signs.slot(sh.n, L.bg, L.fg, L.font, true), u - sw / 2, u + sw / 2, c - sh2, c + sh2, .52);
}
function plate(F, u, y, sh, out) { // offices, halls, stations: a name plate over the door
  const L = look(sh.k, sh.n), w = Math.min(F.len - .5, 4.4); fbox(out.plain, F, u - w / 2 - .06, u + w / 2 + .06, y + 2.5, y + 2.62 + w / 8, 0, .06, rgb(L.fr)); out.signs.face(F, out.signs.slot(sh.n, L.bg, L.fg, L.font), u - w / 2, u + w / 2, y + 2.56, y + 2.56 + w / 8, .075);
  if (sh.k === 'garda') { fbox(out.plain, F, u + w / 2 + .3, u + w / 2 + .62, y + 2.4, y + 2.95, .1, .42, rgb('#1f56c0')); fbox(out.plain, F, u + w / 2 + .42, u + w / 2 + .5, y + 2.95, y + 3.05, 0, .3, rgb('#222222')); }
}

// ---- a building: `b` is an oriented box from the map. Long terraces are cut into separate houses. ----
export function building(b, idx, out, ox, oz, part) {
  let town = part?.town, td = 1e9, tk; if (!part) { for (const t of places) { const d = Math.hypot(t.x - b.x, t.z - b.z) * (t.k === 'town' ? .45 : 1); if (d < td) { td = d; tk = t.k; } } town = td < 200; }
  const lx = b.l >= b.w, LL = lx ? b.l : b.w, SS = lx ? b.w : b.l;
  if (!part && b.k === 0 && town && LL > 12.5 && LL / SS > 1.15) {
    const n = Math.round(LL / 7.6), e = LL / n; for (let m = 0; m < n; m++) { const c = -LL / 2 + e * (m + .5), s = { ...b, x: b.x + (lx ? b.ca : -b.sa) * c, z: b.z + (lx ? b.sa : b.ca) * c, [lx ? 'l' : 'w']: e, shops: b.shops?.filter(q => (q.s > 1) === lx ? Math.min(n - 1, Math.max(0, Math.floor((q.u + LL / 2) / e))) === m : m === (q.s % 2 ? 0 : n - 1)).map(q => (q.s > 1) === lx ? { ...q, u: 0 } : q) }; building(s, idx * 13 + m + 40000, out, ox, oz, { town, lx }); } return;
  }
  let lo = 1e9, hi = -1e9; for (const [u, v] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { ground(b.x + (u * b.l * b.ca - v * b.w * b.sa) / 2, b.z + (u * b.l * b.sa + v * b.w * b.ca) / 2, o); lo = Math.min(lo, o.h); hi = Math.max(hi, o.h); }
  const r = rnd(idx, 1), r2 = rnd(idx, 2), r3 = rnd(idx, 3), A = b.l * b.w, ridgeL = part ? part.lx : lx, shops = b.shops || [], school = shops.some(s => s.k === 'school'), flat = b.k === 3 && !(school && SS < 12), shopy = shops.some(s => SH.has(s.k)), small = b.k === 0 && A < 42 && !shopy;
  const fl = small ? 1 : b.lv || (b.k === 3 ? 1 : town ? (r < .82 ? 2 : 3) : r < .45 && A > 95 ? 1 : 2), gh = b.k === 3 ? 3.6 : town ? 3.35 : 2.75; let wh = gh + (fl - 1) * 2.75 + (town ? .15 : 0), pitch = .72, col, rc = SLATE[Math.floor(r2 * 4)];
  if (b.k === 1) { wh = Math.min(7, 2.8 + Math.sqrt(A) * .13); col = TIN[Math.floor(r * 5)]; rc = TIN[Math.floor(r2 * 5)]; pitch = .28; if (shopy) wh = Math.max(wh, 4.4); } else if (b.k === 2) { wh = 6.5; col = STONE; pitch = 1.1; } else if (b.k === 3) { wh = Math.max(wh, A > 700 ? 5 : 4.2) + .3; col = HOUSE[Math.floor(r2 * 7)]; pitch = .4; } else col = town ? TOWN[Math.floor(r2 * 20)] : HOUSE[Math.floor(r2 * 7)];
  if (small) wh = 2.7; const y1 = hi + wh, trim = TRIM[Math.floor(r3 * 6)], surround = town && b.k === 0 && !small && rnd(idx, 4) < .6;
  const sides = [0, 1, 2, 3].map(s => { const e = s < 2, sg = s % 2 ? -1 : 1, nx = e ? b.ca * sg : -b.sa * sg, nz = e ? b.sa * sg : b.ca * sg, h = (e ? b.l : b.w) / 2, F = frame(b.x + nx * h - ox, b.z + nz * h - oz, nx, nz, e ? b.w : b.l); F.gable = e === ridgeL; F.shut = buildingDist(b.x + nx * (h + .6), b.z + nz * (h + .6)) < .25; F.sg = F.tx * (e ? -b.sa : b.ca) + F.tz * (e ? b.ca : b.sa); ground(b.x + nx * (h + 2.5), b.z + nz * (h + 2.5), o); F.road = o.edge; return F; });
  const open = sides.filter(F => !F.shut), front = shops.length ? sides[shops[0].s] : open.sort((p, q) => Math.min(p.road, 40) + (p.gable ? 6 : 0) - Math.min(q.road, 40) - (q.gable ? 6 : 0))[0];
  const wm = b.k === 1 ? out.tin : out.wall, y0 = lo - .4, dark = mul(col, .8);
  const foot = (F, u, w) => { let y = -1e9; for (const s of [-.4, 0, .4]) { const q = pt(F, u + w * s, 0, .6); y = Math.max(y, ground(q[0] + ox, q[2] + oz, o).h); } return Math.min(hi, y + .06); }; // shop floors meet the ground outside them
  const parapet = flat ? .5 : 0;
  for (const F of sides) {
    const l = F.len / 2, n = b.k === 1 ? F.len / 2 : F.len / 6, m = b.k === 1 ? 1 : (y1 - y0) / 6; rect(wm, F, -l, l, y0, y1 + parapet, 0, col, [[0, 0], [n, 0], [n, m], [0, m]]);
    if (!flat && F.gable) { const rise = Math.min(F.len / 2 * pitch, b.k === 2 ? 9 : 4.2), q = b.k === 1 ? out.tin : out.wall, a = q.v(...pt(F, -l, y1, 0), col, 0, m), e = q.v(...pt(F, l, y1, 0), col, n, m), t = q.v(...pt(F, 0, y1 + rise, 0), col, n / 2, m + rise / 6); q.tri(a, e, t); }
    if (F.shut) continue; const mine = shops.filter(s => sides[s.s] === F), taken = [];
    for (const s of mine) { const lim = SH.has(s.k), u = s.u * F.sg; if (s.k === 'super' && F.len > 9) { const w = Math.min(F.len, 26), c = Math.max(-l + w / 2, Math.min(l - w / 2, u)); bigfront(F, c, w, foot(F, c, w), y1, s, out); taken.push([c - w / 2, c + w / 2]); } else if (lim) { const w = Math.min(F.len, 8.5), c = Math.max(-l + w / 2, Math.min(l - w / 2, u)); shopfront(F, c, w - .1, foot(F, c, w), s, out); taken.push([c - w / 2, c + w / 2]); } else plate(F, F.len > 4.6 ? Math.max(-l + 2.4, Math.min(l - 2.4, u)) : 0, hi + (fl > 1 && b.k === 0 ? .35 : 0), s, out); }
    if (b.k === 0) {
      if (!small || F === front) {
        if (town) { rect(out.trim, F, -l, l, y0, hi + .45, .015, dark); if (F === front && fl > 1 && r < .5) fbox(out.plain, F, -l, l, hi + gh - .05, hi + gh + .07, 0, .07, trim); }
        const bays = Math.max(1, Math.round((F.len - .6) / 2.9)), di = F === front && !shopy ? Math.floor(bays / 2 + (r < .4 ? 0 : -.01)) : -1, W1 = WIN[Math.floor(r3 * 7) % 6], alt = WIN[(Math.floor(r3 * 7) + 1) % 6];
        for (let f = 0; f < fl; f++) for (let i = 0; i < bays; i++) {
          const s = -l + F.len * (i + .5) / bays, y = hi + (f ? gh + (f - 1) * 2.75 + .72 : small ? .9 : town ? .95 : .85), h = f ? 1.45 : town ? 1.6 : 1.3, w = small ? .7 : F === front ? 1.08 : .9; if (!f && taken.some(([p, q]) => s > p - .6 && s < q + .6)) continue;
          if (!f && i === di) { const dh = town ? 2.55 : 2.15; if (surround) rect(out.trim, F, s - .72, s + .72, hi, hi + dh + .2, .03, trim); if (small) rect(out.fac, F, s - .5, s + .5, hi, hi + 2, .05, WH, DOOR[Math.floor(r2 * 6)]); else rect(out.fac, F, s - .52, s + .52, hi, hi + dh, .05, WH, DOOR[Math.floor(r2 * 6)]); if (!town && r < .3) fbox(out.plain, F, s - .95, s + .95, hi + 2.4, hi + 2.55, 0, .9, rc); continue; }
          if (F !== front && (F.gable ? rnd(idx, i + f * 9, 5) < (town ? .8 : .7) : rnd(idx, i + f * 9, 6) < .25)) continue;
          if (surround) rect(out.trim, F, s - w / 2 - .15, s + w / 2 + .15, y - .12, y + h + .15, .03, trim); rect(out.fac, F, s - w / 2, s + w / 2, y, y + h, .05, WH, rnd(idx, i + f * 7, 8) < .3 ? alt : W1);
        }
      }
    } else if (b.k === 3) {
      const n2 = Math.floor(F.len / 8); for (let i = 0; i < n2; i++) { const s = -l + F.len * (i + .5) / n2; for (let f = 0; f < fl; f++) if (f || !taken.some(([p, q]) => s > p - 3 && s < q + 3)) rect(out.fac, F, s - 3, s + 3, hi + .95 + f * 3, hi + 2.45 + f * 3, .05, WH, RIBBON); } if (F === front && !taken.length && F.len > 6) rect(out.fac, F, -1.2, 1.2, hi, hi + 2.5, .07, WH, GDOOR);
      rect(out.trim, F, -l, l, y0, hi + .5, .015, rgb('#77787a')); if (flat) rect(out.trim, F, -l, l, y1 + parapet - .3, y1 + parapet, .02, rgb('#6a6e70'));
    } else if (b.k === 2) {
      if (!F.gable) { const n2 = Math.floor(F.len / 4.2); for (let i = 0; i < n2; i++) { const s = -l + F.len * (i + .5) / n2; rect(out.fac, F, s - .75, s + .75, hi + 2, hi + 5.2, .05, WH, LANCET); } } else if (F.len > 6) { rect(out.fac, F, -1.3, 1.3, hi + 4.2, hi + 8, .05, WH, LANCET); if (F === front) rect(out.fac, F, -1, 1, hi, hi + 2.9, .06, WH, DOOR[0]); }
    } else if (F === front && F.len > 5 && !taken.length) rect(out.fac, F, -Math.min(2, F.len * .3), Math.min(2, F.len * .3), hi, hi + Math.min(3.4, wh - .4), .05, [.8, .8, .8], ROLL);
  }
  const RL = (ridgeL ? b.l : b.w) / 2, D = (ridgeL ? b.w : b.l) / 2, c = ridgeL ? b.ca : -b.sa, s = ridgeL ? b.sa : b.ca, p = (u, y, v) => [b.x + u * c - v * s - ox, y, b.z + u * s + v * c - oz];
  if (flat) { out.plain.face(p(-RL, y1, D), p(RL, y1, D), p(RL, y1, -D), p(-RL, y1, -D), rgb('#6b6d6c')); if (A > 260) { const e = p(0, 0, 0); out.plain.box(e[0], y1 + .5, e[2], 2.4, 1, 1.8, rgb('#a9acac')); } return; }
  const rise = Math.min(D * pitch, b.k === 2 ? 9 : 4.2), rf = b.k === 1 ? out.tin : out.roof, ov = .32, dy = -ov * rise / D, oe = part ? .03 : .3;
  for (const q of [1, -1]) rf.face(p(-q * (RL + oe), y1 + dy, q * (D + ov)), p(q * (RL + oe), y1 + dy, q * (D + ov)), p(q * (RL + oe), y1 + rise + .04, 0), p(-q * (RL + oe), y1 + rise + .04, 0), rc, [[0, 0], [RL, 0], [RL, D * .6], [0, D * .6]]);
  if (b.k === 0 && A > 50) for (const q of part ? [.93] : A > 110 ? [.88, -.88] : [.88]) { const e = p(q * RL, 0, 0), k = y1 + rise; out.plain.box(e[0], k + .2, e[2], .8, 1.5, .8, town ? mul(col, .75) : dark); for (const m of [-.18, .18]) out.plain.box(e[0] + m, k + 1.1, e[2], .2, .36, .2, POT); }
  if (b.k === 2 && A > 150) { const e = p(RL + 1.4, 0, 0); out.plain.box(e[0], hi + 7, e[2], 4, 15, 4, STONE); out.plain.add(new THREE.ConeGeometry(2.9, 11, 4).rotateY(Math.PI / 4), new THREE.Matrix4().makeTranslation(e[0], hi + 20, e[2]), LEAD); }
}

// ---- filling stations, boards and street furniture ----
const both = (F, f) => { f(F); f({ ...F, nx: -F.nx, nz: -F.nz, tx: -F.tx, tz: -F.tz }); };
export function canopy([x, z, yaw, l, w, n], out, ox, oz) {
  const L = look('fuel', n), bg = rgb(L.bg), F = frame(x - ox, z - oz, Math.cos(yaw), -Math.sin(yaw), l), G = frame(x - ox, z - oz, Math.sin(yaw), Math.cos(yaw), w), P = out.plain; let y = -1e9; for (const a of [-1, 1]) for (const b of [-1, 1]) { const q = pt(F, a * l / 2, 0, b * w / 2); y = Math.max(y, ground(q[0] + ox, q[2] + oz, o).h); }
  fbox(P, F, -l / 2, l / 2, y + 4.4, y + 5.3, -w / 2, w / 2, bg, true); fbox(P, F, -l / 2 - .04, l / 2 + .04, y + 4.32, y + 4.5, -w / 2 - .04, w / 2 + .04, rgb(L.fr), true); const sw = Math.min(l - 1, 6.4), S = out.signs.slot(n, L.bg, L.fg, '900'); both(F, f => out.signs.face(f, S, -sw / 2, sw / 2, y + 4.5, y + 4.5 + sw / 8, w / 2 + .03)); const gw = Math.min(w - .8, 5); both(G, f => out.signs.face(f, S, -gw / 2, gw / 2, y + 4.55, y + 4.55 + gw / 8, l / 2 + .03));
  for (const u of l > 8 ? [-.27 * l, .27 * l] : [0]) { fbox(P, F, u - 1.3, u + 1.3, y - .6, y + .16, -.5, .5, rgb('#b9b9b2'), true); for (const e of [-1.05, 1.05]) fbox(P, F, u + e - .13, u + e + .13, y, y + 4.4, -.13, .13, rgb('#d5d8d8'), true); fbox(P, F, u - .5, u + .5, y + .16, y + 1.75, -.27, .27, bg, true); both(F, f => rect(out.fac, f, -.45 + u * (f === F ? 1 : -1), .45 + u * (f === F ? 1 : -1), y + .3, y + 1.7, .3, WH, PUMP)); }
}
export function totem([x, z, yaw, tall, k, n], out, ox, oz) {
  const L = look(k, n), y = ground(x, z, o).h; for (const q of [0]) { const F = frame(x - ox, z - oz, Math.cos(yaw), -Math.sin(yaw), 3), S = out.signs.slot(n, L.bg, L.fg, L.font, !!tall); if (tall) { fbox(out.plain, F, -1.25, 1.25, y + 2.2, y + 3.6, -.12, .12, rgb(L.bg), true); for (const s of [-1, 1]) fbox(out.plain, F, s - .07, s + .07, y - .5, y + 2.2, -.07, .07, rgb('#8d9396'), true); both(F, f => out.signs.face(f, S, -1.18, 1.18, y + 2.75, y + 3.34, .14)); if (k === 'fuel') both(F, f => rect(out.fac, f, -.6, .6, y + 2.24, y + 2.7, .13, WH, tile(2, 5))); }
    else { fbox(out.plain, F, -1.5, 1.5, y + 1.15, y + 1.55, -.04, .04, rgb(L.fr), true); for (const s of [-1.2, 1.2]) fbox(out.plain, F, s - .05, s + .05, y - .5, y + 1.6, -.05, .05, rgb('#6a5a48'), true); both(F, f => out.signs.face(f, S, -1.45, 1.45, y + 1.17, y + 1.53, .055)); } }
}
export function crossing([x, z, yaw, hw], out, ox, oz) {
  const c = rgb('#efeee8'), F = frame(x - ox, z - oz, Math.sin(yaw), Math.cos(yaw), 0), hh = (s, d) => { const q = pt(F, s, 0, d); return ground(q[0] + ox, q[2] + oz, o).h + .06; };
  for (let s = -hw + .3; s < hw - .3; s += 1) { const q = [[s, -1.3], [s + .5, -1.3], [s + .5, 1.3], [s, 1.3]].map(([a, d]) => { const v = pt(F, a, 0, d); v[1] = hh(a, d); return v; }); out.line.face(q[1], q[0], q[3], q[2], c); }
  for (const g of [-1, 1]) { const s = g * (hw + .6), y = hh(s, 0); for (let i = 0; i < 6; i++) fbox(out.plain, F, s - .05, s + .05, y + i * .42, y + i * .42 + .42, -.05, .05, i % 2 ? c : rgb('#202020'), true); const q = pt(F, s, y + 2.7, 0); out.plain.add(new THREE.IcosahedronGeometry(.19, 1), new THREE.Matrix4().makeTranslation(q[0], q[1], q[2]), rgb('#f0a020')); }
}
export function postbox([x, z], out, ox, oz) { const y = ground(x, z, o).h, c = rgb('#0f7a45'); out.plain.add(new THREE.CylinderGeometry(.24, .24, 1.35, 10), new THREE.Matrix4().makeTranslation(x - ox, y + .68, z - oz), c); out.plain.add(new THREE.CylinderGeometry(.29, .29, .14, 10), new THREE.Matrix4().makeTranslation(x - ox, y + 1.42, z - oz), c); out.plain.box(x - ox, y + 1.1, z - oz + .23, .28, .05, .04, rgb('#111111')); }

// ---- instanced: parked hatchback and street lamp ----
export const lib = {};
{
  const g = new Geo(), B = [1, 1, 1], K = rgb('#1a2026'), Z = [-2, -1.93, -1.6, -.9, .1, 1, 1.12, 1.7, 1.92, 2], top = [.62, .95, 1, 1, .99, .97, .93, .8, .68, .5], hw = [.72, .82, .87, .88, .88, .87, .87, .83, .74, .62]; let pr = null;
  Z.forEach((z, i) => { const w = hw[i], t = top[i], b = i && i < 9 ? .24 : .36, m = (t + b) * .55, r = [[-w * .9, b], [-w, m], [-w * .93, t], [w * .93, t], [w, m], [w * .9, b]].map(([x, y]) => g.v(x, y, z, B)); if (pr) for (let k = 0; k < 6; k++) g.quad(pr[(k + 1) % 6], pr[k], r[k], r[(k + 1) % 6]); else { g.quad(r[5], r[0], r[1], r[4]); g.quad(r[4], r[1], r[2], r[3]); } pr = r; }); g.quad(pr[0], pr[5], pr[4], pr[1]); g.quad(pr[1], pr[4], pr[3], pr[2]);
  const q = [[-.8, .97, -1.85], [.8, .97, -1.85], [.8, .95, 1.02], [-.8, .95, 1.02]], t = [[-.62, 1.42, -1.5], [.62, 1.42, -1.5], [.62, 1.44, .22], [-.62, 1.44, .22]]; g.face(q[1], q[0], t[0], t[1], K); g.face(q[3], q[2], t[2], t[3], K); g.face(q[2], q[1], t[1], t[2], K); g.face(q[0], q[3], t[3], t[0], K); g.face(t[3], t[2], t[1], t[0], B);
  for (const s of [-1, 1]) for (const [za, zb, d] of [[-.55, -.42, 0], [-1.62, -1.4, 0]]) { const e = .012 * s, a = [s * .8 + e, .97, za], b = [s * .8 + e, .97, zb], c = [s * .625 + e, 1.42, zb], f = [s * .625 + e, 1.42, za]; s > 0 ? g.face(b, a, f, c, B) : g.face(a, b, c, f, B); }
  for (const x of [-.8, .8]) for (const z of [-1.3, 1.28]) { const m = new THREE.Matrix4().makeTranslation(x, .31, z); g.add(new THREE.CylinderGeometry(.31, .31, .2, 9).rotateZ(Math.PI / 2), m, rgb('#17181a')); g.add(new THREE.CylinderGeometry(.18, .18, .21, 7).rotateZ(Math.PI / 2), m, rgb('#9ea2a5')); }
  for (const s of [-1, 1]) { g.box(s * .6, .66, 1.9, .3, .12, .12, rgb('#e9edf0')); g.box(s * .68, .8, -1.93, .16, .24, .08, rgb('#9a1a18')); } g.box(0, .55, -2.0, .52, .12, .02, rgb('#f4f4f0')); g.box(0, .42, 1.99, .52, .11, .04, rgb('#f4f4f0')); g.box(0, .36, 1.93, 1.2, .16, .1, K); lib.parked = g.build();
  const p = new Geo(), c = rgb('#8a9092'); p.add(new THREE.CylinderGeometry(.05, .09, 7, 6), new THREE.Matrix4().makeTranslation(0, 3.5, 0), c); p.box(0, 7, .75, .06, .06, 1.6, c); p.box(0, 7, 1.55, .2, .08, .56, rgb('#c9cdc9')); lib.lamp = p.build(); const h = new Geo(); h.box(0, 6.97, 1.55, .22, .09, .6, B); lib.lampHead = h.build(); lib.pool = new THREE.CircleGeometry(6.5, 16).rotateX(-Math.PI / 2).translate(0, .12, 2.2);
}
export const INST = { parked: 'car', lamp: 'car', lampHead: 'lampHead', pool: 'pool' };
export const CARS = ['#d9dadb', '#d9dadb', '#2b2e32', '#2b2e32', '#7d8286', '#7d8286', '#8f1f1f', '#24406b', '#3d5a80', '#5a6b4a', '#b8b2a4', '#1f2b26'].map(h => new THREE.Color(h));

// Car parks: the mapped outline, cut against the 8 m terrain triangles so that it lies on the ground.
export function carpark(ring, out, ox, oz, at, N, st) {
  const v = ring.slice(0, -1).map(p => new THREE.Vector2(p[0] - ox, p[1] - oz)); if (v.length < 3) return; const col = rgb('#5d5f60');
  const clip = (Q, a, b) => { const r = [], f = p => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]); for (let i = 0; i < Q.length; i++) { const p = Q[i], q = Q[(i + 1) % Q.length], d = f(p), e = f(q); if (d >= 0) r.push(p); if (d * e < 0) { const t = d / (d - e); r.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return r; };
  for (const f of THREE.ShapeUtils.triangulateShape(v, [])) { let T = f.map(i => [v[i].x, v[i].y]); const xs = T.map(p => p[0]), zs = T.map(p => p[1]); if ((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]) < 0) T.reverse();
    for (let j = Math.max(0, Math.floor(Math.min(...zs) / st)); j < Math.min(N - 1, Math.max(...zs) / st); j++) for (let i = Math.max(0, Math.floor(Math.min(...xs) / st)); i < Math.min(N - 1, Math.max(...xs) / st); i++) { const a = [i * st, j * st], b = [i * st + st, j * st], c = [i * st + st, j * st + st], d = [i * st, j * st + st], h = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      for (const [t, H] of [[[a, c, d], (u, w) => h[0] + (h[3] - h[0]) * w + (h[2] - h[3]) * u], [[a, b, c], (u, w) => h[0] + (h[1] - h[0]) * u + (h[2] - h[1]) * w]]) { let Q = T; for (let k = 0; k < 3 && Q.length; k++) Q = clip(Q, t[k], t[(k + 1) % 3]); if (Q.length < 3) continue; const e = Q.map(p => out.trim.v(p[0], H(p[0] / st - i, p[1] / st - j) + .05, p[1], col)); for (let k = 1; k < e.length - 1; k++) out.trim.tri(e[0], e[k + 1], e[k]); } } }
}
export function bay([x, z, yaw], out, ox, oz, lie) { const F = frame(x - ox, z - oz, Math.sin(yaw), Math.cos(yaw), 0), c = rgb('#e6e6df'), h = (s, d) => { const q = pt(F, s, 0, d); q[1] = lie(q[0], q[2]) + .07; return q; }; for (const s of [-1.25, 1.25]) for (const d of [2.4, .8, -.8]) out.line.face(h(s - .05, d), h(s + .05, d), h(s + .05, d - 1.6), h(s - .05, d - 1.6), c); }
