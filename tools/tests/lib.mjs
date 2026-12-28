// Shared by the browser tests: opens the game in headless Chromium, starting the dev server if it isn't running. Pictures go to dist/shots.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { spawn } from 'child_process'; import { createRequire } from 'module';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '../..'); let pw; try { pw = await import('playwright'); } catch { pw = createRequire('/')('playwright'); } export const { chromium, devices } = pw.default || pw;
export const S = path.join(root, 'dist/shots/'); fs.mkdirSync(S, { recursive: true });
const up = () => fetch('http://127.0.0.1:8080/').then(r => r.ok, () => false);
if (!await up()) { const p = spawn(process.execPath, [path.join(root, 'tools/serve.mjs'), '8080'], { stdio: 'ignore' }); p.unref(); process.on('exit', () => p.kill()); for (let i = 0; i < 50 && !await up(); i++) await new Promise(r => setTimeout(r, 100)); }
export async function open(opt = {}, vp = { width: 1280, height: 720 }) {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: vp });
  p.on('console', m => { if (m.type() === 'error') console.log('ERR', m.text().slice(0, 600)); }); p.on('pageerror', e => console.log('PAGEERR', e.message, e.stack.slice(0, 500)));
  await p.addInitScript(o => { if (!localStorage.getItem('dmr-opt')) localStorage.setItem('dmr-opt', JSON.stringify(o)); }, { gfx: 'medium', ...opt }); await p.goto('http://127.0.0.1:8080/#test');
  await p.waitForFunction(() => window.__dmr?.mode === 'menu', null, { timeout: 80000 }); await p.evaluate(() => { __dmr.hook.manual = true; }); return { b, p };
}
