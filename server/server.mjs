// Game server: serves the game and relays players' positions within a room. Run: npm install && npm start  (PORT, default 8080)
// The Windows game uses serve() too, for Host online.
import http from 'http'; import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url'; import { createHash, randomBytes } from 'crypto'; import { WebSocket, WebSocketServer } from 'ws';
const here = fileURLToPath(import.meta.url), MAX = 8;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const BIG = [['data/world.js'], ['lib/three.core.min.js'], ['lib/three.module.min.js', ['lib/three.core.min.js']], ['data/towns.js']]; // most of the download; see game/js/boot.js
export function serve({ root, port, host, max = 1000, from = null }) { // resolves to { port, close, guests() }: guests is the number of players in the fullest race
  const files = new Map();
  (function scan(d) { for (const n of fs.readdirSync(d)) { const f = path.join(d, n); if (fs.statSync(f).isDirectory()) scan(f); else if (T[path.extname(n)]) { const b = fs.readFileSync(f), k = '/' + path.relative(root, f).split(path.sep).join('/'); files.set(k, { b, z: path.extname(n) === '.woff2' ? null : zlib.gzipSync(b), type: T[path.extname(n)], tag: '"' + b.length.toString(36) + '-' + zlib.crc32(b).toString(36) + '"' }); } } })(root);
  if (from) { // from: public places that also have these files, so that visitors need not get them through a slow link
    const list = BIG.map(([p, uses]) => { const b = files.get('/' + p).b; return { path: p, size: b.length, sha: createHash('sha256').update(b).digest('base64'), uses }; }), f = files.get('/index.html'), tag = '<script type="module" src="js/main.js"></script>', page = f.b.toString();
    if (page.includes(tag)) { const b = Buffer.from(page.replace(tag, () => `<script>window.dmrFast=${JSON.stringify({ from, files: list })}</script><script src="js/boot.js"></script>`)); files.set('/index.html', { ...f, b, z: zlib.gzipSync(b), tag: '"' + b.length.toString(36) + '-' + zlib.crc32(b).toString(36) + '"' }); }
  }
  const srv = http.createServer((q, r) => {
    let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; const f = files.get(p); if (!f) { r.writeHead(404).end(); return; }
    const h = { 'content-type': f.type, etag: f.tag, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', vary: 'accept-encoding' }; if (q.headers['if-none-match'] === f.tag) { r.writeHead(304, h).end(); return; }
    const gz = f.z && /\bgzip\b/.test(q.headers['accept-encoding'] || ''); if (gz) h['content-encoding'] = 'gzip'; r.writeHead(200, h).end(q.method === 'HEAD' ? undefined : gz ? f.z : f.b);
  });
  const rooms = new Map(), wss = new WebSocketServer({ server: srv, path: '/ws', maxPayload: 4096 });
  wss.on('connection', ws => {
    if (wss.clients.size > max) return ws.close(1013); const id = randomBytes(8).toString('hex'); let room = null, name = '', budget = 60, at = Date.now(); ws.alive = true; ws.on('pong', () => { ws.alive = true; }); ws.on('error', () => { });
    const tell = m => { const s = JSON.stringify(m); for (const c of room.values()) if (c.ws !== ws && c.ws.readyState === 1 && c.ws.bufferedAmount < 60000) c.ws.send(s); };
    const idle = setTimeout(() => { if (!room) ws.close(); }, 10000);
    ws.on('message', raw => {
      const n = Date.now(); budget = Math.min(60, budget + (n - at) * .03); at = n; if (--budget < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
      if (m.t === 'join' && !room && /^[A-Z]{5}$/.test(m.room)) { name = m.room; const r = rooms.get(name) || new Map(); if (r.size >= MAX) { ws.send('{"t":"full"}'); return ws.close(); } rooms.set(name, r); room = r; ws.send(JSON.stringify({ t: 'in', id, all: [...r].map(([i, c]) => [i, c.d]) })); r.set(id, { ws, d: Object.create(null) }); }
      else if (m.t === 'p' && room && m.d && typeof m.d === 'object' && !Array.isArray(m.d)) { const o = Object.assign(Object.create(null), room.get(id).d, m.d); if (JSON.stringify(o).length > 4096) return; room.get(id).d = o; tell({ t: 'p', id, d: m.d }); }
    });
    ws.on('close', () => { clearTimeout(idle); if (!room) return; room.delete(id); tell({ t: 'left', id }); if (!room.size) rooms.delete(name); });
  });
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);
  const close = () => { clearInterval(beat); for (const ws of wss.clients) ws.terminate(); wss.close(); srv.close(); srv.closeAllConnections(); };
  return new Promise((ok, no) => { srv.once('error', no); srv.listen(port, host, () => ok({ port: srv.address().port, close, guests: () => { let n = 0; for (const r of rooms.values()) n = Math.max(n, r.size); return n; } })); });
}
export const probe = (url, o = {}) => new Promise(ok => { // true if a race connection really works through this address
  const ws = new WebSocket(url, { ...o, handshakeTimeout: 7000 }), end = v => { clearTimeout(t); ok(v); ws.terminate(); }, t = setTimeout(() => end(false), 9000);
  ws.on('error', () => end(false)); ws.on('close', () => end(false)); ws.on('open', () => ws.send('{"t":"join","room":"ZZZZZ"}')); ws.on('message', m => { if (String(m).startsWith('{"t":"in"')) end(true); });
});
if (process.argv[1] && path.resolve(process.argv[1]) === here) { const s = await serve({ root: process.env.GAME_DIR || path.join(path.dirname(here), '../game'), port: +process.env.PORT || 8080 }); console.log('Duhallow Multipla Rally on port ' + s.port); }
