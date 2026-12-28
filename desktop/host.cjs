// Host online: runs the game server on this PC, reachable only from this PC, and opens a temporary public address to it with
// Cloudflare's free quick tunnel, so no router or firewall settings are needed. The tunnel program is downloaded the first time and always checked.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process'), { pathToFileURL } = require('url'), { fetchFile } = require('./updater.cjs');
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
const DNS = ['https://cloudflare-dns.com/dns-query', 'https://dns.google/resolve'];
async function listed(fetch, url) { // true, false, or null if nobody could be asked
  const r = await Promise.all(DNS.map(d => fetch(`${d}?type=A&name=${new URL(url).hostname}`, { headers: { accept: 'application/dns-json' }, cache: 'no-store', signal: AbortSignal.timeout(5000) }).then(async q => q.ok ? !!(await q.json()).Answer?.length : null).catch(() => null)));
  return r.includes(true) || (r.includes(false) ? false : null);
}
class Host {
  constructor(o) { Object.assign(this, { more: [0, 40e3, 100e3], every: 3000, limit: 25 * 60e3 }, o); this.run = null; } // { fetch, game, server, dir, say }; more: when to ask for another address if none works yet
  async start() { // resolves to { port } once the server is up; the link follows through say(): up, fail or off
    this.stop(); const me = this.run = { stop: new AbortController(), kids: [], srv: null, won: null }, gone = () => me.stop.signal.aborted;
    const step = async p => { const v = await p; if (gone()) throw new Error('stopped'); return v; };
    try {
      try { const { serve } = await import(pathToFileURL(this.server).toString()); me.srv = await serve({ root: this.game, port: 0, host: '127.0.0.1', max: 64 }); } catch (e) { console.error('host:', e.message); throw new Error('Could not start the game server on this PC. Reinstalling the game should fix it.'); } await step();
      let exe; try { exe = await step(tool(this.fetch, this.dir, this.say, me.stop.signal)); } catch (e) { if (gone()) throw e; console.error('host:', e.message); throw new Error('Could not download the connection tool. Check your internet connection and try again.'); }
      this.links(me, exe).catch(e => { if (gone()) return; for (const k of me.kids) k.stop(); console.error('host:', e.message); this.say({ s: 'fail', why: e.message }); }); return { port: me.srv.port };
    } catch (e) { const quiet = gone(); if (this.run === me) this.stop(); else this.end(me); return { error: quiet ? '' : e.message }; }
  }
  async links(me, exe) {
    const t0 = Date.now(), gone = () => me.stop.signal.aborted; let asked = 0;
    while (!gone()) {
      const alive = me.kids.filter(k => !k.dead); if (me.kids.some(k => k.blocked)) throw new Error('The connection tool would not start. Your antivirus may have blocked it.');
      if (asked < this.more.length && (!alive.length || Date.now() - t0 >= this.more[asked])) { asked++; me.kids.push(this.tunnel(me, exe)); }
      else if (!alive.length) throw new Error('Cloudflare did not give out a link just now. Try again in a few minutes.');
      if (Date.now() - t0 > this.limit) throw new Error('Cloudflare never switched the link on. Try again later.');
      await nap(this.every); const ok = await Promise.all(alive.map(k => k.ready && this.works(k))); if (gone()) return; const i = ok.indexOf(true);
      if (i >= 0 && !alive[i].dead) { me.won = alive[i]; for (const k of me.kids) if (k !== me.won) k.stop(); this.say({ s: 'up', url: me.won.url }); return; }
    }
  }
  async works(k) {
    if (await listed(this.fetch, k.url) === false) return false;
    const code = await this.fetch(k.url + '/style.css', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(6000) }).then(r => r.status, () => 0);
    return code === 200 || code === 0 && ++k.unseen >= 5 && await listed(this.fetch, k.url) === true; // in public DNS, though this PC's own can't see it yet: fine for friends
  }
  tunnel(me, exe) {
    const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(TUNNEL_|NO_AUTOUPDATE)/i.test(k)) delete env[k]; env.HOME = env.USERPROFILE = this.dir; // ignore any Cloudflare setup of the player's own
    const p = spawn(exe, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + me.srv.port], { env, cwd: this.dir, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] }), k = { url: '', ready: false, dead: false, blocked: false, unseen: 0, stop() { k.dead = true; try { p.kill(); } catch { /* already gone */ } } }; let text = '';
    p.stderr.setEncoding('utf8'); p.stderr.on('data', d => { if (k.ready) return; text = (text + d).slice(-20000); k.url ||= LINK.exec(text)?.[0] || ''; k.ready = !!k.url && /Registered tunnel connection/.test(text); });
    p.on('error', e => { console.error('host:', e.message); k.dead = k.blocked = true; });
    p.on('exit', c => { const meant = k.dead; k.dead = true; if (meant || me.stop.signal.aborted) return; console.error('host: tunnel ended', c, text.slice(-600)); if (me.won === k) this.say({ s: 'off' }); }); return k;
  }
  end(r) { r.stop.abort(); for (const k of r.kids) k.stop(); r.srv?.close(); }
  stop() { const r = this.run; this.run = null; if (r) this.end(r); }
}
module.exports = { Host, TOOL, LINK };
