// Host online: runs the game server on this PC, reachable only from this PC, and opens a temporary public address to it, so no
// router or firewall settings and no accounts are needed. Two free services are asked at once and the first link proven to carry a race is used:
// Cloudflare's quick tunnels (their program is downloaded the first time and always checked) and localhost.run (through the ssh program in Windows).
const fs = require('fs'), https = require('https'), path = require('path'), crypto = require('crypto'), { spawn, execFile } = require('child_process'), { pathToFileURL } = require('url'), { fetchFile } = require('./updater.cjs');
const TOOL = { version: '2026.12.0', size: 55584112, sha256: 'd0e5ea55d46d0d28e5b55029f5a960b08751594634eb75e43652aeeb0082bcba', url: 'https://github.com/cloudflare/cloudflared/releases/download/2026.12.0/cloudflared-windows-amd64.exe' };
const LINK = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/, nap = ms => new Promise(r => setTimeout(r, ms));

const hashOf = f => new Promise((ok, no) => { const h = crypto.createHash('sha256'); fs.createReadStream(f).on('error', no).on('data', b => h.update(b)).on('end', () => ok(h.digest('hex'))); });
async function tool(fetch, dir, say, signal) { // path of the checked tunnel program
  const f = path.join(dir, `cloudflared-${TOOL.version}.exe`); if (await hashOf(f).catch(() => '') === TOOL.sha256) return f;
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); say({ s: 'tool', f: 0 }); let at = 0;
  await fetchFile(fetch, TOOL.url, TOOL, f + '.part', n => { if (Date.now() - at > 150) { at = Date.now(); say({ s: 'tool', f: n }); } }, signal); fs.renameSync(f + '.part', f); return f;
}
// Cloudflare can hand out an address and only put it in the DNS many minutes later (github.com/cloudflare/cloudflared/issues/1835), so a link counts
// only once public DNS has it and it answers. Public resolvers are asked first: asking this PC's own too early would make it remember "no such address".
const FROM = ['https://cdn.jsdelivr.net/gh/aidan-mitchell-645/duhallow-rally@main/game/', 'https://raw.githubusercontent.com/aidan-mitchell-645/duhallow-rally/main/game/'];
const DNS = ['https://cloudflare-dns.com/dns-query', 'https://dns.google/resolve'];
async function listed(fetch, url) { // its addresses: [] if public DNS doesn't have it, null if nobody could be asked
  const r = await Promise.all(DNS.map(d => fetch(`${d}?type=A&name=${new URL(url).hostname}`, { headers: { accept: 'application/dns-json' }, cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(async q => q.ok ? ((await q.json()).Answer || []).filter(x => x.type === 1).map(x => x.data) : null).catch(() => null)));
  return r.find(x => x?.length) || (r.some(x => x) ? [] : null);
}
const via = ips => (h, o, cb) => o?.all ? cb(null, ips.map(address => ({ address, family: 4 }))) : cb(null, ips[0], 4); // connects to addresses already known, without asking this PC's DNS
const pageAt = (url, ips) => new Promise((ok, no) => {
  const q = https.get(url, { lookup: via(ips), agent: false, timeout: 8000, headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) DuhallowMultiplaRally', accept: 'text/html' } }, r => { let t = ''; r.setEncoding('utf8'); r.on('data', d => { t += d; if (t.length > 200000) q.destroy(new Error('too long')); }); r.on('end', () => ok(r.statusCode === 200 ? t : '-')); r.on('error', no); });
  q.on('timeout', () => q.destroy(new Error('timeout'))); q.on('error', no);
});
// localhost.run: its published host keys (https://localhost.run/docs/security). Nothing is sent unless the server has one of them.
const KEYS = ['pG6qrBxubYfWa1Zadu/V0NUgjEDiBds/7e2xzte/QNM', 'FV8IMJ4IYjYUTnd6on7PqbRjaZf4c1EhhEBgeUdE94I'], SAID = /\b([a-z0-9-]+(?:\.[a-z0-9-]+)+) tunneled with tls termination/g;
const knownKeys = scan => new Promise((ok, no) => execFile(scan, ['-T', '8', '-t', 'ed25519,rsa', 'localhost.run'], { windowsHide: true, timeout: 20000 }, (e, out) => {
  const good = String(out || '').split(/\r?\n/).filter(l => { const [h, , k] = l.split(' '); return h === 'localhost.run' && k && KEYS.includes(crypto.createHash('sha256').update(Buffer.from(k, 'base64')).digest('base64').replace(/=+$/, '')); });
  good.length ? ok(good.join('\n') + '\n') : no(new Error(out ? 'localhost.run showed a key that is not its own' : 'localhost.run did not answer'));
}));
class Host {
  constructor(o) { // { fetch, game, server, dir, say }; more: when to ask Cloudflare for another address if none works yet; grace: how long Cloudflare goes first, as localhost.run's free links are slower; watch: how often a link in use is tested
    Object.assign(this, { more: [0, 40e3, 100e3], every: 3000, watch: 12e3, grace: 12e3, limit: 25 * 60e3, ssh: path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'OpenSSH') }, o); this.run = null;
  }
  async start() { // resolves to { port } once the server is up; the link follows through say(): tool (download progress), up, lost (looking for a new one) or fail
    this.stop(); const me = this.run = { stop: new AbortController(), kids: [], srv: null, won: null }, gone = () => me.stop.signal.aborted;
    try {
      try { const { serve, probe } = await import(pathToFileURL(this.server).toString()); me.probe = probe; me.srv = await serve({ root: this.game, port: 0, host: '127.0.0.1', max: 64, from: FROM }); } catch (e) { console.error('host:', e.message); throw new Error('Could not start the game server on this PC. Reinstalling the game should fix it.'); }
      if (gone()) throw new Error('stopped');
      this.links(me).catch(e => { if (gone()) return; for (const k of me.kids) k.stop(); console.error('host:', e.message); this.say({ s: 'fail', why: e.message }); }); return { port: me.srv.port };
    } catch (e) { const quiet = gone(); if (this.run === me) this.stop(); else this.end(me); return { error: quiet ? '' : e.message }; }
  }
  async links(me) { while (await this.round(me)) { me.won = null; me.kids = me.kids.filter(k => !k.dead); this.say({ s: 'lost' }); } } // a link that stops working is replaced
  async round(me) { // finds a working link and watches over it; true if it was lost
    const t0 = Date.now(), gone = () => me.stop.signal.aborted, note = m => console.error('host:', m); let exe = null, at = 0, asked = 0, cfOut = '', cf = [], lr = null, tries = 0, next = 0, lrOut = '', virus = false;
    tool(this.fetch, this.dir, this.say, me.stop.signal).then(f => { exe = f; at = Date.now(); }, e => { cfOut = 'download: ' + e.message; if (!gone()) note(cfOut); });
    while (!gone()) {
      const now = Date.now();
      if (exe && !cfOut) {
        const alive = cf.filter(k => !k.dead); if (cf.some(k => k.blocked)) { virus = true; cfOut = 'would not start'; }
        else if (asked < this.more.length && (!alive.length || now - at >= this.more[asked])) { asked++; const k = this.tunnel(me, exe); cf.push(k); me.kids.push(k); }
        else if (!alive.length) cfOut = 'gave out no link';
      }
      if (!lrOut && (!lr || lr.dead) && now >= next) { if (tries++ >= 3) lrOut = 'gave out no link'; else { next = Infinity; this.viaSsh(me).then(k => { lr = k; }, e => { if (!gone()) note(e.message); if (tries >= 3 || e.code === 'ENOENT') lrOut = e.message; }).finally(() => { next = Date.now() + this.every * 4; }); } }
      if (cfOut && lrOut) throw new Error('Could not get a link just now. Check your internet connection and try again in a few minutes.' + (virus ? ' Your antivirus may also be blocking the connection tool.' : ''));
      if (now - t0 > this.limit) throw new Error('No link started working. Try again later.');
      await nap(this.every); const ready = [...cf, lr].filter(k => k && !k.dead && k.ready && (k !== lr || cfOut || Date.now() - t0 >= this.grace)), ok = await Promise.all(ready.map(k => this.works(me, k))); if (gone()) return;
      const k = ready.find((q, i) => ok[i] && !q.dead); if (!k) continue;
      me.won = k; for (const q of me.kids) if (q !== k) q.stop(); let url = ok[ready.indexOf(k)]; this.say({ s: 'up', url });
      let bad = 0, seen = Date.now();
      while (!gone() && !k.dead) {
        await nap(this.every); const moved = k.url !== url; if (!moved && (me.srv.guests() > 1 || Date.now() - seen < this.watch)) { if (me.srv.guests() > 1) { bad = 0; seen = Date.now(); } continue; } // friends on it are proof enough
        const u = await this.works(me, k); if (gone()) return false; seen = Date.now(); if (u) { bad = 0; if (u !== url && !k.dead) this.say({ s: 'up', url: url = u }); } else if (++bad >= 3) { note('the link stopped working: ' + url); k.stop(); } // localhost.run changes the address now and then
      }
      return !gone();
    }
    return false;
  }
  async works(me, k) { // the address, if a friend could really join through it: the game's page and a race connection, both over the public link
    const url = k.url, ips = await listed(this.fetch, url); if (ips && !ips.length) return ''; let page = '', o;
    if (ips) { try { page = await pageAt(url + '/', ips); o = { lookup: via(ips) }; } catch { /* perhaps only the system's own connection settings get out */ } }
    page ||= await this.fetch(url + '/', { cache: 'no-store', signal: AbortSignal.timeout(8000) }).then(r => r.ok ? r.text() : '', () => '');
    return page.includes('Duhallow Multipla Rally') && await me.probe(url.replace(/^http/, 'ws') + '/ws', o) ? url : '';
  }
  async viaSsh(me) {
    const x = process.platform === 'win32' ? '.exe' : '', ssh = path.join(this.ssh, 'ssh' + x), scan = path.join(this.ssh, 'ssh-keyscan' + x), dir = this.dir + '-ssh'; for (const f of [ssh, scan]) if (!fs.existsSync(f)) throw Object.assign(new Error('no ssh on this PC'), { code: 'ENOENT' });
    const keys = await knownKeys(scan); if (me.stop.signal.aborted) throw new Error('stopped'); fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, 'known'), keys);
    const o = ['StrictHostKeyChecking=yes', 'UserKnownHostsFile=known', 'GlobalKnownHostsFile=none', 'UpdateHostKeys=no', 'PubkeyAuthentication=no', 'IdentityAgent=none', 'PasswordAuthentication=no', 'ForwardAgent=no', 'ExitOnForwardFailure=yes', 'ServerAliveInterval=30', 'ServerAliveCountMax=3', 'ConnectTimeout=15']; // none of the player's own ssh settings or keys are used
    const p = spawn(ssh, ['-F', 'none', '-T', ...o.flatMap(v => ['-o', v]), '-R', '80:127.0.0.1:' + me.srv.port, 'nokey@localhost.run'], { cwd: dir, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }), k = { url: '', ready: false, dead: false, stop() { k.dead = true; try { p.kill(); } catch { /* already gone */ } } }; let text = '';
    const hear = d => { text = (text + d).slice(-20000); const m = [...text.matchAll(SAID)].at(-1); if (m) { k.url = 'https://' + m[1]; k.ready = true; } }; for (const q of [p.stdout, p.stderr]) { q.setEncoding('utf8'); q.on('data', hear); } p.stdin.on('error', () => { });
    p.on('error', e => { console.error('host:', e.message); k.dead = true; });
    p.on('exit', c => { const meant = k.dead; k.dead = true; if (meant || me.stop.signal.aborted) return; console.error('host: ssh ended', c, text.slice(-600)); }); me.kids.push(k); return k;
  }
  tunnel(me, exe) {
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(TUNNEL_|NO_AUTOUPDATE)/i.test(k)) delete env[k]; env.HOME = env.USERPROFILE = this.dir; // ignore any Cloudflare setup of the player's own
    const p = spawn(exe, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + me.srv.port], { env, cwd: this.dir, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }), k = { url: '', ready: false, dead: false, blocked: false, stop() { k.dead = true; try { p.kill(); } catch { /* already gone */ } } }; let text = '';
    p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { if (k.ready) return; text = (text + d).slice(-20000); k.url ||= LINK.exec(text)?.[0] || ''; k.ready = !!k.url && /Registered tunnel connection/.test(text); });
    p.on('error', e => { console.error('host:', e.message); k.dead = k.blocked = true; });
    p.on('exit', c => { const meant = k.dead; k.dead = true; if (meant || me.stop.signal.aborted) return; console.error('host: tunnel ended', c, text.slice(-600)); }); return k;
  }
  end(r) { r.stop.abort(); for (const k of r.kids) k.stop(); r.srv?.close(); }
  stop() { const r = this.run; this.run = null; if (r) this.end(r); }
}
module.exports = { Host, TOOL, LINK };
