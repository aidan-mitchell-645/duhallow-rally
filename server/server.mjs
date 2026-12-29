// Game server: serves the game and relays players' positions within a room. Run: npm install && npm start  (PORT, default 8080)
import http from 'http'; import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url'; import { createHash, randomBytes } from 'crypto'; import { WebSocketServer } from 'ws';
const here = fileURLToPath(import.meta.url), MAX = 8;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2' };
const BIG = [['data/world.js'], ['lib/three.core.min.js'], ['lib/three.module.min.js', ['lib/three.core.min.js']], ['data/towns.js']]; // most of the download; see game/js/boot.js
export function serve({ root, port, host, max = 1000, from = null, hold = 45000, note = () => { } }) { // resolves to { port, close }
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
  // A player whose connection breaks keeps their place for a while, so that they can come back to it (join with was and key).
  const rooms = new Map(), wss = new WebSocketServer({ server: srv, path: '/ws', maxPayload: 4096 });
  const cast = (room, not, m) => { const s = JSON.stringify(m); for (const c of room.values()) if (c.ws !== not && c.ws?.readyState === 1 && c.ws.bufferedAmount < 60000) c.ws.send(s); };
  wss.on('connection', ws => {
    if (wss.clients.size > max) return ws.close(1013); let id = '', room = null, name = '', budget = 60, at = Date.now(); ws.heard = at; ws.on('pong', () => { ws.heard = Date.now(); }); ws.on('error', () => { });
    const drop = () => { const r = room, i = id; if (!r || r.get(i)?.ws !== ws) return; r.delete(i); cast(r, null, { t: 'left', id: i }); if (!r.size && rooms.get(name) === r) rooms.delete(name); };
    const idle = setTimeout(() => { if (!room) ws.close(); }, 10000);
    ws.on('message', raw => {
      const n = ws.heard = Date.now(); budget = Math.min(120, budget + (n - at) * .03); at = n; if (--budget < 0) return; let m; try { m = JSON.parse(raw); } catch { return; } if (!m || typeof m !== 'object') return;
      if (m.t === 'join' && !room && /^[A-Z]{5}$/.test(m.room)) {
        name = m.room; const r = rooms.get(name) || new Map(), old = typeof m.was === 'string' ? r.get(m.was) : null, back = old && old.key === m.key; if (!back && r.size >= MAX) { const g = [...r].find(([, c]) => !c.ws); if (!g) { ws.send('{"t":"full"}'); return ws.close(); } r.delete(g[0]); cast(r, null, { t: 'left', id: g[0] }); }
        rooms.set(name, r); room = r; id = back ? m.was : randomBytes(8).toString('hex'); const c = back ? old : { d: Object.create(null), key: randomBytes(8).toString('hex') }; if (back) { clearTimeout(c.wait); const w = c.ws; c.ws = null; w?.terminate(); }
        ws.send(JSON.stringify({ t: 'in', id, key: c.key, all: [...r].filter(([i]) => i !== id).map(([i, c]) => [i, c.d]) })); c.ws = ws; r.set(id, c); note(`${back ? 'player back' : 'player joined'} in ${name} ${r.size} there`);
      }
      else if (m.t === 'p' && room && m.d && typeof m.d === 'object' && !Array.isArray(m.d)) { const c = room.get(id); if (c?.ws !== ws) return; const o = Object.assign(Object.create(null), c.d, m.d); if (JSON.stringify(o).length > 4096) return; c.d = o; cast(room, ws, { t: 'p', id, d: m.d }); }
      else if (m.t === 'bye') { drop(); ws.close(); }
    });
    ws.on('close', code => { clearTimeout(idle); const c = room?.get(id); if (c?.ws !== ws) return; note(`player cut off in ${name}, code ${code}, last heard ${((Date.now() - ws.heard) / 1000).toFixed(1)} s ago`); c.ws = null; c.wait = setTimeout(() => { if (room.get(id) !== c || c.ws) return; room.delete(id); cast(room, null, { t: 'left', id }); if (!room.size && rooms.get(name) === room) rooms.delete(name); }, hold); });
  });
  const beat = setInterval(() => { const n = Date.now(), s = JSON.stringify({ t: 'at' }); for (const ws of wss.clients) { if (n - ws.heard > 40000) { ws.terminate(); continue; } ws.ping(); if (ws.readyState === 1 && ws.bufferedAmount < 60000) ws.send(s); } }, 4000); // players can tell from this that the line is still good
  const close = () => { clearInterval(beat); for (const r of rooms.values()) for (const c of r.values()) clearTimeout(c.wait); for (const ws of wss.clients) { if (ws.readyState === 1) ws.send('{"t":"over"}'); ws.close(); } setTimeout(() => { for (const ws of wss.clients) ws.terminate(); wss.close(); srv.closeAllConnections(); }, 400); srv.close(); note = () => { }; }; // a moment for the goodbye to get out
  return new Promise((ok, no) => { srv.once('error', no); srv.listen(port, host, () => ok({ port: srv.address().port, close })); });
}
if (process.argv[1] && path.resolve(process.argv[1]) === here) { const s = await serve({ root: process.env.GAME_DIR || path.join(path.dirname(here), '../game'), port: +process.env.PORT || 8080, from: process.env.BIG_FILES_FROM?.split(',') || null }); console.log('Duhallow Multipla Rally on port ' + s.port); }
