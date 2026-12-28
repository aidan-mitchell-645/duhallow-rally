// Online play. Every player publishes one small object (their "presence"); everyone in a room sees everyone's.
// Two carriers with the same shape: the claude.ai page's live room, or our own WebSocket server (server/server.mjs).
import * as C from './core.js';
export const MAX = 8;
const num = (v, a, b, d = 0) => typeof v === 'number' && isFinite(v) ? Math.min(b, Math.max(a, v)) : d;
const wait = ms => new Promise(r => setTimeout(r, ms));
const CH = 'BCDFGHJKLMNPQRSTVWXZ';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), b => CH[b % 20]).join('');
export const cleanCode = s => String(s || '').toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
export const onClaude = () => typeof window.claude?.use === 'function';
export const readLink = s => { const m = /^\s*(?:https:\/\/)?([a-z0-9.-]+\.[a-z]+(?::\d+)?)\/?#join-([a-z]{5})\s*$/i.exec(s); return m && { url: `wss://${m[1].toLowerCase()}/ws`, code: m[2].toUpperCase() }; }; // an invite link from someone hosting
const serverUrl = () => { const m = document.querySelector('meta[name=dmr-server]')?.content.trim(); if (m) return m; return /^https?:$/.test(location.protocol) ? location.origin.replace(/^http/, 'ws') + '/ws' : null; };

async function claudeCarrier(code) {
  const room = await Promise.race([window.claude.use('room'), wait(12000)]); if (!room) throw new Error('Online play is not available in this view. Open the game while signed in to Claude; friends need to be invited with Share.');
  let r; try { r = await room.join('race-' + code.toLowerCase()); } catch (e) { throw new Error(e?.code === 'not_permitted' || e?.code === 'not_granted' ? 'You need to be invited to this game before you can play online.' : 'Could not get online. Try again in a moment.'); }
  const o = { change() { }, end() { }, peers: () => r.peers().filter(p => p.kind === 'viewer').map(p => ({ id: p.peer, me: p.sameTab, d: p.presence })), send: d => { r.presence(d).catch(() => { }); }, leave: () => { r.leave().catch(() => { }); } };
  r.onPeers(() => o.change(), () => o.end('The connection was lost.')); return o;
}
function socketCarrier(code, url) {
  return new Promise((ok, no) => {
    let ws; try { ws = new WebSocket(url); } catch { return no(new Error('The game server address is not valid.')); }
    const all = new Map(); let me = null, mine = {}, news = {}, dirty = false, open = false, left = false; const t = setTimeout(() => { ws.close(); no(new Error('The game server did not answer.')); }, 8000);
    const flush = setInterval(() => { if (dirty && ws.readyState === 1 && ws.bufferedAmount < 20000) { ws.send(JSON.stringify({ t: 'p', d: news })); news = {}; dirty = false; } }, 50);
    const o = { change() { }, end() { }, peers: () => [...all].map(([id, d]) => ({ id, me: id === me, d })), send: d => { Object.assign(mine, d); Object.assign(news, d); if (me) all.set(me, { ...mine }); dirty = true; }, leave: () => { left = true; ws.close(); } };
    ws.onopen = () => ws.send(JSON.stringify({ t: 'join', room: code }));
    ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch { return; } if (m.t === 'in') { me = m.id; for (const [i, d] of m.all) all.set(i, d); all.set(me, mine); open = true; clearTimeout(t); ok(o); } else if (m.t === 'p') all.set(m.id, { ...all.get(m.id), ...m.d }); else if (m.t === 'left') all.delete(m.id); else if (m.t === 'full') { left = true; clearTimeout(t); clearInterval(flush); no(new Error('That race is full.')); return; } o.change(); };
    ws.onclose = () => { clearInterval(flush); clearTimeout(t); if (left) return; if (open) o.end('The connection was lost.'); else no(new Error('Could not reach the game server.')); };
  });
}
// What arrives from other players is never trusted: every field is checked and clamped here.
function tidy(p, routes, weathers, specs) {
  const d = p.d && typeof p.d === 'object' ? p.d : {}, g = d.g && typeof d.g === 'object' ? d.g : null, q = Array.isArray(d.p) && d.p.length === 12 && d.p.every(v => typeof v === 'number' && isFinite(v)) ? d.p : null;
  return { id: p.id, me: p.me, ok: typeof d.t === 'number', t: num(d.t, 1, 1e9, 1e9), name: (typeof d.n === 'string' ? d.n.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, 16) : '') || 'Someone', paint: num(d.c, 0, 7) | 0, spec: specs.includes(d.s) ? d.s : 'race', ld: num(d.ld, 0, 1e9) | 0, fin: Array.isArray(d.f) ? [num(d.f[0], 0, 1e9), num(d.f[1], 0, 36000)] : [0, 0], p: q, ps: num(d.ps, 0, 1e9) | 0,
    g: g && (g.r === 'free' || routes.includes(g.r)) && weathers.includes(g.w) ? { seq: num(g.seq, 0, 1e9) | 0, r: g.r, w: g.w, on: g.on === true, go: g.go === true, grid: Array.isArray(g.grid) ? g.grid.filter(x => typeof x === 'string').slice(0, MAX) : [] } : null };
}
export class Session {
  static async open(code, create, me, valid, at) { // at: a particular server, used by the Windows game
    const url = at || serverUrl(); if (!onClaude() && !url) throw new Error('This copy of the game has no game server set up. Play online from the browser version.');
    const c = onClaude() && !at ? await claudeCarrier(code) : await socketCarrier(code, url), s = new Session(); Object.assign(s, { c, code, valid, lost: null, change() { }, last: null });
    c.end = m => { s.lost = m; s.change(); }; let t = 1;
    if (create) c.send({ ...me, t, g: { seq: 0, r: me.r, w: me.w, on: false, go: false, grid: [] }, r: null, w: null });
    else { // join at the back of the queue; whoever is at the front is the host
      let o = []; for (let i = 0; i < 16 && !(o = s.players().filter(p => !p.me)).length; i++) await wait(250);
      if (!o.length) { c.leave(); throw new Error('No race with that code. Check it with whoever made it.'); } if (o.length >= MAX) { c.leave(); throw new Error('That race is full.'); }
      t = Math.max(...o.map(p => p.t)) + 1; c.send({ ...me, t, r: null, w: null });
    }
    c.change = () => s.change(); return s;
  }
  players() { return this.c.peers().map(p => tidy(p, ...this.valid)).filter(p => p.ok).sort((a, b) => a.t - b.t || (a.id < b.id ? -1 : 1)).slice(0, MAX); }
  get host() { return !!this.players()[0]?.me; }
  get game() { const h = this.players()[0]; if (h?.g) this.last = h.g; else if (h?.me && this.last) this.send({ g: this.last }); return this.last; } // a new host carries on with the old host's race
  set(patch) { this.last = { ...this.game, ...patch }; this.send({ g: this.last }); }
  send(d) { this.c.send(d); }
  leave() { this.c.end = this.c.change = () => { }; this.c.leave(); }
}
// Another player's car, played back about a tenth of a second late so it moves smoothly between messages.
export class Remote {
  constructor(p) { this.id = p.id; this.buf = []; this.lag = null; this.gone = true; this.done = 0; this.s = 0; this.v = 0; this.x = this.z = 0; this.y = -999; this.yaw = this.pitch = this.vx = this.vz = this.steer = this.leanR = this.leanP = this.heave = 0; this.name = p.name; }
  hear(p, now) {
    const [x, y, z, yaw, vx, vz, steer, prog, brake, t, pitch, lean] = p.p, l = this.buf.at(-1); if (l && t === l.t) return; if (l && t < l.t) this.buf = [];
    const w = 60000; if (Math.abs(x) > w || Math.abs(z) > w) return; const q = { x, y: num(y, -50, 1000), z, yaw, vx: num(vx, -90, 90), vz: num(vz, -90, 90), steer: num(steer, -.7, .7), prog, brake: brake > 0, t, pitch: num(pitch, -.6, .6), lean: num(lean, -.3, .3) };
    if (l && Math.hypot(x - l.x, z - l.z) > 60) this.buf = []; this.buf.push(q); if (this.buf.length > 20) this.buf.shift(); this.at = now; const o = now - t; this.lag = this.lag === null ? o : Math.min(this.lag + .4, o); this.s = num(prog, 0, 1e6);
  }
  step() { }
  play(now, dt) {
    const b = this.buf; this.gone = !b.length || now - this.at > 4000; if (this.gone) return; const T = now - this.lag - 110; let i = b.length - 1; while (i > 0 && b[i].t > T) i--; const a = b[i], c = b[i + 1]; let x, y, z, yaw, s = a;
    if (c && T >= a.t) { const f = (T - a.t) / (c.t - a.t), h = (c.t - a.t) / 1000, f2 = f * f, f3 = f2 * f, A = 2 * f3 - 3 * f2 + 1, B = f3 - 2 * f2 + f, D = 3 * f2 - 2 * f3, E = f3 - f2; x = A * a.x + B * h * a.vx + D * c.x + E * h * c.vx; z = A * a.z + B * h * a.vz + D * c.z + E * h * c.vz; y = a.y + (c.y - a.y) * f; const e = Math.atan2(Math.sin(c.yaw - a.yaw), Math.cos(c.yaw - a.yaw)); yaw = a.yaw + e * f; s = f > .5 ? c : a; }
    else { const e = Math.max(0, Math.min(.35, (T - a.t) / 1000)); x = a.x + a.vx * e; z = a.z + a.vz * e; yaw = a.yaw; y = e ? C.ground(x, z, this.o || (this.o = {})).h : a.y; }
    const k = Math.min(1, dt * 12); this.x = x; this.y = y; this.z = z; this.yaw = yaw; this.vx = s.vx; this.vz = s.vz; this.v = s.vx * Math.sin(yaw) + s.vz * Math.cos(yaw); this.steer += (s.steer - this.steer) * k; this.pitch += (s.pitch - this.pitch) * k; this.leanR += (s.lean - this.leanR) * k; this.brake = s.brake;
  }
}
