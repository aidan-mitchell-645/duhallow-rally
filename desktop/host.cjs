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
class Host {
  constructor(o) { Object.assign(this, o); this.run = null; } // { fetch, game, server, dir, say }
  async start() {
    this.stop(); const me = this.run = { stop: new AbortController(), kid: null, srv: null }, gone = () => me.stop.signal.aborted;
    const step = async p => { const v = await p; if (gone()) throw new Error('stopped'); return v; };
    try {
      try { const { serve } = await import(pathToFileURL(this.server).toString()); me.srv = await serve({ root: this.game, port: 0, host: '127.0.0.1', max: 64 }); } catch (e) { console.error('host:', e.message); throw new Error('Could not start the game server on this PC. Reinstalling the game should fix it.'); } await step();
      let exe; try { exe = await step(tool(this.fetch, this.dir, this.say, me.stop.signal)); } catch (e) { if (gone()) throw e; console.error('host:', e.message); throw new Error('Could not download the connection tool. Check your internet connection and try again.'); }
      this.say({ s: 'link' }); const url = await step(this.tunnel(me, exe, me.srv.port));
      let up = false; for (let i = 0; i < 12 && !up; i++) { await step(nap(i ? 1500 : 3000)); up = await step(this.fetch(url + '/style.css', { method: 'HEAD', cache: 'no-store', signal: AbortSignal.timeout(4000) }).then(r => r.ok, () => false)); }
      me.up = true; return { url, port: me.srv.port, slow: !up };
    } catch (e) { const quiet = gone(); if (this.run === me) this.stop(); else this.end(me); return { error: quiet ? '' : e.message }; }
  }
  tunnel(me, exe, port) {
    return new Promise((ok, no) => {
      const env = { ...process.env }; for (const k of Object.keys(env)) if (/^(TUNNEL_|NO_AUTOUPDATE)/i.test(k)) delete env[k]; env.HOME = env.USERPROFILE = this.dir; // ignore any Cloudflare setup of the player's own
      const kid = me.kid = spawn(exe, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + port], { env, cwd: this.dir, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] });
      const bad = m => { clearTimeout(t); no(new Error(m)); }, t = setTimeout(() => bad('Could not open a link to your PC. Your network may be blocking it. Try again in a minute.'), 60000); let text = '', url = '';
      kid.stderr.setEncoding('utf8'); kid.stderr.on('data', d => { if (me.up) return; text = (text + d).slice(-20000); url ||= LINK.exec(text)?.[0] || ''; if (url && /Registered tunnel connection/.test(text)) { clearTimeout(t); ok(url); } });
      kid.on('error', e => { console.error('host:', e.message); bad('The connection tool would not start. Your antivirus may have blocked it.'); });
      kid.on('exit', c => { if (!me.stop.signal.aborted) console.error('host: tunnel ended', c, text.slice(-600)); bad('Cloudflare did not give out a link just now. Try again in a minute.'); if (me.up && !me.stop.signal.aborted) this.say({ s: 'off' }); });
    });
  }
  end(r) { r.stop.abort(); try { r.kid?.kill(); } catch { /* already gone */ } r.srv?.close(); }
  stop() { const r = this.run; this.run = null; if (r) this.end(r); }
}
module.exports = { Host, TOOL, LINK };
