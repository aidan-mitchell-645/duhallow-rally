// Used when someone hosts from the Windows game (server.mjs puts it in place of main.js). The big files come from the game's public
// repository instead of through the host's slow free link. Each must match the host's copy exactly; the link itself is the last resort.
(async () => {
  const { from, files } = window.dmrFast, $ = id => document.getElementById(id), got = {}, all = files.reduce((n, f) => n + f.size, 0);
  const go = map => { if (map) { const m = document.createElement('script'); m.type = 'importmap'; m.textContent = JSON.stringify({ imports: map }); document.head.append(m); } const s = document.createElement('script'); s.type = 'module'; s.src = 'js/main.js'; document.body.append(s); };
  if (!HTMLScriptElement.supports?.('importmap') || !window.crypto?.subtle) return go();
  const show = () => { const n = files.reduce((t, f) => t + Math.min(f.size, got[f.path] || 0), 0); $('loadbar').style.width = Math.round(4 + n / all * 88) + '%'; $('loadmsg').textContent = `Getting the map, ${Math.round(n / all * 100)}%`; };
  async function get(f, base) {
    const stop = new AbortController(); let t = setTimeout(() => stop.abort(), base ? 9000 : 60000);
    try {
      const r = await fetch(base + f.path, { signal: stop.signal, ...(base ? { credentials: 'omit', referrerPolicy: 'no-referrer' } : {}) }); if (!r.ok || !r.body) throw new Error(String(r.status)); const rd = r.body.getReader(), all = new Uint8Array(f.size); let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; clearTimeout(t); t = setTimeout(() => stop.abort(), base ? 9000 : 60000); if (n + value.length > f.size) throw new Error('not the same file'); all.set(value, n); got[f.path] = n += value.length; show(); }
      if (base && (n !== f.size || btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256', all)))) !== f.sha)) throw new Error('not the same file'); return new TextDecoder().decode(all.subarray(0, n)); // checked here, not with fetch's integrity, which gives nothing until the whole file is in
    } finally { clearTimeout(t); }
  }
  async function any(f) { for (const base of [...from, '']) try { return await get(f, base); } catch (e) { console.warn(f.path, base || 'host', e.message); got[f.path] = 0; } return null; }
  show(); const texts = await Promise.all(files.map(any)), map = {}, url = {};
  files.forEach((f, i) => { if (texts[i] === null) return; let t = texts[i]; for (const n of f.uses || []) { if (!url[n]) return; t = t.replaceAll(`"./${n.split('/').pop()}"`, `"${url[n]}"`); } url[f.path] = URL.createObjectURL(new Blob([t], { type: 'text/javascript' })); map['./' + f.path] = url[f.path]; }); // files are listed after the ones they use
  $('loadmsg').textContent = 'Loading the barony'; go(map);
})();
