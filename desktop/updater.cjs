// Looks for a newer version in the game's GitHub repository, downloads its installer, checks it and hands over to it.
// Anything that goes wrong (offline, slow, bad file) ends in simply playing the version already installed.
const fs = require('fs'), path = require('path'), crypto = require('crypto'), { spawn } = require('child_process');
const REPO = 'https://raw.githubusercontent.com/aidan-mitchell-645/duhallow-rally/main/', FILE = 'DuhallowMultiplaRally-Setup.exe';
const newer = (a, b) => { const p = a.split('.').map(Number), q = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (p[i] !== q[i]) return p[i] > q[i]; return false; };

async function check(fetch, current, wait = 4000) { // the newer release, or null
  const r = await fetch(REPO + 'latest.json?t=' + Date.now(), { cache: 'no-store', signal: AbortSignal.timeout(wait) }); if (!r.ok) return null;
  const j = await r.json(); if (!/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(j.version) || !/^[0-9a-f]{64}$/.test(j.sha256) || !Number.isInteger(j.size) || j.size < 1e6 || j.size > 5e8) return null;
  return newer(j.version, current) ? { version: j.version, sha256: j.sha256, size: j.size } : null;
}
async function fetchFile(fetch, url, want, part, progress, signal, stall = 20000) { // downloads url to part; throws unless it is exactly the file wanted (size, sha256)
  const stop = new AbortController(), kill = () => stop.abort(); signal.addEventListener('abort', kill); if (signal.aborted) kill();
  let t = setTimeout(kill, stall); const out = fs.openSync(part, 'w');
  try {
    const r = await fetch(url, { cache: 'no-store', signal: stop.signal }); if (!r.ok) throw new Error('HTTP ' + r.status);
    const h = crypto.createHash('sha256'), rd = r.body.getReader(); let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (stop.signal.aborted) throw new Error('stopped'); if (done) break; clearTimeout(t); t = setTimeout(kill, stall); n += value.length; if (n > want.size) { kill(); throw new Error('wrong size'); } fs.writeSync(out, value); h.update(value); progress(n / want.size); }
    if (n !== want.size || h.digest('hex') !== want.sha256) throw new Error('the download does not match');
  } finally { clearTimeout(t); signal.removeEventListener('abort', kill); fs.closeSync(out); }
}
async function download(fetch, rel, dir, progress, signal, stall) { // resolves to the checked installer's path
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); const part = path.join(dir, 'setup.part'), f = path.join(dir, FILE);
  await fetchFile(fetch, REPO + FILE + '?v=' + rel.version, rel, part, progress, signal, stall); fs.renameSync(part, f); return f;
}
// a version that has been tried twice without taking hold is left alone
function mayTry(file, version) { try { const j = JSON.parse(fs.readFileSync(file)); return j.version !== version || j.tries < 2; } catch { return true; } }
function noteTry(file, version) { let n = 0; try { const j = JSON.parse(fs.readFileSync(file)); if (j.version === version) n = j.tries; } catch { /* first time */ } fs.writeFileSync(file, JSON.stringify({ version, tries: n + 1 })); }
const install = f => new Promise((ok, no) => { const p = spawn(f, ['/S'], { detached: true, stdio: 'ignore' }); p.once('error', no); p.once('spawn', () => { p.unref(); ok(); }); });

module.exports = { newer, check, fetchFile, download, mayTry, noteTry, install };
