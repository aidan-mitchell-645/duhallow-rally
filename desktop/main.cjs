// Windows/desktop shell: serves the game folder over a private scheme so ES modules load without a web server, and keeps the game up to date.
const { app, BrowserWindow, protocol, net, shell, Menu, ipcMain, powerSaveBlocker } = require('electron'), fs = require('fs'), path = require('path'), { pathToFileURL } = require('url'), U = require('./updater.cjs'), { Host } = require('./host.cjs');
protocol.registerSchemesAsPrivileged([{ scheme: 'game', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);
app.commandLine.appendSwitch('force_high_performance_gpu');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required'); // engine sound even if only a controller was touched
const GAME = 'game://local/index.html', one = app.requestSingleInstanceLock(); let win = null;
if (!one) app.quit(); else app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
if (one) app.whenReady().then(async () => {
  const root = path.join(__dirname, 'game');
  protocol.handle('game', r => { const p = decodeURIComponent(new URL(r.url).pathname), f = p === '/update.html' ? path.join(__dirname, 'update.html') : path.normalize(path.join(root, p)); return f.startsWith(__dirname + path.sep) && (f.startsWith(root + path.sep) || p === '/update.html') ? net.fetch(pathToFileURL(f).toString()) : new Response('', { status: 404 }); });
  Menu.setApplicationMenu(null);
  const w = win = new BrowserWindow({ width: 1600, height: 900, backgroundColor: '#00573f', title: 'Duhallow Multipla Rally', webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true, preload: path.join(__dirname, 'preload.cjs') } });
  w.on('page-title-updated', e => { e.preventDefault(); w.setTitle('Duhallow Multipla Rally ' + app.getVersion()); });
  w.webContents.setWindowOpenHandler(({ url }) => { if (url.startsWith('https://')) shell.openExternal(url); return { action: 'deny' }; });
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('game://')) { e.preventDefault(); if (url.startsWith('https://')) shell.openExternal(url); } });
  w.webContents.on('before-input-event', (e, k) => { if (k.type === 'keyDown' && k.key === 'F11') w.setFullScreen(!w.isFullScreen()); });
  const host = new Host({ fetch: (u, o) => net.fetch(u, o), game: root, server: path.join(__dirname, 'server/server.mjs'), dir: path.join(app.getPath('userData'), 'tunnel'), log: path.join(app.getPath('userData'), 'host-log.txt'), say: m => { if (!w.isDestroyed()) w.webContents.send('host:say', m); } }); let awake = null;
  const sleepy = () => { if (awake !== null) powerSaveBlocker.stop(awake); awake = null; }, ours = e => e.senderFrame?.url.startsWith('game://');
  ipcMain.handle('host:start', async e => { if (!ours(e)) return { error: '' }; const r = await host.start(); if (r.port) { sleepy(); awake = powerSaveBlocker.start('prevent-app-suspension'); } return r; }); // the PC stays awake while friends are on it
  ipcMain.handle('host:stop', e => { if (ours(e)) { sleepy(); host.stop(); } }); w.webContents.on('did-start-loading', () => { sleepy(); host.stop(); }); w.on('closed', () => host.stop()); app.on('will-quit', () => host.quit());
  if (!await update(w).catch(e => { console.error('update:', e.message); return false; }) && !w.isDestroyed() && w.webContents.getURL() !== GAME) w.loadURL(GAME);
});
async function update(w) { // true once the installer has taken over
  const dir = path.join(app.getPath('userData'), 'update'), tries = path.join(app.getPath('userData'), 'update-tries.json');
  if (process.argv.includes('--updated')) { fs.rm(dir, { recursive: true, force: true }, () => { }); return false; }
  if (!fs.existsSync(path.join(path.dirname(process.execPath), 'Uninstall.exe'))) return false; // only a copy that the installer put in place
  const get = (u, o) => net.fetch(u, o), rel = await U.check(get, app.getVersion()); if (!rel || w.isDestroyed() || !U.mayTry(tries, rel.version)) return false;
  const stop = new AbortController(), js = s => w.isDestroyed() || w.webContents.executeJavaScript(s).catch(() => { }), skipped = () => stop.abort();
  await w.loadURL('game://local/update.html'); w.webContents.once('did-start-navigation', skipped); w.once('closed', skipped);
  let shown = 0; const f = await U.download(get, rel, dir, n => { if (Date.now() - shown > 150 || n === 1) { shown = Date.now(); js(`progress(${n}, ${JSON.stringify(rel.version)}, ${rel.size / 1e6})`); } }, stop.signal);
  if (stop.signal.aborted) return false; w.webContents.removeListener('did-start-navigation', skipped);
  U.noteTry(tries, rel.version); await js('installing()'); await U.install(f); setTimeout(() => app.quit(), 700); return true;
}
app.on('window-all-closed', () => app.quit());
