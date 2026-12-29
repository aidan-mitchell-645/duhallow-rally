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
  constructor(o) { // { fetch, game, server, dir, say, log }; more: when to ask Cloudflare for another address if no link works yet; grace: how long Cloudflare goes first, as localhost.run's free links are slower; watch: how often a link is tested; spare: when to open a second localhost.run link if Cloudflare gives none
    Object.assign(this, { more: [0, 40e3, 100e3], every: 3000, grace: 12e3, watch: 15e3, spare: 45e3, limit: 25 * 60e3, log: '', ssh: path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'OpenSSH') }, o); this.run = null;
  }
  note(m) { console.error('host:', m); if (this.log) try { fs.appendFileSync(this.log, `${new Date().toISOString().slice(11, 19)} ${m}\n`); } catch { /* only a log */ } }
  async start() { // resolves to { port } once the server is up; the link follows through say(): tool (download progress), up (also when it changes), lost (none works, looking for a new one) or fail
    this.stop(); if (this.log) try { fs.writeFileSync(this.log, `Hosting, ${new Date().toISOString()}\n`); } catch { /* only a log */ } const me = this.run = { stop: new AbortController(), kids: [], srv: null }, gone = () => me.stop.signal.aborted;
    try {
      try { const { serve, probe } = await import(pathToFileURL(this.server).toString()); me.probe = probe; me.srv = await serve({ root: this.game, port: 0, host: '127.0.0.1', max: 64, from: FROM, note: m => this.note(m) }); } catch (e) { this.note(e.message); throw new Error('Could not start the game server on this PC. Reinstalling the game should fix it.'); }
      if (gone()) throw new Error('stopped');
      this.links(me).catch(e => { if (gone()) return; for (const k of me.kids) k.stop(); this.note(e.message); this.say({ s: 'fail', why: e.message }); }); return { port: me.srv.port };
    } catch (e) { const quiet = gone(); if (this.run === me) this.stop(); else this.end(me); return { error: quiet ? '' : e.message }; }
  }
  // Keeps two links open where it can, by different services if possible. Players are told about both, so when one breaks they carry on through the other.
  async links(me) {
    const t0 = Date.now(), gone = () => me.stop.signal.aborted; let exe = null, at = 0, cfOut = '', virus = false, main = null, told = '', ever = false, first = 0;
    tool(this.fetch, this.dir, this.say, me.stop.signal).then(f => { exe = f; at = Date.now(); }, e => { cfOut = 'download: ' + e.message; if (!gone()) this.note(cfOut); });
    const slot = (n, kind) => ({ n, kind, k: null, url: '', bad: 0, tries: 0, next: 0, busy: false, tested: 0, out: '' }), S = [slot('Cloudflare', 'cf'), slot('localhost.run', 'ssh'), slot('localhost.run 2', 'ssh'), slot('Cloudflare 2', 'cf'), slot('Cloudflare 3', 'cf')];
    const live = () => S.filter(s => s.url && s.k && !s.k.dead), cfLive = () => S.some(s => s.kind === 'cf' && s.url), close = s => { if (s.k && !s.k.dead) s.k.stop(); s.k = null; s.url = ''; };
    const wanted = s => { const n = Date.now(), i = S.indexOf(s); if (s.kind === 'cf' && (!exe || cfOut)) return false; if (i < 2) return true; if (i === 2) return !cfLive() && !!first && n - first > this.spare; return !cfLive() && !live().length && !ever && n - at > this.more[i - 2]; };
    const test = async s => {
      const k = s.k, url = k.url, host = new URL(url).host; s.busy = true; const ok = url === s.url && me.srv.inUse(host) ? url : await this.works(me, k); s.busy = false; if (gone() || s.k !== k || k.dead) return; s.tested = Date.now(); // someone playing through it is proof enough
      if (ok) { s.bad = 0; s.tries = 0; if (s.url !== ok) { this.note(`${s.n} link ${s.url ? 'changed to' : 'works:'} ${ok}`); s.url = ok; first ||= Date.now(); } } else if (s.url && (url !== s.url || ++s.bad >= 3)) { this.note(`${s.n} link stopped working: ${s.url}`); if (url === s.url) close(s); else s.url = ''; }
    };
    while (!gone()) {
      const now = Date.now();
      for (const s of S) {
        if (s.k?.dead) { if (s.k.blocked) { virus = true; cfOut = 'would not start'; } this.note(`${s.n} ended: ${s.k.why || ''}`); s.k = null; s.url = ''; }
        if (!wanted(s)) { if (s.k && S.indexOf(s) > 1 && (s.kind === 'cf' ? cfLive() && !s.url : cfLive() && !(s.url && me.srv.inUse(new URL(s.url).host)))) { this.note(`${s.n} not needed`); close(s); } }
        else if (!s.k && !s.busy && !s.out && now >= s.next) {
          if (!ever && s.tries >= 3) { s.out = 'gave out no link'; continue; } s.next = now + this.every * 4 * Math.min(8, 2 ** s.tries); s.tries++; this.note(`asking ${s.n}`);
          if (s.kind === 'cf') me.kids.push(s.k = this.tunnel(me, exe)); else { s.busy = true; this.viaSsh(me).then(k => { s.k = k; }, e => { if (!gone()) this.note(`${s.n}: ${e.message}`); if (e.code === 'ENOENT') s.out = e.message; }).finally(() => { s.busy = false; }); }
        }
        if (s.k?.ready && !s.busy && (s.k.url !== s.url || now - s.tested >= (s.bad ? this.every : this.watch))) test(s).catch(e => { s.busy = false; this.note(e.message); });
      }
      const l = live(), pick = l.includes(main) ? main : l.find(s => s.kind === 'cf') || (ever || cfOut || now - t0 >= this.grace ? l[0] : null) || null, urls = l.map(s => s.url.replace(/^http/, 'ws') + '/ws'), key = urls.join() + '|' + (pick?.url || '');
      if (key !== told) { if (l.length) me.srv.links(urls); if (pick && pick.url !== told.split('|')[1]) this.say({ s: 'up', url: pick.url }); else if (!pick && ever && told.split('|')[1]) this.say({ s: 'lost' }); told = key; main = pick; if (pick) ever = true; }
      me.kids = me.kids.filter(k => !k.dead);
      if (!ever && !l.length && !S.some(s => s.k || s.busy) && (cfOut || (exe && S[0].out)) && S[1].out) throw new Error('Could not get a link just now. Check your internet connection and try again in a few minutes.' + (virus ? ' Your antivirus may also be blocking the connection tool.' : ''));
      if (!ever && now - t0 > this.limit) throw new Error('No link started working. Try again later.');
      await nap(this.every);
    }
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
    const p = spawn(ssh, ['-F', 'none', '-T', ...o.flatMap(v => ['-o', v]), '-R', '80:127.0.0.1:' + me.srv.port, 'nokey@localhost.run'], { cwd: dir, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] }), k = { url: '', why: '', ready: false, dead: false, stop() { k.dead = true; try { p.kill(); } catch { /* already gone */ } } }; let text = '';
    const hear = d => { text = (text + d).slice(-20000); const m = [...text.matchAll(SAID)].at(-1); if (m) { k.url = 'https://' + m[1]; k.ready = true; } }; for (const q of [p.stdout, p.stderr]) { q.setEncoding('utf8'); q.on('data', hear); } p.stdin.on('error', () => { });
    p.on('error', e => { k.why = e.message; k.dead = true; });
    p.on('exit', c => { k.why ||= `code ${c}. ${text.trim().slice(-500)}`; k.dead = true; }); if (me.stop.signal.aborted) k.stop(); me.kids.push(k); return k;
  }
  tunnel(me, exe) {
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(TUNNEL_|NO_AUTOUPDATE)/i.test(k)) delete env[k]; env.HOME = env.USERPROFILE = this.dir; // ignore any Cloudflare setup of the player's own
    const p = spawn(exe, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + me.srv.port], { env, cwd: this.dir, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }), k = { url: '', why: '', ready: false, dead: false, blocked: false, stop() { k.dead = true; try { p.kill(); } catch { /* already gone */ } } }; let text = '';
    p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { text = (text + d).slice(-20000); if (k.ready) return; k.url ||= LINK.exec(text)?.[0] || ''; k.ready = !!k.url && /Registered tunnel connection/.test(text); });
    p.on('error', e => { k.why = e.message; k.dead = k.blocked = true; });
    p.on('exit', c => { k.why ||= `code ${c}. ${text.trim().slice(-500)}`; k.dead = true; }); return k;
  }
  end(r) { r.stop.abort(); r.srv?.close(); const kids = r.kids; r.bye = setTimeout(() => { for (const k of kids) k.stop(); }, 500); r.now = () => { clearTimeout(r.bye); for (const k of kids) k.stop(); }; this.old = [...(this.old || []), r].slice(-3); } // the links stay open just long enough to say goodbye
  quit() { this.stop(); for (const r of this.old || []) r.now(); }
  stop() { const r = this.run; this.run = null; if (r) this.end(r); }
}
module.exports = { Host, TOOL, LINK };
