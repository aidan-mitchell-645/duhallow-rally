import * as THREE from '../lib/three.module.min.js';
import * as C from './core.js';
import { Scenery } from './scenery.js';
import { setNight } from './towns.js';
import { makeCar, makeArm, PAINTS } from './car.js';
import { Car, SPECS, bump } from './physics.js';
import { Route, Rival, NAMES, LEVELS, autopilot } from './race.js';
import { Sound } from './audio.js';
import { canvasTex } from './geo.js';
import * as Nav from './padnav.js';
import * as Plan from './plan.js';
import { Session, Remote, newCode, readCode, serverUrl, onClaude } from './net.js';
const { W, P, strokes } = C, $ = id => document.getElementById(id), rad = Math.PI / 180;
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('dmr-' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('dmr-' + k, JSON.stringify(v)); } catch { /* private window */ } } };
const isTouch = matchMedia('(pointer:coarse)').matches;
const opt = Object.assign({ nick: '', route: 'kanturk-newmarket', spec: 'race', paint: 0, weather: 'bright', level: 'medium', box: 'auto', gfx: isTouch ? 'phone' : 'medium' }, store.get('opt', {}));
const WEATHER = {
  bright: { n: 'Bright spells', top: '#3f7fc0', hor: '#c3d9e6', sun: '#fff1d6', si: 2.5, amb: 1.25, gnd: '#7d8a5c', dir: [-.5, .62, .45], fog: [1500, 14000], wet: 0, cloud: .52 },
  soft: { n: 'Soft day', top: '#8b989f', hor: '#b9c2c4', sun: '#dfe6e8', si: .7, amb: 2.1, gnd: '#74806a', dir: [-.2, .9, .3], fog: [120, 3600], wet: 1, cloud: 1 },
  evening: { n: 'Evening', top: '#3d5c93', hor: '#f0bd86', sun: '#ffb469', si: 2.4, amb: .95, gnd: '#6a6248', dir: [-.85, .2, .2], fog: [900, 12000], wet: 0, cloud: .45 },
  night: { n: 'Night', top: '#070c18', hor: '#18233a', sun: '#8fa8d8', si: .32, amb: .34, gnd: '#1a2020', dir: [.4, .6, -.5], fog: [250, 5500], wet: 0, cloud: .3 },
};
const GFX = { phone: { n: 'Phone', R: 1, far: 6500, px: 1.5, sh: 0, fp: 512 }, low: { n: 'Low', R: 1, far: 8000, px: 1, sh: 0 }, medium: { n: 'Medium', R: 2, far: 13000, px: 1.25, sh: 1024 }, high: { n: 'High', R: 3, far: 18000, px: 2, sh: 2048 } };

// ---- scene ----
const canvas = $('view'), renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }), scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .3, 20000);
renderer.shadowMap.type = THREE.PCFShadowMap; scene.fog = new THREE.Fog(0xffffff, 100, 9000);
const hemi = new THREE.HemisphereLight(0xffffff, 0x777755, 1), sun = new THREE.DirectionalLight(0xffffff, 2); scene.add(hemi, sun, sun.target); sun.shadow.camera.near = 10; sun.shadow.camera.far = 420; sun.shadow.bias = -.0006; sun.shadow.normalBias = .05;
const beam = new THREE.SpotLight(0xfff3d8, 0, 130, .5, .55, 1.1); scene.add(beam, beam.target);
const sky = new THREE.Mesh(new THREE.SphereGeometry(15000, 32, 20), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sun: { value: new THREE.Color() }, dir: { value: new THREE.Vector3() }, cl: { value: .5 }, t: { value: 0 }, night: { value: 0 } },
  vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader: `varying vec3 d;uniform vec3 top,hor,sun,dir;uniform float cl,t,night;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+1.),f.x),f.y);}
float f(vec2 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n(p);p=p*2.03+7.;a*=.5;}return s;}
void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(hor,top,pow(y,.55));float s=max(dot(v,dir),0.);c+=sun*(pow(s,350.)*1.6+pow(s,9.)*.16)*(1.-night*.4);
if(v.y>.012){vec2 p=v.xz/(v.y+.09)*1.25+t*.004;float q=f(p),e=f(p+dir.xz*.16);float m=smoothstep(1.-cl*.86,1.-cl*.86+.27,q+.18);vec3 k=mix(hor*.72,mix(vec3(1.),sun,.35),clamp(.62+(q-e)*2.6,0.,1.));k=mix(k,hor*.55,night);c=mix(c,k,m*smoothstep(.012,.14,v.y)*.93);c+=night*step(.9985,h(floor(v.xz/(v.y+.4)*230.)))*(1.-m)*.7;}
gl_FragColor=vec4(c,1.);
#include <colorspace_fragment>
}` })); sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
// rain streaks and dust share a simple particle set each
const rain = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xc9d4da, transparent: true, opacity: .32, fog: false })); rain.frustumCulled = false; { const p = new Float32Array(900 * 6); rain.geometry.setAttribute('position', new THREE.BufferAttribute(p, 3)); rain.seed = Array.from({ length: 900 }, () => [Math.random() * 30, Math.random() * 14, Math.random() * 30]); } scene.add(rain);
const DN = 90; function makeDust() { const dust = new THREE.Points(new THREE.BufferGeometry(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color('#b9ad92') } }, vertexShader: 'attribute float a;varying float o;void main(){o=a;vec4 p=modelViewMatrix*vec4(position,1.);gl_PointSize=(1.6-a)*900./-p.z;gl_Position=projectionMatrix*p;}', fragmentShader: 'uniform vec3 c;varying float o;void main(){float r=length(gl_PointCoord-.5);if(r>.5||o<=0.)discard;gl_FragColor=vec4(c,(.5-r)*o*.7);\n#include <colorspace_fragment>\n}' })); dust.frustumCulled = false; dust.p = new Float32Array(DN * 3); dust.a = new Float32Array(DN); dust.n = 0; dust.geometry.setAttribute('position', new THREE.BufferAttribute(dust.p, 3)); dust.geometry.setAttribute('a', new THREE.BufferAttribute(dust.a, 1)); scene.add(dust); dust.org = [0, 0, 0]; return dust; }

const scenery = new Scenery(scene), sound = new Sound(), routes = W.routes.map(r => new Route(r)), byId = Object.fromEntries(routes.map(r => [r.id, r]));
const made = new Map(); // custom races worked out so far: id to Route, or to { error }
function planned(id) { let r = made.get(id); if (!r) { const p = Plan.plan(id); r = p.error ? p : new Route(p); if (made.size > 30) made.delete(made.keys().next().value); made.set(id, r); } return r; }
const routeOf = id => byId[id] || (Plan.isCustom(id) && !planned(id).error ? planned(id) : undefined);
let rivals = [], mode = 'load', wx = WEATHER.bright, route = null, count = 0, demo = null, clock = 0;
// ---- players ----
// One to four people play on this machine. The names below always describe the player being worked on;
// use(p) puts them away in the old player and takes out p's. Outside the loops that is player one.
let car, mine, dust, h, mini, me, cp, box, prog = 0, best = 0, time = 0, finish = 0, camMode = 0, msgT = 0, offT = 0, lookBack = false, snap = true, cyaw = 0, shake = 0, note = null, hudT = 0;
const hudOf = root => { const o = { root }; for (const e of root.querySelectorAll('[id]')) o[e.id] = e; return o; };
const HUD0 = $('hud').cloneNode(true);
function makePlayer(i, src = null) { // later players get their own copy of the dials, so its ids are only ever looked up inside it
  const root = i ? HUD0.cloneNode(true) : $('hud'); if (i) $('hud').parentNode.insertBefore(root, $('touch')); const q = hudOf(root);
  return { i, src, car: new Car('race'), mine: null, dust: makeDust(), h: q, mini: q.mini.getContext('2d'), me: { s: 0, v: 0, off: 0 }, cp: new THREE.Vector3(), box: [0, 0, innerWidth, innerHeight], prog: 0, best: 0, time: 0, finish: 0, camMode: 0, msgT: 0, offT: 0, lookBack: false, snap: true, cyaw: 0, shake: 0, note: null, hudT: 0 };
}
const players = [makePlayer(0)]; let cur = null;
const sync = () => Object.assign(cur, { mine, prog, best, time, finish, camMode, msgT, offT, lookBack, snap, cyaw, shake, note, hudT });
function use(p) { if (cur === p) return p; if (cur) sync(); ({ car, mine, dust, h, mini, me, cp, box, prog, best, time, finish, camMode, msgT, offT, lookBack, snap, cyaw, shake, note, hudT } = p); cur = p; return p; }
use(players[0]);
const each = f => { for (const p of players) f(use(p), p.i); use(players[0]); };
function setPlayers(list) { // list: who sits where, or null for one player
  use(players[0]); for (const p of players.splice(1)) { scene.remove(p.mine.root, p.dust); p.dust.geometry.dispose(); p.dust.material.dispose(); p.h.root.remove(); }
  split = list; Object.assign(players[0], { src: null }, list?.[0]); (list || []).slice(1).forEach((q, i) => players.push(Object.assign(makePlayer(i + 1), q))); if (gfxFor !== players.length) setGfx(opt.gfx); else size();
}
let split = null, over = false, raceT = 0, endAt = 0, gfxFor = 1;
const ended = () => split ? over : finish;
function setWeather(k) {
  wx = WEATHER[k] || WEATHER.bright; const u = sky.material.uniforms; u.top.value.set(wx.top); u.hor.value.set(wx.hor); u.sun.value.set(wx.sun); u.dir.value.set(...wx.dir).normalize(); u.cl.value = wx.cloud; u.night.value = k === 'night' ? 1 : 0; setNight(k === 'night' ? 1 : wx.wet > 0 ? .3 : 0);
  scene.fog.color.set(wx.hor); scene.fog.near = wx.fog[0]; scene.fog.far = wx.fog[1]; hemi.color.set(wx.top).lerp(new THREE.Color('#fff'), .6); hemi.groundColor.set(wx.gnd); hemi.intensity = wx.amb; sun.color.set(wx.sun); sun.intensity = wx.si; rain.visible = wx.wet > 0; beam.intensity = k === 'night' ? 260 : 0; for (const p of players) p.car.wet = wx.wet;
}
// every extra view draws the whole scene again, so shared screens get a little less of it
const gfxNow = () => { const g = GFX[opt.gfx] || GFX.medium, n = players.length; return n < 2 ? g : { ...g, R: Math.min(g.R, n > 2 ? 1 : 2), sh: n > 2 ? 0 : Math.min(g.sh, 1024), px: Math.min(g.px, n > 2 ? 1.25 : 1.5) }; };
function setGfx(k) { if (GFX[k]) opt.gfx = k; const g = gfxNow(); gfxFor = players.length; scenery.R = g.R; scenery.farR = g.far; scenery.farPx = g.fp || 1024; res = 1; scenery.centers = []; renderer.shadowMap.enabled = g.sh > 0; sun.castShadow = g.sh > 0; sun.shadow.mapSize.set(g.sh || 512, g.sh || 512); sun.shadow.map?.dispose(); sun.shadow.map = null; scene.traverse(m => { if (m.material) m.material.needsUpdate = true; }); size(); }
let res = 1, slow = 0; // res drops by itself on a device that can't keep up
const fov = f => { const a = box[2] / box[3]; if (a > 2.4) f *= .8; return a >= 1.1 ? f : Math.min(88, 2 * Math.atan(Math.tan(f * rad / 2) * 1.1 / Math.max(a, .55)) / rad); };
function size() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, gfxNow().px) * res); renderer.setSize(w, h, false); layout(w, h); if (!$('big').hidden) drawBig(); if (!$('plan').hidden) drawPlan(); }
function layout(w, hh) { // two share top and bottom (side by side on very wide screens); three or four take a quarter each
  const n = players.length, side = n === 2 && w / hh > 2.1, cols = n > 2 || side ? 2 : 1, rows = n > 2 || (n === 2 && !side) ? 2 : 1, W2 = w / cols, H2 = hh / rows;
  for (const p of players) {
    const b = p.box = [p.i % cols * W2, Math.floor(p.i / cols) * H2, W2, H2]; if (p === cur) box = b; const s = p.h.root.style;
    if (n === 1) { s.cssText = ''; p.h.root.classList.remove('part'); continue; } const k = Math.max(.42, Math.min(1, W2 / 860, H2 / 500)); p.h.root.classList.add('part');
    s.cssText = `inset:auto;left:${b[0]}px;top:${b[1]}px;width:${W2 / k}px;height:${H2 / k}px;transform:scale(${k});transform-origin:0 0;--pc:${PAINTS[p.paint]?.[1] || '#fff'}`;
  }
  const q = $('quad'); q.hidden = n !== 3; if (n === 3) { const d = Math.min(devicePixelRatio || 1, 2); q.width = W2 * d; q.height = H2 * d; q.base = null; }
}
addEventListener('resize', size);

// ---- input ----
const keys = {}; let pressed = {};
const typing = e => e.target.closest?.('button,a') && (e.code === 'Space' || e.code === 'Enter');
addEventListener('keydown', e => { if (typing(e)) return; if (!e.repeat) { keys[e.code] = true; pressed[e.code] = true; if (split && e.code !== 'Escape') { const p = players.find(q => q.src === 'keys'); if (p) { use(p); hot(e.code); use(players[0]); } } else hot(e.code); } if (mode !== 'menu' && /^(Arrow|Space|Tab)/.test(e.code)) e.preventDefault(); });
addEventListener('keyup', e => { keys[e.code] = false; }); addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
// Controllers. A press counts once, however often we look; `hits` is refreshed once per frame.
const padPrev = {}, padHits = {}; let pads = [], myPad = -1, padUI = false; // myPad: the controller last pressed, which is the one that drives in solo
function readPads() { let l = []; try { l = [...(navigator.getGamepads?.() || [])].filter(p => p?.connected); } catch { /* the page we sit in may not allow controllers */ } pads = l; for (const g of l) { const b = g.buttons.map(q => q.value > .5 || q.pressed), was = padPrev[g.index] || b; padHits[g.index] = b.map((v, i) => v && !was[i]); padPrev[g.index] = b; } for (const k in padPrev) if (!l.some(g => g.index === +k)) { delete padPrev[k]; delete padHits[k]; }
  for (const g of l) if (padHits[g.index].some(Boolean)) { if (sound.c?.state === 'suspended') sound.start(); if (myPad !== g.index || !padUI) { myPad = g.index; padLook(true); } } if (padUI && !l.length) padLook(false); }
const anyHit = i => pads.find(g => padHits[g.index]?.[i]), myGp = () => pads.find(g => g.index === myPad) || pads[0];
function padLook(on) { // highlight and button names appear once a controller is used, and go when the mouse is
  padUI = on; document.body.classList.toggle('padon', on); if (!on) return; const n = Nav.names(myGp()), put = (id, l) => $(id).replaceChildren(...l.flatMap(([k, t], i) => { const b = document.createElement('b'); b.textContent = k; return [i ? ', ' : '', b, ' ' + t]; }), '.');
  put('pkeys', [['D-pad or left stick', 'move'], [n.a, 'choose'], [n.lb + ' / ' + n.rb, 'change race'], [n.start, 'start']]); $('pkeys').append(' Driving: '); const d = document.createElement('span'); d.id = 'pdrive'; $('pkeys').append(d); put('pdrive', [[n.rt, 'go'], [n.lt, 'brake'], ['left stick', 'steer'], [n.a, 'handbrake'], [n.b, 'back on the road'], [n.y, 'camera'], [n.x, 'horn'], ['D-pad up', 'scan'], [n.view, 'map'], [n.start, 'pause']]);
  put('stip', [['D-pad', 'paint and car'], [n.lb + ' / ' + n.rb, 'race'], [n.y, 'weather'], [n.x, 'rivals'], [n.view, 'keyboard player'], [n.b, 'leave'], [n.start, 'go']]); put('osktip', [[n.a, 'type'], [n.x, 'delete'], [n.start, 'done']]);
}
for (const e of ['pointerdown', 'pointermove']) addEventListener(e, v => { if (padUI && (e === 'pointerdown' || Math.hypot(v.movementX, v.movementY) > 3)) padLook(false); });

function padInto(o, g) { // Xbox names: A handbrake, B reset, X horn, Y view, bumpers gears, triggers pedals
  const b = i => g.buttons[i]?.value || 0, hit = i => padHits[g.index]?.[i], x = g.axes[0] || 0; if (Math.abs(x) > .09) { o.steer = -Math.sign(x) * Math.pow((Math.abs(x) - .09) / .91, 1.5); o.analog = true; } else if (b(14) || b(15)) o.steer = (b(14) > .5) - (b(15) > .5);
  o.throttle = Math.max(o.throttle, b(7)); o.brake = Math.max(o.brake, b(6)); o.hand = o.hand || b(0) > .5; o.up = o.up || hit(5); o.down = o.down || hit(4); if (hit(9)) hot('Escape'); if (hit(3)) hot('KeyC'); if (hit(1)) hot('KeyR'); if (hit(8)) hot('KeyM'); if (hit(2)) hot('KeyH'); if (hit(12)) hot('KeyF');
}
// ---- touch: a sliding thumb steers, buttons for the pedals ----
const tch = { on: false, steer: 0, gas: 0, brake: 0, hand: 0 };
function touchOn() { if (tch.on) return; tch.on = true; document.body.classList.add('touch'); $('touch').hidden = mode !== 'drive'; }
if (isTouch) touchOn(); addEventListener('touchstart', touchOn, { once: true, passive: true });
{
  const z = $('steer'), k = $('knob'); let id = null, x0 = 0; const R = 62;
  z.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; x0 = e.clientX; try { z.setPointerCapture(id); } catch { /* already lifted */ } const r = z.getBoundingClientRect(), b = z.firstElementChild; b.style.left = e.clientX - r.left + 'px'; b.style.top = Math.min(r.height - 44, Math.max(44, e.clientY - r.top)) + 'px'; e.preventDefault(); });
  z.addEventListener('pointermove', e => { if (e.pointerId !== id) return; let d = (e.clientX - x0) / R; if (Math.abs(d) > 1) { x0 = e.clientX - Math.sign(d) * R; d = Math.sign(d); } tch.steer = Math.abs(d) < .05 ? 0 : d; k.style.transform = `translateX(${d * R}px)`; });
  const up = e => { if (e.pointerId !== id) return; id = null; tch.steer = 0; k.style.transform = ''; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) z.addEventListener(n, up);
  for (const b of document.querySelectorAll('[data-t]')) { const n = b.dataset.t, off = () => { tch[n] = 0; b.classList.remove('dn'); }; b.addEventListener('pointerdown', e => { tch[n] = 1; b.classList.add('dn'); try { b.setPointerCapture(e.pointerId); } catch { /* already lifted */ } e.preventDefault(); }); for (const q of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(q, off); }
  for (const b of document.querySelectorAll('[data-k]')) b.addEventListener('pointerdown', e => { pressed[b.dataset.k] = true; e.preventDefault(); });
  for (const b of document.querySelectorAll('[data-h]')) b.addEventListener('click', () => { hot(b.dataset.h); b.blur(); });
  $('touch').addEventListener('contextmenu', e => e.preventDefault());
}
const calm = () => { tch.steer = tch.gas = tch.brake = tch.hand = 0; };
function wide() { if (!tch.on) return; const d = document.documentElement; try { d.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => { }); } catch { /* not allowed here */ } }
const still = () => ({ throttle: 0, brake: 0, steer: 0, hand: false });
function fromKeys() { const k = (...c) => c.some(x => keys[x]) ? 1 : 0; lookBack = !!keys.KeyB; return { throttle: k('KeyW', 'ArrowUp'), brake: k('KeyS', 'ArrowDown'), steer: k('KeyA', 'ArrowLeft') - k('KeyD', 'ArrowRight'), hand: !!k('Space'), up: pressed.KeyE, down: pressed.KeyQ }; }
function inputs() { // one entry per player
  let l;
  if (split) { l = []; each(p => { let o = still(); if (p.src === 'keys') o = fromKeys(); else { const g = pads.find(q => q.index === p.src); if (g) padInto(o, g); else if (mode === 'drive') { lost = p; } } l.push(o); }); if (lost && mode === 'drive') pause(true); }
  else {
    const o = fromKeys(); const g = myGp(); if (g) padInto(o, g);
    if (tch.on) { o.throttle = Math.max(o.throttle, tch.gas); o.brake = Math.max(o.brake, tch.brake); o.hand = o.hand || !!tch.hand; if (tch.steer) { o.steer = -Math.sign(tch.steer) * Math.pow(Math.abs(tch.steer), 1.35); o.analog = true; } }
    l = [o];
  }
  pressed = {}; return l;
}
let lost = null, cardAt = 0; // lost: a player whose controller has gone
function padCard() { // work the pause and results card from any controller
  if (!$('plan').hidden && !lost) { if (picking) padPlan(); else padScreens(); cardAt = performance.now() - 450; return; }
  if (lost) { const g = pads.find(q => q.index === lost.src) || pads.find(q => !players.some(p => p.src === q.index) && padHits[q.index]?.some(Boolean)); if (!g) return; lost.src = g.index; if (split?.[lost.i]) split[lost.i].src = g.index; lost = null; pause(true); return; }
  const d = Nav.direction(pads); if (performance.now() - cardAt < 700) return; if ((anyHit(9) || anyHit(1)) && !ended()) return pause(false);
  if (d) Nav.move($('pause'), d, $('resume')); if (anyHit(0)) (Nav.current($('pause')) || $('resume')).click();
}
let curX = 0, curY = 0;
function padMap(dt) { // the big map: steer the ring with the stick or D-pad, then go there
  const cur = $('bigcur'), free = !route; cur.hidden = !free || !padUI; const g = myGp(); if (!g) return;
  if (free) { const b = i => g.buttons[i]?.value || 0, a = i => Math.abs(g.axes[i] || 0) > .15 ? g.axes[i] : 0, v = innerWidth * .45 * dt; curX = clampTo(curX + (a(0) + b(15) - b(14)) * v, innerWidth); curY = clampTo(curY + (a(1) + b(13) - b(12)) * v, innerHeight); cur.style.left = curX + 'px'; cur.style.top = curY + 'px'; }
  if (anyHit(1) || anyHit(8) || anyHit(9) || (!free && anyHit(0))) showBig(false); else if (anyHit(2) && raceHere()) $('bigrace').click(); else if (anyHit(0)) goMap(curX, curY).catch(console.error); for (const k in padHits) padHits[k] = [];
}
const clampTo = (v, m) => Math.max(10, Math.min(m - 10, v));
function hot(c) {
  if (c === 'Escape') { if (!$('plan').hidden) return showPlan(false); if (!$('big').hidden) return showBig(false); if (mode === 'drive') pause(true); else if (mode === 'pause' && !ended() && !lost) pause(false); else if (!$('split').hidden) showSplit(false); }
  if (mode !== 'drive') return; if (c === 'KeyC') camMode = (camMode + 1) % 4; if (c === 'KeyM' && !split) showBig($('big').hidden); if (c === 'KeyR') recover(); if (c === 'KeyH') sound.tone([415, 523], .45, .1, 'sawtooth'); if (c === 'KeyF') scan();
}
let scans = 0; const seenScan = new Map(); // how many scans each online player has done
function scan() { // salute the other drivers; those close by return it
  if (!mine.scan()) return; if (mp && session) session.send({ h: ++scans });
  for (const r of rivals) if (!r.play && !r.gone && Math.hypot(r.x - car.x, r.z - car.z) < 35) r.mesh.scan(.5 + Math.random() * .8);
}
const ownArm = makeArm(); ownArm.act(0); scene.add(ownArm.root); // seen from the driver's seat
function recover() { // back onto the route, or the nearest road when roaming
  let p; if (route) { const q = route.at(Math.max(2, best - 3)); p = [q.x, q.z, q.yaw]; if (!count && !finish) { time += 2; if (mp) mp.t0 -= 2000; } } else p = roadNear(car.x, car.z, car.yaw); car.reset(...p); if (route) prog = best; offT = 0; snap = true;
}
function roadNear(x, z, yaw = null) {
  let m = 1e9, r = [x, z, 0]; for (const s of strokes) if (s.cls < 4) for (let i = s.s; i < s.s + s.n - 1; i++) { const d = Math.hypot(P.x[i] - x, P.z[i] - z); if (d < m) { m = d; const dx = P.x[i + 1] - P.x[i], dz = P.z[i + 1] - P.z[i]; let a = Math.atan2(dx, dz); if (yaw !== null && Math.cos(a - yaw) < 0) a += Math.PI; const o = s.w / 4; r = [P.x[i] + Math.cos(a) * o, P.z[i] - Math.sin(a) * o, a]; } } return r;
}

// ---- starting and ending ----
let banners = [];
function banner(d, big, small, chk) { // gantry across the road
  const a = route.at(d), w = a.w + 3.4, g = new THREE.Group(), t = canvasTex(1024, 128, (c, W_, H_) => { c.fillStyle = chk ? '#111' : '#00573f'; c.fillRect(0, 0, W_, H_); if (chk) { c.fillStyle = '#fff'; for (let x = 0; x < 8; x++) for (let y = 0; y < 4; y++) if ((x + y) % 2) for (const o of [0, W_ - 256]) c.fillRect(o + x * 32, y * 32, 32, 32); } c.fillStyle = chk ? '#ffc726' : '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '900 66px Overpass,Arial'; c.fillText(big, W_ / 2, 46); c.font = '700 36px Overpass,Arial'; c.fillText(small, W_ / 2, 101); }, false), m = new THREE.MeshLambertMaterial({ map: t }), pm = new THREE.MeshLambertMaterial({ color: '#d8dad6' });
  for (const s of [0, 1]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 8), m); q.position.y = 4.9; q.rotation.y = s * Math.PI; q.position.z = s ? -.04 : .04; g.add(q); } for (const s of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.08, .08, 7), pm); p.position.set(s * w / 2, 2.2, 0); p.castShadow = true; g.add(p); } g.position.set(a.x, a.y, a.z); g.rotation.y = a.yaw; scene.add(g); banners.push(g);
}
const clearRivals = () => { quadT = 0; $('quad').base = null; for (const b of banners) scene.remove(b); banners = []; for (const r of rivals) { scene.remove(r.mesh.root); } rivals = []; };
function newMine() { if (mine) scene.remove(mine.root); const sp = split ? cur.spec : opt.spec; mine = makeCar({ color: PAINTS[split ? cur.paint : opt.paint][1], race: sp === 'race', num: split ? cur.i + 1 : 6 }); if (split) { mine.tag = tag('Player ' + (cur.i + 1)); mine.root.add(mine.tag); } scene.add(mine.root); car.s = SPECS[sp]; }
async function loadArea(x, z, msg) { mode = 'load'; $('load').hidden = false; $('loadmsg').textContent = msg; const n = (2 * scenery.R + 1) ** 2; for (let left = 1; left || scenery.farMissing;) { left = scenery.update(x, z, 60); $('loadbar').style.width = Math.round(100 - left / n * 92) + '%'; await new Promise(r => setTimeout(r)); } $('load').hidden = true; }
async function start(free, g = null, who = null, late = false) {
  mode = 'load'; setPlayers(who); lost = null; over = false; raceT = endAt = 0; sound.start(); store.set('opt', opt); showMenu(false); $('net').hidden = $('split').hidden = true; $('pause').hidden = $('plan').hidden = true; $('big').hidden = true; calm(); mp = g ? { seq: g.seq, up: false, went: false, t0: 0 } : null; clearRivals(); setWeather(g ? g.w : opt.weather); each(() => { newMine(); finish = 0; time = 0; best = prog = 0; msgT = 0; note = null; h.msg.textContent = ''; car.auto = opt.box === 'auto'; });
  if (free) { route = null; const k = W.poi.find(p => p.n === 'Kanturk' && p.k === 'town'), p = roadNear(k.x, k.z); if (g) { const n = Math.max(0, session.players().findIndex(q => q.me)) * 9, a = p[2]; p[0] -= Math.sin(a) * n; p[1] -= Math.cos(a) * n; const q = roadNear(p[0], p[1], a); p.splice(0, 3, ...q); } await loadArea(p[0], p[1], 'Heading for Kanturk'); count = 0; each((q, i) => { car.reset(...(i ? roadNear(p[0] - Math.sin(p[2]) * 9 * i, p[1] - Math.cos(p[2]) * 9 * i, p[2]) : p)); say('Off you go', split ? '' : padUI ? `Press ${Nav.names(myGp()).view} for the map, where you can jump anywhere` : tch.on ? 'Open the map and tap anywhere to jump there' : 'Press M for the map and click anywhere to jump there', 4); }); }
  else {
    route = routeOf(g ? g.r : opt.route); const s0 = 62, a = route.at(s0); await loadArea(a.x, a.z, 'Driving out to ' + route.a);
    const nr = g || (split && opt.srivals === 'none') ? 0 : 6 - players.length, used = split ? players.map(p => p.paint) : [+opt.paint], free8 = PAINTS.map((_, i) => (used[0] + i) % PAINTS.length).filter(i => !used.includes(i)), lvl = split ? opt.srivals : opt.level, rsp = split ? players[0].spec : opt.spec;
    NAMES.slice(0, nr).forEach((_, n) => { const r = new Rival(route, n, NAMES[n], lvl, SPECS[rsp], wx.wet); r.place(s0 - n * 9.5); r.mesh = makeCar({ color: PAINTS[free8[n % free8.length]][1], race: rsp === 'race', num: [7, 11, 23, 42, 99][n] }); scene.add(r.mesh.root); rivals.push(r); });
    const n = g ? Math.max(0, g.grid.indexOf(session.players().find(q => q.me)?.id)) : 0, sg = g ? s0 - 2 - n * 7.5 : s0 - 47.5, q = route.at(sg), sd = g && n % 2 ? -.9 : .9; car.reset(q.x + Math.cos(q.yaw) * sd, q.z - Math.sin(q.yaw) * sd, q.yaw); prog = best = sg; count = 3.999;
    if (late) { const l = racing(g).map(p => p.p[7]), at = l.length ? Math.max(sg, Math.min(route.end - 200, Math.min(...l) - 25)) : sg, q = route.at(at); if (at > sg + 200) await loadArea(q.x, q.z, 'Catching up'); car.reset(q.x + Math.cos(q.yaw) * .9, q.z - Math.sin(q.yaw) * .9, q.yaw); prog = best = at; count = 0; }
    if (split) each((p, i) => { const n = nr + i, d = s0 - n * 9.5, q = route.at(d), sd = n % 2 ? -.9 : .9; car.reset(q.x + Math.cos(q.yaw) * sd, q.z - Math.sin(q.yaw) * sd, q.yaw); prog = best = d; });
    banner(s0 + 4, 'TÚS', route.a + ' to ' + route.b, false); banner(route.end, 'CRÍOCH', route.b, true);
  }
  each(p => { h.root.hidden = false; h.race.hidden = !route; snap = true; }); $('touch').hidden = !tch.on || !!split; $('tshift').hidden = car.auto; mode = 'drive'; if (mp) { mp.up = true; if (free) mp.went = true; else if (late) { mp.went = true; mp.t0 = performance.now() - Math.max(0, Math.min(36e5, Date.now() - g.at)); say('Go on!', '', 1.5); } else say('Waiting', 'for the others to load', 60); netTick(); }
}
function say(t, sub = '', secs = 2) { const m = h.msg; m.textContent = t; if (sub) { const s = document.createElement('small'); s.textContent = sub; m.append(s); } msgT = secs; }
const fmt = t => Math.floor(t / 60) + ':' + (t % 60).toFixed(1).padStart(4, '0');
const raceHere = () => !route && (!mp || !!session?.host); // free driving, and the one who decides what's next
function pause(on) { calm(); pressed = {}; mode = on ? 'pause' : 'drive'; cardAt = performance.now(); const fin = ended(); $('touch').hidden = on || !tch.on || !!split; $('again').textContent = mp ? 'Back to the lobby' : 'Restart'; $('quit').textContent = mp ? 'Leave the game' : 'Back to menu'; $('pause').hidden = !on; $('prace').hidden = !raceHere(); $('pt').textContent = lost ? `Player ${lost.i + 1}'s controller is gone` : split && fin ? over : fin ? place(finish) : mp ? 'The race goes on' : 'Paused'; $('resume').textContent = fin ? 'Drive on from here' : 'Keep driving'; $('resume').disabled = !!lost; if (!fin) $('res').textContent = lost ? 'Plug it back in, or press any button on another one to take over.' : ''; if (on) $('resume').focus(); else document.activeElement?.blur(); }
const place = (n, of = 6) => of > 1 && n === of ? 'Last' : ['', 'First, fair play', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth', 'Seventh', 'Eighth'][n];
function results() { // online: times come in as the others finish
  const rows = session ? session.players().map(p => ({ n: p.me ? 'You' : p.name, me: p.me, t: p.me ? time : p.fin[0] === mp.seq ? p.fin[1] : 0, in: p.me || p.ps === mp.seq || p.fin[0] === mp.seq })).filter(r => r.in).sort((a, b) => (a.t || 1e9) - (b.t || 1e9)) : [{ n: 'You', me: 1, t: time }];
  finish = Math.max(1, rows.findIndex(r => r.me) + 1); $('pt').textContent = place(finish, rows.length); const ol = document.createElement('ol'); rows.forEach((r, i) => { const li = document.createElement('li'); if (r.me) li.className = 'me'; for (const x of [r.t ? i + 1 : '', r.n, r.t ? fmt(r.t) : 'driving']) { const s = document.createElement('span'); s.textContent = x; li.append(s); } ol.append(li); }); $('res').replaceChildren(ol);
}
const table = rows => { const ol = document.createElement('ol'); for (const r of rows) { const li = document.createElement('li'); if (r.me) li.className = 'me'; for (const x of r.c) { const s = document.createElement('span'); s.textContent = x; li.append(s); } ol.append(li); } return ol; };
const GRACE = 90; // seconds the rest have to get home once the first player is in
function endSplit() { // everyone is home, or out of time
  if (over) return; sync(); const rows = [...players.map(p => ({ n: 'Player ' + (p.i + 1), me: 1, t: p.finish ? p.time : 0, s: p.prog })), ...rivals.map(r => ({ n: r.name, t: r.done || raceT + route.prof_t(r), s: r.s }))].sort((a, b) => (a.t || 1e9) - (b.t || 1e9) || b.s - a.s);
  over = rows[0].n + ' wins'; $('res').replaceChildren(table(rows.map((r, i) => ({ me: r.me, c: [i + 1, r.n, r.t ? fmt(r.t) : 'not home'] })))); setTimeout(() => { if (mode === 'drive' && over) pause(true); }, 2600);
}
function finished() {
  if (split) {
    finish = 1; sound.tone([523, 659, 784], .7, .09, 'triangle'); say('Finished', fmt(time), 5); const p = cur; sync(); const left = players.filter(q => !q.finish);
    if (!left.length) endSplit(); else if (!endAt) { endAt = raceT + GRACE; for (const q of left) { use(q); say(`Player ${p.i + 1} is home`, GRACE + ' seconds left', 3); } use(p); } return;
  }
  if (mp) { session?.send({ f: [mp.seq, Math.round(time * 1000) / 1000] }); results(); sound.tone([523, 659, 784], .7, .09, 'triangle'); say(place(finish, 9), fmt(time), 3); setTimeout(() => { if (mode === 'drive' && finish) pause(true); }, 2600); return; }
  finish = 1 + rivals.filter(r => r.done).length; const k = route.id + '/' + opt.spec, old = store.get('best', {}), rec = !old[k] || time < old[k]; if (rec) { old[k] = time; store.set('best', old); } sound.tone([523, 659, 784], .7, .09, 'triangle');
  const rows = [{ n: 'You', t: time, me: 1 }, ...rivals.map(r => { const t = r.done || time + r.route.prof_t(r); return { n: r.name, t }; })].sort((a, b) => a.t - b.t), ol = document.createElement('ol'); rows.forEach((r, i) => { const li = document.createElement('li'); if (r.me) li.className = 'me'; for (const x of [i + 1, r.n, fmt(r.t)]) { const s = document.createElement('span'); s.textContent = x; li.append(s); } ol.append(li); }); const p = document.createElement('p'); p.textContent = rec ? 'Your best time on this road.' : 'Your best is ' + fmt(old[k]) + '.'; $('res').replaceChildren(ol, p); say(place(finish), fmt(time), 3); setTimeout(() => { if (mode === 'drive' && finish) pause(true); }, 2600);
}
Route.prototype.prof_t = function (r) { let t = 0; for (let i = Math.max(0, Math.floor(r.s / 5)); i < this.end / 5; i++) t += 5 / Math.max(3, r.prof[i]); return t; };

// ---- camera ----
const cl = new THREE.Vector3(); let orbit = 0; const go = {};
function camera(dt) {
  cam.aspect = box[2] / box[3];
  const v = car.speed;
  if (mode === 'menu') { orbit += dt; const wd = innerWidth > 820 && innerHeight > 520, r = wd ? 7.6 : 9, a = car.yaw + .42 + Math.sin(orbit * .22) * .4, x = car.x + Math.sin(a) * r, z = car.z + Math.cos(a) * r; cam.position.set(x, Math.max(C.ground(x, z, go).h + 1, car.y + 1.75), z); cam.lookAt(car.x, car.y + .8, car.z); cam.fov = wd ? 46 : 52; if (wd) cam.setViewOffset(innerWidth, innerHeight, -innerWidth * .18, innerHeight * .235, innerWidth, innerHeight); else if (innerHeight > innerWidth) cam.setViewOffset(innerWidth, innerHeight, 0, innerHeight * .31, innerWidth, innerHeight); else cam.clearViewOffset(); cam.updateProjectionMatrix(); snap = true; return; }
  if (cam.view) cam.clearViewOffset();
  if (camMode > 1) { const f = camMode === 2 ? [0, 1.5, 1.05] : [-.36, 1.3, .3], m = mine.hull; m.updateWorldMatrix(true, false); cp.set(...f).applyMatrix4(m.matrixWorld); cl.set(f[0], f[1] - .06, f[2] + (lookBack ? -10 : 10)).applyMatrix4(m.matrixWorld); if (lookBack) cp.y += .6; cam.position.copy(cp); cam.lookAt(cl); cam.fov = fov(66 + Math.min(14, v * .28)); cam.updateProjectionMatrix(); snap = true; return; }
  let a = v > 4 && car.fwd > 0 ? Math.atan2(car.vx, car.vz) : car.yaw, e = a - car.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); a = car.yaw + Math.max(-.5, Math.min(.5, e * .6)); if (snap) cyaw = a; let d = a - cyaw; d = Math.atan2(Math.sin(d), Math.cos(d)); cyaw += d * Math.min(1, dt * 6.5); const y = cyaw + (lookBack ? Math.PI : 0), R = (camMode ? 9.2 : 6.1) + v * .025, H = camMode ? 3.7 : 2.5, x = car.x - Math.sin(y) * R, z = car.z - Math.cos(y) * R, h = Math.max(car.y + H + Math.sin(car.pitch) * R * .75, C.ground(x, z, go).h + 1.1); if (snap) cp.y = h; cp.set(x, cp.y + (h - cp.y) * Math.min(1, dt * 9), z); cam.position.copy(cp); cam.lookAt(car.x + Math.sin(y) * 4, car.y + 1.15 - Math.sin(car.pitch) * 3, car.z + Math.cos(y) * 4); cam.fov = fov(60 + Math.min(16, v * .3)); cam.updateProjectionMatrix(); snap = false;
}

// ---- HUD ----
const ARW = [[[58, 92], [58, 36], [14, 36]], [[50, 90], [50, 54], [24, 34]], [[50, 90], [52, 56], [28, 26]], [[50, 90], [54, 56], [36, 20]], [[50, 90], [56, 54], [42, 16]], [[50, 90], [55, 52], [47, 14]]];
const SEV = ['Square', 'Tight', 'Medium', 'Open', 'Fast', 'Kink'];
function setNote(n, d) { const el = h.note; if (!n) { el.style.opacity = 0; note = null; return; } if (note !== n) { note = n; const p = ARW[n.sev], e = p.at(-1), q = p.at(-2), a = Math.atan2(e[1] - q[1], e[0] - q[0]), hd = s => [e[0] - 22 * Math.cos(a + s), e[1] - 22 * Math.sin(a + s)].map(v => v.toFixed(1)).join(' '); h.arrow.setAttribute('d', 'M' + p.map(v => v.join(' ')).join('L') + 'M' + hd(.7) + 'L' + e.join(' ') + 'L' + hd(-.7)); el.querySelector('svg').style.transform = n.s < 0 ? 'scaleX(-1)' : ''; el.className = n.sev < 2 ? 'hard' : ''; } el.style.opacity = 1; h.notetxt.textContent = `${SEV[n.sev]} ${n.s > 0 ? 'left' : 'right'}` + (d > 15 ? `, ${Math.round(d / 10) * 10} m` : ''); }
const RC = ['#ffc726', '#fff', '#e4e4da', '#c3cbbd', '#8ea08f', '#7a8a74', '#d38a7a'], RW = [7, 6, 5, 4, 2, 2, 2];
function drawMini() {
  const g = mini, S = 440, k = .52; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#2f4a38'; g.fillRect(0, 0, S, S); g.translate(S / 2, S * .6); g.rotate(car.yaw - Math.PI); g.scale(k, k); g.translate(-car.x, -car.z); g.lineCap = g.lineJoin = 'round'; const R = 520, by = [new Set(), new Set(), new Set(), new Set(), new Set(), new Set(), new Set()], rv = new Set();
  for (let z = car.z - R; z <= car.z + R; z += 64) for (let x = car.x - R; x <= car.x + R; x += 64) { const c = C.cellOf(x, z); if (c < 0) continue; for (let m = C.roadGrid.cnt[c]; m < C.roadGrid.cnt[c + 1]; m++) { const i = C.roadGrid.ids[m]; by[strokes[C.segStroke[i]].cls].add(i); } for (let m = C.riverGrid.cnt[c]; m < C.riverGrid.cnt[c + 1]; m++) rv.add(C.riverGrid.ids[m]); }
  const line = (Q, s) => { g.beginPath(); for (const i of s) { g.moveTo(Q.x[i], Q.z[i]); g.lineTo(Q.x[i + 1], Q.z[i + 1]); } g.stroke(); }; g.strokeStyle = '#5f93b5'; g.lineWidth = 11; line(C.V, rv); for (const c of [6, 5, 4, 3, 2, 1, 0]) { g.strokeStyle = RC[c]; g.lineWidth = RW[c] / k * .9; line(P, by[c]); }
  if (route) { g.strokeStyle = '#ff5a36'; g.lineWidth = 9 / k; g.beginPath(); let f = 1; for (let i = Math.max(0, route.idx(Math.max(0, prog - 300))); i < route.n && route.d[i] < prog + 1400; i++) { f ? g.moveTo(route.x[i], route.z[i]) : g.lineTo(route.x[i], route.z[i]); f = 0; } g.stroke(); const e = route.at(route.end); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 5 / k; g.beginPath(); g.arc(e.x, e.z, 11 / k, 0, 7); g.fill(); g.stroke(); }
  for (const r of [...rivals, ...players.filter(q => q !== cur).map(q => ({ x: q.car.x, z: q.car.z, mesh: q.mine }))]) if (!r.gone) { g.fillStyle = '#' + r.mesh.paint.color.getHexString(); g.strokeStyle = '#111'; g.lineWidth = 3 / k; g.beginPath(); g.arc(r.x, r.z, 8 / k, 0, 7); g.fill(); g.stroke(); }
  g.setTransform(1, 0, 0, 1, S / 2, S * .6); g.fillStyle = '#fff'; g.strokeStyle = '#111'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, -18); g.lineTo(13, 14); g.lineTo(0, 7); g.lineTo(-13, 14); g.closePath(); g.fill(); g.stroke();
}
function hud(dt) {
  h.kmh.textContent = Math.round(Math.abs(car.fwd) * 3.6); h.gear.textContent = car.gear < 0 ? 'R' : car.gear; const rp = car.rpm / car.s.red; h.rpm.style.width = Math.min(100, rp * 100) + '%'; h.rpm.className = rp > .93 ? 'r' : ''; if (msgT > 0 && (msgT -= dt) <= 0) h.msg.textContent = '';
  if (route) { h.time.textContent = fmt(time); const nx = route.notes.find(n => n.e > prog); const d = nx ? nx.d - prog : 1e9; setNote(!finish && !count && nx && d < 60 + car.speed * 4.5 ? nx : null, d); } else setNote(null);
  if ((hudT -= dt) > 0) return; hudT = tch.on || split ? .12 : .06; drawMini(); const i = car.seg, on = i >= 0 && car.edge < 4, st = on ? strokes[C.segStroke[i]] : null; h.roadname.textContent = on ? C.roadName(C.segStroke[i], i) : { forest: 'In the forestry', bog: 'In the bog', water: 'In the river' }[car.surf] || 'In a field'; h.road.className = st && st.cls === 0 ? 'n' : ''; const pl = C.nearestPlace(car.x, car.z); h.place.textContent = pl ? pl.n + (pl.ga ? ' / ' + pl.ga : '') : '';
  if (route) { const n = 1 + rivals.filter(r => r.done || r.s > prog).length + players.filter(q => q !== cur && (q.finish || q.prog > prog)).length; if (!finish) h.pos.textContent = n + '/' + (rivals.length + players.length); h.left.textContent = Math.max(0, (route.end - prog) / 1000).toFixed(1) + ' km to ' + route.b; }
}

let quadT = 0;
function drawQuad(dt) { // three players leave a quarter free: show the whole road and where everyone is
  const c = $('quad'); if (c.hidden || (quadT -= dt) > 0) return; quadT = .25; const g = c.getContext('2d');
  if (!c.base) { const o = document.createElement('canvas'); o.width = c.width; o.height = c.height; let b = bx; if (route) { b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < route.n; i++) b = [Math.min(b[0], route.x[i]), Math.min(b[1], route.z[i]), Math.max(b[2], route.x[i]), Math.max(b[3], route.z[i])]; b = [b[0] - 500, b[1] - 500, b[2] + 500, b[3] + 500]; } o.at = mapOn(o.getContext('2d'), c.width, c.height, b, route, ['town', 'village']); c.base = o; }
  g.drawImage(c.base, 0, 0); const { X, Z } = c.base.at, R = c.width / 60, dot = (x, z, r, col, t) => { g.fillStyle = col; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.arc(X(x), Z(z), r, 0, 7); g.fill(); g.stroke(); if (t) { g.font = `900 ${r * 1.4}px Overpass,Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = r / 3; g.strokeText(t, X(x), Z(z) + 1); g.fillStyle = '#fff'; g.fillText(t, X(x), Z(z) + 1); } };
  for (const r of rivals) if (!r.gone) dot(r.x, r.z, R * .55, '#' + r.mesh.paint.color.getHexString()); for (const p of players) dot(p.car.x, p.car.z, R, PAINTS[p.paint][1], p.i + 1);
}

// ---- maps ----
let bx = [1e9, 1e9, -1e9, -1e9]; for (const [x, z] of W.barony) bx = [Math.min(bx[0], x), Math.min(bx[1], z), Math.max(bx[2], x), Math.max(bx[3], z)];
function mapOn(g, w, h, box, hl, labels) {
  const pad = 26, k = Math.min((w - pad * 2) / (box[2] - box[0]), (h - pad * 2) / (box[3] - box[1])), ox = w / 2 - (box[0] + box[2]) / 2 * k, oz = h / 2 - (box[1] + box[3]) / 2 * k, X = x => ox + x * k, Z = z => oz + z * k; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#1f3328'; g.fillRect(0, 0, w, h); g.lineJoin = g.lineCap = 'round'; g.beginPath(); W.barony.forEach(([x, z], i) => i ? g.lineTo(X(x), Z(z)) : g.moveTo(X(x), Z(z))); g.closePath(); g.fillStyle = '#3c6246'; g.fill(); g.strokeStyle = '#ffc726'; g.lineWidth = Math.max(2, w / 700); g.setLineDash([10, 7]); g.stroke(); g.setLineDash([]);
  const draw = (Q, L, f, col, lw) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for (const s of L) if (f(s)) { const st = k > .05 ? 1 : 3; g.moveTo(X(Q.x[s.s]), Z(Q.z[s.s])); for (let i = s.s + st; i < s.s + s.n - 1; i += st) g.lineTo(X(Q.x[i]), Z(Q.z[i])); g.lineTo(X(Q.x[s.s + s.n - 1]), Z(Q.z[s.s + s.n - 1])); } g.stroke(); }, u = w / 1000 * Math.min(2.4, Math.max(1, k * 22));
  draw(C.V, C.rivers, s => s.w > 5, '#5f93b5', 1.3 * u); if (k > .035) draw(P, strokes, s => s.cls === 4, '#6f8a72', .6 * u); draw(P, strokes, s => s.cls === 3, '#93a893', .8 * u); draw(P, strokes, s => s.cls === 6, '#d38a7a', 1 * u); draw(P, strokes, s => s.cls === 2, '#d5dacb', 1.1 * u); draw(P, strokes, s => s.cls === 1, '#fff', 1.9 * u); draw(P, strokes, s => s.cls === 0, '#ffc726', 2.6 * u);
  if (hl) { for (const [c, l] of [['#1f1108', 8], ['#ff5a36', 5]]) { g.strokeStyle = c; g.lineWidth = l * w / 900; g.beginPath(); for (let i = 0; i < hl.n; i++) i ? g.lineTo(X(hl.x[i]), Z(hl.z[i])) : g.moveTo(X(hl.x[i]), Z(hl.z[i])); g.stroke(); } for (const [i, c] of [[0, '#7ee081'], [hl.n - 1, '#fff']]) { g.fillStyle = c; g.strokeStyle = '#111'; g.lineWidth = 3; g.beginPath(); g.arc(X(hl.x[i]), Z(hl.z[i]), 8 * w / 900, 0, 7); g.fill(); g.stroke(); } }
  const used = [], fs = Math.max(13, Math.min(w / 48, 26)); g.textAlign = 'center'; g.textBaseline = 'middle'; for (const kd of labels) for (const p of W.poi) if (p.k === kd) { const x = X(p.x), y = Z(p.z) - fs * .9; if (x < 0 || y < 0 || x > w || y > h) continue; const s = fs * (kd === 'town' ? 1.15 : kd === 'village' ? .95 : .78); g.font = `${kd === 'town' ? 900 : 700} ${s}px Overpass,Arial`; const t = kd === 'peak' ? p.n + (p.e ? ' ' + Math.round(+p.e) + ' m' : '') : p.n, tw = g.measureText(t).width / 2 + 4; if (used.some(r => Math.abs(r[0] - x) < r[2] + tw && Math.abs(r[1] - y) < s * 1.05)) continue; used.push([x, y, tw]); g.lineWidth = s * .28; g.strokeStyle = '#16261d'; g.strokeText(t, x, y); g.fillStyle = kd === 'peak' ? '#e3c9a0' : kd === 'pub' ? '#9fe0b0' : '#fff'; g.fillText(t, x, y); if (kd !== 'pub') { g.beginPath(); g.arc(x, y + fs * .9, 3, 0, 7); g.fill(); } } return { X, Z, inv: (a, b) => [(a - ox) / k, (b - oz) / k] };
}
let big = null;
function drawBig() { const c = $('bigmap'), r = devicePixelRatio || 1; c.width = innerWidth * r; c.height = innerHeight * r; const g = c.getContext('2d'); big = mapOn(g, c.width, c.height, bx, route, ['town', 'village', 'hamlet', 'peak']); g.fillStyle = '#ff5a36'; g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(big.X(car.x), big.Z(car.z), 11, 0, 7); g.fill(); g.stroke(); const s = c.width / innerWidth; curX = big.X(car.x) / s; curY = big.Z(car.z) / s; const pn = Nav.names(myGp()); $('bigtip').textContent = padUI ? (route ? `${pn.b} to close` : `Move the ring with the left stick. ${pn.a} to go there, ${pn.b} to close.${raceHere() ? ` ${pn.x} to race from here.` : ''}`) : route ? '' : tch.on ? 'Tap anywhere to go there' : 'Click anywhere to go there. M to close.'; }
function showBig(on) { $('big').hidden = !on; $('bigrace').hidden = !raceHere(); if (on) drawBig(); }
$('prace').onclick = () => showPlan(true, true); $('bigrace').onclick = () => { showBig(false); pause(true); showPlan(true, true); };
$('bigx').onclick = () => { showBig(false); $('bigx').blur(); };
$('bigmap').addEventListener('click', e => route ? showBig(false) : goMap(e.clientX, e.clientY));
async function goMap(cx, cy) { const r = devicePixelRatio || 1, [x, z] = big.inv(cx * r, cy * r), p = roadNear(x, z); showBig(false); await loadArea(p[0], p[1], 'On the way'); car.reset(...p); snap = true; mode = 'drive'; }

// ---- menu ----
function opts(id, list, key, sw) { const el = $(id); el.replaceChildren(...list.map(([v, n, c]) => { const b = document.createElement('button'); b.type = 'button'; if (sw) { b.style.setProperty('--c', c); b.title = n; b.setAttribute('aria-label', n); } else b.textContent = n; b.setAttribute('aria-pressed', String(opt[key]) === String(v)); b.onclick = () => { opt[key] = v; store.set('opt', opt); opts(id, list, key, sw); if (key === 'spec' || key === 'paint') newMine(); if (key === 'weather') setWeather(v); if (key === 'gfx') setGfx(v); if (key === 'spec') facts(); el.querySelector('[aria-pressed=true]')?.focus(); }; return b; })); }
function facts() {
  const r = routeOf(opt.route), c = $('routemap'), g = c.getContext('2d'), cw = c.width = (c.clientWidth || 450) * 2, ch = c.height = (c.clientHeight || 220) * 2; if (r) { let b = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < r.n; i++) b = [Math.min(b[0], r.x[i]), Math.min(b[1], r.z[i]), Math.max(b[2], r.x[i]), Math.max(b[3], r.z[i])]; const m = 900; mapOn(g, cw, ch, [b[0] - m, b[1] - m, b[2] + m, b[3] + m], r, ['town', 'village', 'hamlet', 'peak']); } else mapOn(g, cw, ch, bx, null, ['town', 'village']);
  const f = $('facts'), bit = (a, b) => { const s = document.createElement('span'), q = document.createElement('b'); q.textContent = a; s.append(q, ' ' + b); return s; }; f.replaceChildren();
  if (r) { const p = document.createElement('p'); p.textContent = r.via.length ? `${r.a} to ${r.b === r.a ? r.a + ' again' : r.b}, by ${r.via.join(', ')}.` : `${r.a} to ${r.b}.`; const t = store.get('best', {})[r.id + '/' + opt.spec]; f.append(p, bit(r.km + ' km', r.refs.length ? r.refs.join(', ') : 'local roads'), bit(r.climb + ' m', 'climbing'), bit(r.lo + ' to ' + r.hi + ' m', 'above sea level')); if (t) f.append(bit(fmt(t), 'your best')); }
  else if (opt.route === 'custom') { const p = document.createElement('p'); p.textContent = 'Race between any two places in Duhallow. Pick them on the map, or type a place or an Eircode.'; f.append(p); }
  else { const p = document.createElement('p'); p.textContent = 'The whole barony, no clock. Go where you like.'; f.append(p, bit(W.meta.areaKm2 + ' km²', 'at full scale'), bit(W.meta.roadKm.toLocaleString('en-IE') + ' km', 'of real roads and lanes')); }
  if (Plan.isCustom(opt.route)) { const b = document.createElement('button'); b.type = 'button'; b.id = 'replan'; b.textContent = 'Change'; b.onclick = () => showPlan(true); f.append(b); }
  $('go').textContent = r ? 'Start race' : opt.route === 'custom' ? 'Pick the places' : 'Start driving';
}
const customId = () => routeOf(opt.custom) ? opt.custom : 'custom';
function menuRoutes() { $('routes').replaceChildren(...[[customId(), 'Your own race', routeOf(opt.custom) ? routeOf(opt.custom).km + ' km' : 'New'], ...routes.map(r => [r.id, r.title, r.km + ' km']), ['free', 'Free drive', W.meta.areaKm2 + ' km²']].map(([id, t, k]) => { const b = document.createElement('button'), n = document.createElement('b'), s = document.createElement('span'); n.textContent = t; s.textContent = k; b.append(n, s); b.setAttribute('role', 'option'); b.setAttribute('aria-selected', opt.route === id); b.onclick = () => { opt.route = id; for (const q of $('routes').children) q.setAttribute('aria-selected', q === b); facts(); }; return b; })); }
function showMenu(on) { $('menu').hidden = !on; if (on) { menuRoutes(); facts(); if (padUI) $('go').focus(); } }
$('go').onclick = () => { if (opt.route === 'custom') return showPlan(true); wide(); start(!routeOf(opt.route)); }; $('resume').onclick = () => { if (ended() && !mp) { route = null; clearRivals(); over = false; endAt = 0; each(() => { h.race.hidden = true; finish = 0; }); } pause(false); }; $('again').onclick = () => { $('pause').hidden = true; if (mp) toLobby(); else start(!route, null, split); }; $('quit').onclick = () => { $('pause').hidden = true; if (session) quitNet(); menu(); };
async function menu() { mode = 'load'; mp = null; setPlayers(null); lost = null; over = false; endAt = 0; $('hud').hidden = $('touch').hidden = $('big').hidden = $('plan').hidden = true; clearRivals(); setWeather(opt.weather); newMine(); route = null; finish = count = 0; car.auto = true; const r = routeOf('boggeragh'), s = 4200; const p = r.at(s); await loadArea(p.x, p.z, 'Loading the barony'); car.reset(p.x + Math.cos(p.yaw), p.z - Math.sin(p.yaw), p.yaw); demo = { r, s }; showMenu(true); mode = 'menu'; }

// ---- making a race of your own ----
const raceList = (also = '') => [...routes.map(r => [r.id, `${r.title}, ${r.km} km`]), ...[...new Set([opt.custom, also])].filter(id => Plan.isCustom(id) && routeOf(id)).map(id => [id, `${routeOf(id).a} to ${routeOf(id).b}, ${routeOf(id).km} km`]), ['free', 'Free drive together']];
function fillRaces(id, val) { const l = raceList(val), e = $(id), k = l.map(x => x[0]).join(); if (e.dataset.k !== k) { e.dataset.k = k; e.replaceChildren(...l.map(([v, n]) => new Option(n, v))); } e.value = val; }
let pl = null, pview = null, pat = null, picking = false, pmoved = 0; // pl: the two ends { x, z, n } and which is next; pview: middle of the map and metres across
let fromHere = false; // set up during a free drive: starts where the car is, and straight away
function showPlan(on, here = false) {
  $('plan').hidden = !on; $('plancur').hidden = true; picking = false; if (!on) { document.activeElement?.blur(); if (padUI && !$('pause').hidden) $('prace').focus(); else if (padUI && !$('menu').hidden && $('net').hidden && $('split').hidden) $('go').focus(); return; }
  fromHere = here; $('pok').textContent = here ? mp ? 'Start for everyone' : 'Start race' : 'Use this race'; $('pok').disabled = true; const from = here ? null : routeOf(opt.custom), e = from ? Plan.ends(opt.custom) : [null, null]; pl = { e: [0, 1].map(i => e[i] && { ...e[i], n: from[i ? 'b' : 'a'] }), at: from ? 0 : 0, code: ['', ''] };
  if (!$('plist').children.length) $('plist').append(...Plan.places().map(p => new Option('', p.n))); pview = { x: (bx[0] + bx[2]) / 2, z: (bx[1] + bx[3]) / 2, m: 0 }; if (here) { const p = Plan.spot(car.x, car.z); if (!p.error) { p.n = 'Where you are'; pl.e[0] = p; pl.at = 1; pview = { x: car.x, z: car.z, m: 16 }; } }
  planFields(); planTell(from ? 'Change either end, or go with this.' : pl.e[0] ? 'The race starts where you are. Pick the finish.' : 'Pick the start.'); planFit(); if (padUI) $('ppick').focus();
}
const planTell = (t, code = '') => { $('planmsg').textContent = t; $('plang').hidden = !code; if (code) { $('plang').href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(code); $('plang').textContent = `Open ${code} in Google Maps`; } };
const planFields = () => { for (const i of [0, 1]) { $('pin' + i).value = pl.e[i]?.n || ''; $('pf' + i).classList.toggle('next', pl.at === i); } $('pswap').disabled = !pl.e[0] && !pl.e[1]; };
const planRace = () => pl.e[0] && pl.e[1] ? planned(Plan.idOf(...pl.e)) : null;
function planSet(i, p, quiet) { // one end is known: move on to the other, and work out the road when both are
  pl.e[i] = p; pl.at = pl.e[1 - i] ? i : 1 - i; planFields(); const r = planRace(); $('pok').disabled = !r || !!r.error;
  if (!quiet) planTell(r ? r.error || `${r.a} to ${r.b}: ${r.km} km by ${r.refs.length ? r.refs.slice(0, 5).join(', ') : 'local roads'}, climbing ${r.climb} m.` : `${i ? 'Finish' : 'Start'}: ${p.n}. Now pick the ${i ? 'start' : 'finish'}.`); planFit();
}
function planFind(i) {
  const v = $('pin' + i).value; if (!v.trim()) return; const r = Plan.find(v, opt.eir), code = pl.code[i]; pl.at = i; if (r.error !== undefined) { pl.code[i] = r.code || ''; pl.e[i] = null; $('pok').disabled = true; planTell(r.error, r.code); planFields(); drawPlan(); $('pin' + i).value = v; return; }
  if (code && r.n === 'That location') r.n = keepCode(code, r); else if (r.n === 'That location') r.n = Plan.spot(r.x, r.z).n; pl.code[i] = ''; planSet(i, r);
}
function keepCode(code, p) { const l = Object.entries(opt.eir || {}).filter(q => q[0] !== code).slice(-40); opt.eir = Object.fromEntries([...l, [code, [Math.round(p.x), Math.round(p.z)]]]); store.set('opt', opt); return code; } // an Eircode the player has placed is remembered on this device
function planPick(cx, cy) { const r = devicePixelRatio || 1, [x, z] = pat.inv(cx * r, cy * r), p = Plan.spot(x, z), i = pl.at; if (p.error) return planTell(p.error); if (pl.code[i]) { p.n = keepCode(pl.code[i], p); pl.code[i] = ''; } planSet(i, p); }
function planFit() { // show the whole race, or keep the view the player has chosen while picking
  const [a, b] = pl.e, r = planRace(); if (a && b) { const xs = r && !r.error ? r.x : [a.x, b.x], zs = r && !r.error ? r.z : [a.z, b.z]; let q = [1e9, 1e9, -1e9, -1e9]; for (let i = 0; i < xs.length; i++) q = [Math.min(q[0], xs[i]), Math.min(q[1], zs[i]), Math.max(q[2], xs[i]), Math.max(q[3], zs[i])]; const s = planSpace(); pview = { x: (q[0] + q[2]) / 2, z: (q[1] + q[3]) / 2, m: Math.max((q[2] - q[0]) / s.w, (q[3] - q[1]) / s.h, 1.2) * 1.15 }; } drawPlan();
}
const planSpace = () => { const c = $('plan').querySelector('.card').getBoundingClientRect(), W_ = innerWidth, H_ = innerHeight, side = c.width < W_ * .7; return side ? { x: c.right, y: 0, w: W_ - c.right - 76, h: H_ } : { x: 0, y: 0, w: W_, h: Math.max(120, c.top) }; }; // the part of the map not under the card
function drawPlan() {
  const c = $('planmap'), r = devicePixelRatio || 1, s = planSpace(), w = innerWidth, h = innerHeight; c.style.transform = ''; c.width = w * r; c.height = h * r; if (!pview.m) pview.m = Math.max((bx[2] - bx[0]) / s.w, (bx[3] - bx[1]) / s.h) * 1.05;
  const m = pview.m, x0 = pview.x - (s.x + s.w / 2) * m, z0 = pview.z - (s.y + s.h / 2) * m, p = 26 / r * m, g = c.getContext('2d'), q = planRace(); // mapOn leaves a 26 pixel margin
  pat = mapOn(g, c.width, c.height, [x0 + p, z0 + p, x0 + w * m - p, z0 + h * m - p], q && !q.error ? q : null, m < 9 ? ['town', 'village', 'hamlet', 'locality', 'peak', 'pub'] : ['town', 'village', 'hamlet', 'peak']);
  pl.e.forEach((e, i) => { if (!e) return; const x = pat.X(e.x), y = pat.Z(e.z), R = 15 * r; g.beginPath(); g.arc(x, y - R * 1.6, R, Math.PI * .85, Math.PI * .15); g.lineTo(x, y); g.closePath(); g.fillStyle = i ? '#fff' : '#7ee081'; g.strokeStyle = '#111'; g.lineWidth = 3 * r; g.fill(); g.stroke(); g.fillStyle = '#111'; g.font = `900 ${R * 1.25}px Overpass,Arial`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(i ? 'F' : 'S', x, y - R * 1.55); });
}
let zt = 0; const planLater = () => { clearTimeout(zt); zt = setTimeout(() => { if (!$('plan').hidden) drawPlan(); }, 90); };
function planZoom(f, cx, cy) { const s = planSpace(); cx ??= s.x + s.w / 2; cy ??= s.y + s.h / 2; const m = Math.max(.8, Math.min((bx[2] - bx[0]) / Math.min(s.w, s.h) * 1.6, pview.m * f)), dx = cx - s.x - s.w / 2, dy = cy - s.y - s.h / 2; pview.x += dx * (pview.m - m); pview.z += dy * (pview.m - m); pview.m = m; planPan(0, 0); planLater(); }
function planPan(dx, dy) { pview.x = Math.max(bx[0], Math.min(bx[2], pview.x - dx * pview.m)); pview.z = Math.max(bx[1], Math.min(bx[3], pview.z - dy * pview.m)); }
{ // drag to move, wheel or pinch to zoom, tap to pick
  const c = $('planmap'), pts = new Map(); let d0 = 0;
  c.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) pmoved = 0; else pmoved = 99; d0 = 0; try { c.setPointerCapture(e.pointerId); } catch { /* already lifted */ } document.activeElement?.blur(); });
  c.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; pmoved += Math.hypot(dx, dy); if (pts.size > 1) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0) planZoom(d0 / Math.max(20, d), (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); d0 = d; planPan(dx / 2, dy / 2); } else if (pmoved > 8) { planPan(dx, dy); planLater(); } });
  for (const k of ['pointerup', 'pointercancel']) c.addEventListener(k, e => { const had = pts.delete(e.pointerId); if (k === 'pointerup' && had && !pts.size && pmoved <= 8) planPick(e.clientX, e.clientY); });
  c.addEventListener('wheel', e => { e.preventDefault(); planZoom(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .006), e.clientX, e.clientY); }, { passive: false });
}
for (const i of [0, 1]) { $('pf' + i).onsubmit = e => { e.preventDefault(); planFind(i); }; $('pin' + i).onchange = () => planFind(i); $('pin' + i).onfocus = () => { pl.at = i; for (const j of [0, 1]) $('pf' + j).classList.toggle('next', i === j); $('pin' + i).select(); }; }
$('pzin').onclick = () => planZoom(.6); $('pzout').onclick = () => planZoom(1.6); $('px').onclick = () => showPlan(false); $('pswap').onclick = () => { pl.e.reverse(); pl.code.reverse(); if (pl.e[0] && pl.e[1]) planSet(0, pl.e[0]); else { pl.at = pl.e[0] ? 1 : 0; planFields(); drawPlan(); } };
$('ppick').onclick = () => { const s = planSpace(); picking = true; curX = s.x + s.w / 2; curY = s.y + s.h / 2; document.activeElement?.blur(); };
$('pok').onclick = () => { const r = planRace(); if (!r || r.error) return; opt.custom = opt.route = r.id; store.set('opt', opt); if (fromHere) { $('plan').hidden = true; if (!mp) return start(false, null, split).catch(console.error); const g = session?.game; if (!session?.host || !g) return; session.set({ r: r.id, seq: g.seq + 1, on: true, go: false, grid: session.players().map(p => p.id) }); return netTick(); } showPlan(false); menuRoutes(); facts(); if (!$('split').hidden) fillRaces('sroute', r.id); if (session?.host) { session.set({ r: r.id }); lobby(); } };
$('lplan').onclick = $('splan').onclick = () => showPlan(true);
let padAt = 0; function padPlan() { // from a controller: the ring picks a spot, everything else is buttons
  const cur = $('plancur'), now = performance.now(), dt = Math.min(.1, (now - padAt) / 1000), g = myGp(); padAt = now; if (!g) return; const b = i => g.buttons[i]?.value || 0, a = i => Math.abs(g.axes[i] || 0) > .15 ? g.axes[i] : 0, v = innerWidth * .4 * dt;
  curX = clampTo(curX + (a(0) + b(15) - b(14)) * v, innerWidth); curY = clampTo(curY + (a(1) + b(13) - b(12)) * v, innerHeight); cur.style.left = curX + 'px'; cur.style.top = curY + 'px'; if (a(2) || a(3)) { planPan(-a(2) * v * 1.5, -a(3) * v * 1.5); planLater(); }
  if (anyHit(5)) planZoom(.6, curX, curY); if (anyHit(4)) planZoom(1.6, curX, curY); if (anyHit(1)) { picking = false; $('ppick').focus(); } else if (anyHit(0)) { planPick(curX, curY); if (planRace() && !planRace().error) { picking = false; $('pok').focus(); } }
  cur.hidden = !picking;
}

// ---- online ----
let session = null, mp = null, lastSeq = 0, sentAt = 0, startAt = 0; const MW = Object.keys(WEATHER), VALID = [id => !!routeOf(id), MW, Object.keys(SPECS)];
const netSay = t => { $('netmsg').textContent = t; };
const meNow = () => ({ n: opt.nick, c: +opt.paint, s: opt.spec });
function showNet(on) { $('net').hidden = !on; $('netjoin').hidden = !!session; $('lobby').hidden = !session; if (on && !session && !$('nick').value) $('nick').value = opt.nick || ''; if (on) lobby(); }
let asking = 0; // counts attempts to get in, so that one given up on is dropped when it finally succeeds
const named = () => { opt.nick = $('nick').value.trim().slice(0, 16); if (!opt.nick) { netSay('Put in a name first, so the others know who you are.'); $('nick').focus(); return false; } store.set('opt', opt); sound.start(); return true; };
async function getIn(code, create) {
  if (!named()) return; const n = ++asking, here = () => asking === n; netSay('Connecting'); $('mk').disabled = true;
  try { const s = await Session.open(code, create, { ...meNow(), r: routeOf(opt.route) ? opt.route : 'free', w: opt.weather }, VALID, () => { if (here()) netSay('Waking the server. It sleeps when nobody is playing, so this can take about a minute.'); }); if (!here()) return s.leave(); session = s; lastSeq = 0; session.change = netTick; netSay(''); showNet(true); netTick(); } catch (e) { if (!here()) return; netSay(e.message); } $('mk').disabled = false;
}
// The invite: a link and QR code that open the browser version, from any copy of the game that plays through a server
const invite = () => serverUrl().replace(/^ws/, 'http').replace(/\/ws$/, '/') + '#join-' + session.code.toLowerCase(); let drawn = '';
async function drawInvite() {
  const t = invite(); if (drawn === t) return; drawn = t; const { default: qrcode } = await import('../lib/qrcode.js'); if (drawn !== t) return;
  const q = qrcode(0, 'M'); q.addData(t); q.make(); const c = $('lqr'), k = q.getModuleCount(), g = c.getContext('2d'); c.width = c.height = (k + 8) * 6; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#000'; for (let y = 0; y < k; y++) for (let x = 0; x < k; x++) if (q.isDark(y, x)) g.fillRect((x + 4) * 6, (y + 4) * 6, 6, 6); $('llink').textContent = t.replace(/^https?:\/\//, '');
}
function quitNet() { session?.leave(); session = null; mp = null; $('net').hidden = true; }
async function toLobby() { const s = session; if (s?.host) s.set({ on: false, go: false }); await menu(); if (session) showNet(true); }
const racing = g => session.players().filter(p => !p.me && p.ps === g.seq && p.p && p.fin[0] !== g.seq); // still driving in the current race
const lateOK = g => !!g && g.on && g.go && g.r !== 'free' && ['menu', 'pause'].includes(mode) && racing(g).length > 0;
$('ljoin').onclick = () => { const g = session?.game; if (!lateOK(g)) return; lastSeq = g.seq; startAt = performance.now(); start(false, g, null, true).catch(console.error); }; // into a race already under way, for whoever dropped out or came late
function lobby() {
  if (!session || $('net').hidden) return; const ps = session.players(), g = session.game, h = session.host; $('lcode').textContent = session.code; const link = !onClaude(); $('lcopy').hidden = $('lhost').hidden = !link; if (link) drawInvite(); $('lhint').textContent = link ? 'Friends scan this with a phone camera, open the link in any browser, or put this code into their own game.' : 'Friends open the same game, choose Play online and put in this code. Invite them to the game with Share first.';
  $('lps').replaceChildren(...ps.map((p, i) => { const li = document.createElement('li'), c = document.createElement('i'), n = document.createElement('span'), s = document.createElement('small'); c.style.background = PAINTS[p.paint][1]; n.textContent = p.name + (p.me ? ' (you)' : ''); s.textContent = (i ? '' : 'Host, ') + SPECS[p.spec].name; li.append(c, n, s); return li; }));
  $('lset').hidden = $('lgo').hidden = $('lplan').hidden = !h; if (g) { if (document.activeElement !== $('lroute')) fillRaces('lroute', g.r); if (document.activeElement !== $('lwx')) $('lwx').value = g.w; }
  $('ljoin').hidden = !lateOK(g); if (session.down) netSay('Reconnecting'); else if (!h && g) netSay(g.on ? lateOK(g) ? 'A race is on. Join now, behind the last car, or wait for the next one.' : 'A race is starting. You are in for the next one.' : `Next up: ${g.r === 'free' ? 'Free drive' : Plan.isCustom(g.r) ? `${routeOf(g.r).a} to ${routeOf(g.r).b}, ${routeOf(g.r).km} km` : routeOf(g.r).title}, ${WEATHER[g.w].n.toLowerCase()}. Waiting for the host to start.`); else if (h) netSay(ps.length < 2 ? 'Nobody else here yet.' : '');
}
function netTick() { // reacts to what the host says; safe to call at any time
  if (!session) return; if (session.lost) { const m = session.lost, was = mp; quitNet(); if (was) { clearRivals(); menu().then(() => { showNet(true); netSay(m); }); } else { showNet(true); netSay(m); } return; }
  if (session.down && mode === 'drive' && mp) say('Reconnecting', 'keep driving', 1.2);
  const g = session.game, ps = session.players(), me = ps.find(p => p.me); lobby(); if (!g || !me) return;
  if (g.on && g.seq > lastSeq && ['menu', 'drive', 'pause'].includes(mode) && (g.r === 'free' || g.grid.includes(me.id))) { lastSeq = g.seq; startAt = performance.now(); start(g.r === 'free', g).catch(console.error); return; }
  if (mp?.up && me.ld !== mp.seq) session.send({ ld: mp.seq, f: null });
  if (session.host && g.on && !g.go && g.seq === lastSeq && mp?.up && (ps.filter(p => g.grid.includes(p.id)).every(p => p.me || p.ld === g.seq) || performance.now() - startAt > 30000)) session.set({ go: true, at: Date.now() });
  if (mp && mp.up && !mp.went && !g.on && g.seq === mp.seq && mode === 'drive') { toLobby(); return; }
  if (mp && mp.up && !mp.went && g.go && g.seq === mp.seq) { mp.went = true; msgT = 0; $('msg').textContent = ''; }
  if (mp) { for (const r of [...rivals]) if (!ps.some(p => p.id === r.id)) { scene.remove(r.mesh.root); rivals.splice(rivals.indexOf(r), 1); } const now = performance.now();
    for (const p of ps) if (!p.me && p.p && p.ps === mp.seq) { let r = rivals.find(q => q.id === p.id); if (!r) { r = new Remote(p); r.mesh = makeCar({ color: PAINTS[p.paint][1], race: p.spec === 'race', num: (ps.indexOf(p) + 1) * 11 }); r.mesh.root.add(r.mesh.tag = tag(p.name)); scene.add(r.mesh.root); rivals.push(r); } if (p.h !== (seenScan.get(p.id) ?? p.h)) r.mesh.scan(); seenScan.set(p.id, p.h); r.hear(p, now); r.done = p.fin[0] === mp.seq ? p.fin[1] : 0; } if (finish) results(); }
}
function tag(t) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ depthWrite: false, fog: false, map: canvasTex(512, 96, (g, w, h) => { g.font = '700 58px Overpass,Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 14; g.lineJoin = 'round'; g.strokeStyle = '#121512'; g.strokeText(t, w / 2, h / 2); g.fillStyle = '#fff'; g.fillText(t, w / 2, h / 2); }, false) })); m.position.y = 2.25; m.scale.set(3.2, .6, 1); return m; }
function netFrame(now, dt) { // publish our car about 15 times a second, play back everyone else's
  if (!session || !mp) return; now = performance.now(); if (mp.up && now - sentAt > 64 && (mode === 'drive' || mode === 'pause')) { sentAt = now; const f = (v, d) => Math.round(v * d) / d; session.send({ ps: mp.seq, p: [f(car.x, 100), f(car.y, 100), f(car.z, 100), f(car.yaw % (Math.PI * 2), 1e3), f(car.vx, 100), f(car.vz, 100), f(car.steer, 100), Math.round(prog), car.brake ? 1 : 0, Math.round(now), f(car.pitch, 1e3), f(car.leanR, 1e3)] }); }
  for (const r of rivals) if (r.play) { r.play(now, dt); r.mesh.root.visible = !r.gone; }
}
setInterval(netTick, 500);
$('online').onclick = () => { showNet(true); /* wake the server while they type */ if (!onClaude() && location.protocol === 'game:') fetch(serverUrl().replace(/^ws/, 'http').replace(/\/ws$/, '/'), { mode: 'no-cors' }).catch(() => { }); };
$('netx').onclick = () => { asking++; $('mk').disabled = false; netSay(''); showNet(false); }; $('mk').onclick = () => { wide(); getIn(newCode(), true); }; $('jf').onsubmit = e => { e.preventDefault(); const c = readCode($('code').value); if (c.length !== 5) return netSay('The code is five letters.'); wide(); getIn(c, false); };
$('lgo').onclick = () => { const g = session.game; session.set({ seq: g.seq + 1, on: true, go: false, grid: session.players().map(p => p.id) }); netTick(); }; $('lleave').onclick = () => { netSay(''); quitNet(); showNet(true); };
for (const [id, l] of [['lroute', raceList()], ['lwx', Object.entries(WEATHER).map(([k, w]) => [k, w.n])]]) { $(id).replaceChildren(...l.map(([v, n]) => new Option(n, v))); $(id).onchange = () => { session?.host && session.set({ r: $('lroute').value, w: $('lwx').value }); $(id).blur(); }; }
$('lcopy').onclick = async () => { const u = invite(); try { await navigator.clipboard.writeText(u); netSay('Link copied.'); } catch { netSay(u); } };

// ---- split screen: who is playing ----
let seats = []; const SK = Object.keys(SPECS), rid = () => [customId(), ...routes.map(r => r.id), 'free'];
const freePaint = (from, d, not) => { let p = from; for (let i = 0; i < PAINTS.length; i++) { p = (p + d + PAINTS.length) % PAINTS.length; if (!seats.some(q => q !== not && q.paint === p)) return p; } return from; };
function sit(src) { if (seats.length > 3 || seats.some(q => q.src === src)) return; seats.push({ src, paint: seats.some(q => q.paint === +opt.paint) ? freePaint(+opt.paint, 1) : +opt.paint, spec: opt.spec }); drawSeats(); }
const goSplit = () => { if (seats.length < 2 || mode !== 'menu') return; opt.route = $('sroute').value; opt.weather = $('swx').value; opt.srivals = $('sriv').value; start(!routeOf(opt.route), null, seats.map(q => ({ ...q }))); };
function drawSeats() {
  $('sps').replaceChildren(...[0, 1, 2, 3].map(i => { const li = document.createElement('li'), q = seats[i]; if (!q) { li.className = 'no'; li.textContent = 'Press A to join'; return li; } const b = (t, l, f) => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.setAttribute('aria-label', l); x.onclick = () => { f(); drawSeats(); }; return x; };
    const c = b('', `Player ${i + 1} paint: ${PAINTS[q.paint][0]}`, () => { q.paint = freePaint(q.paint, 1, q); }); c.className = 'dot'; c.style.setProperty('background', PAINTS[q.paint][1], 'important'); const n = document.createElement('span'), s = document.createElement('small'); n.textContent = 'Player ' + (i + 1); s.textContent = q.src === 'keys' ? 'Keyboard' : 'Controller ' + (q.src + 1); n.append(s); li.append(c, n, b(SPECS[q.spec].name, `Player ${i + 1} car: ${SPECS[q.spec].name}`, () => { q.spec = SK[(SK.indexOf(q.spec) + 1) % SK.length]; }), b('Leave', `Player ${i + 1}: leave`, () => { seats.splice(i, 1); })); return li; }));
  $('sgo').disabled = seats.length < 2; $('sgo').textContent = seats.length < 2 ? 'Two players needed' : 'Start'; $('skey').hidden = seats.length > 3 || seats.some(q => q.src === 'keys');
}
function showSplit(on) { $('split').hidden = !on; if (!on) return; opt.srivals ??= opt.level; fillRaces('sroute', routeOf(opt.route) ? opt.route : 'free'); $('swx').value = opt.weather; $('sriv').value = opt.srivals; seats = seats.filter(q => q.src === 'keys' || pads.some(g => g.index === q.src)); drawSeats(); document.activeElement?.blur(); }
function padMenu() { // in the menu: A joins, and everything on the joining card can be done from a controller
  const label = pads.length > 1 ? `Split screen, ${pads.length} controllers` : 'Split screen'; if ($('splitgo').textContent !== label) $('splitgo').textContent = label;
  if (!$('plan').hidden && picking) return padPlan(); if ($('split').hidden || !$('plan').hidden) return padScreens();
  const n = seats.length; seats = seats.filter(q => q.src === 'keys' || pads.some(g => g.index === q.src)); if (n !== seats.length) drawSeats();
  for (const g of pads) { const hit = i => padHits[g.index]?.[i], q = seats.find(x => x.src === g.index); if (!q) { if (hit(0)) sit(g.index); else if (hit(1)) return showSplit(false); continue; }
    if (hit(1)) { seats.splice(seats.indexOf(q), 1); drawSeats(); continue; } for (const [b, d] of [[14, -1], [15, 1]]) if (hit(b)) { q.paint = freePaint(q.paint, d, q); drawSeats(); } for (const [b, d] of [[12, 2], [13, 1]]) if (hit(b)) { q.spec = SK[(SK.indexOf(q.spec) + d) % SK.length]; drawSeats(); }
    for (const [b, d] of [[4, -1], [5, 1]]) if (hit(b)) { const l = rid(); $('sroute').value = l[(l.indexOf($('sroute').value) + d + l.length) % l.length]; } if (hit(3)) Nav.step($('swx'), 1); if (hit(2)) Nav.step($('sriv'), 1); if (hit(8)) { const k = seats.findIndex(x => x.src === 'keys'); if (k < 0) sit('keys'); else { seats.splice(k, 1); drawSeats(); } } if (hit(9)) return goSplit(); }
}
function padScreens() { // main menu, online screens and the screen keyboard: move, choose, go back
  const d = Nav.direction(pads), a = anyHit(0), b = anyHit(1), x = anyHit(2), go = anyHit(9), by = (anyHit(5) ? 1 : 0) - (anyHit(4) ? 1 : 0);
  if (Nav.typingOn()) { if (go || b) return Nav.closeKeys(); if (x) Nav.rub(); if (d) Nav.move($('osk'), d); if (a) Nav.current($('osk'))?.click(); return; }
  const plan = !$('plan').hidden, net = !plan && !$('net').hidden, root = $(plan ? 'plan' : net ? 'net' : 'menu'), first = plan ? $('ppick') : net ? (session ? $('lgo') : $(opt.nick ? 'mk' : 'nick')) : $('go'), at = Nav.current(root); if (!pads.length || !padUI) return;
  if (!at) { Nav.focusOn(!first.closest('[hidden]') ? first : $('ljoin').hidden ? $('lleave') : $('ljoin')); if (a) return; }
  if (plan && b) return $('px').click(); if (plan && go) return $('pok').disabled ? undefined : $('pok').click();
  if (b && net) { if (session) return $('lleave').focus(); return $('netx').click(); }
  if (by && plan) return planZoom(by > 0 ? .6 : 1.6);
  if (by) { if (!net) { const l = rid(), n = $('routes').children[(l.indexOf(opt.route) + by + l.length) % l.length]; n.click(); n.scrollIntoView({ block: 'nearest' }); } else if (session?.host) Nav.step(at?.id === 'lwx' ? $('lwx') : $('lroute'), by); }
  if (go) { if (!net) return $('go').click(); if (session?.host) return $('lgo').click(); }
  if (d) Nav.move(root, d, first); else if (a && at) { if (at.tagName === 'SELECT') Nav.step(at, 1); else if (at.tagName === 'INPUT') Nav.openKeys(at); else { at.click(); if (at.id === 'splitgo') sit(a.index); } }
}
for (const [id, l] of [['sroute', raceList()], ['swx', Object.entries(WEATHER).map(([k, w]) => [k, w.n])], ['sriv', [['none', 'None, just us'], ...Object.entries(LEVELS).map(([k, l]) => [k, l[0]])]]]) $(id).replaceChildren(...l.map(([v, n]) => new Option(n, v)));
$('splitgo').onclick = () => { sound.start(); showSplit(true); }; $('sx').onclick = () => showSplit(false); $('sgo').onclick = goSplit; $('skey').onclick = () => sit('keys');
addEventListener('pagehide', () => session?.leave()); document.addEventListener('visibilitychange', () => { sound.sleep(document.hidden); calm(); });

// ---- simulation step, shared by the real loop and the tests ----
const DT = 1 / 120;
function sim(inp) { // inp: one player's controls, or a list with everyone's
  const inps = Array.isArray(inp) ? inp : [inp]; let hold = 0;
  if (mode === 'menu') { inps[0] = { throttle: 0, brake: 1, steer: 0, hand: true }; if (car.speed < .1) return; }
  if (mp && !mp.went) hold = 1;
  else if (count) { hold = 2; const a = Math.ceil(count); count = Math.max(0, count - DT); const b = Math.ceil(count); if (a !== b || a === 4) { each(() => b ? say(String(b), '', 1.2) : say('Go on!', '', 1.2)); if (b) sound.tone(440, .16, .08); else { sound.tone(880, .5, .08); if (mp) mp.t0 = performance.now(); } } }
  else raceT += DT;
  let lead = -1e9;
  each((p, i) => {
    let q = inps[i] || still(); if (hold === 1) q = { ...still(), hand: true }; else if (hold) { car.rpm += (900 + q.throttle * 3500 - car.rpm) * .03; q = { ...q, hand: true, brake: 0, throttle: 0 }; }
    else if (route && !finish) time = mp ? (performance.now() - mp.t0) / 1000 : time + DT;
    if (!finish || !split) lead = Math.max(lead, prog); car.step(DT, q);
  });
  if (!count) for (const r of rivals) { r.step(DT, all, lead > 0 ? r.s - lead : 0); if (!mp && !r.done && r.s >= route.end) r.done = split ? raceT : time; if (r.gone) r.mesh.root.visible = false; }
  each((p, i) => {
    for (const r of rivals) if (!r.gone) { const k = bump(car, r); if (k > 1) { sound.thump(k); shake = Math.min(.5, k * .05); } }
    if (!finish) for (const q of players) if (q.i < i && !q.finish) { const k = bump(car, q.car); if (k > 1) { sound.thump(k); shake = q.shake = Math.min(.5, k * .05); } } // someone already home can't be in the way
    if (car.hit > 1) { sound.thump(car.hit); shake = Math.min(.8, car.hit * .06); } car.hit = 0; if (car.land > 2) { sound.thump(car.land * .6); car.land = 0; }
    if (!route) return; const q = route.project(car.x, car.z, prog); if (q.off < 25) { prog = q.s; best = Math.max(best, prog); offT = 0; } else offT += DT; if (offT > 4 && !finish && !msgT) say('Wrong road', p.src === null && !padUI || p.src === 'keys' ? 'Press R to go back' : `Press ${Nav.names(p.src === null ? myGp() : pads.find(g => g.index === p.src)).b} to go back`, 2);
    me.s = prog; me.v = car.speed; const a = route.at(prog); me.off = (car.x - a.x) * Math.cos(a.yaw) - (car.z - a.z) * Math.sin(a.yaw); if (!finish && prog >= route.end) finished();
  });
  if (endAt && !over && raceT > endAt) endSplit();
}
const all = { *[Symbol.iterator]() { for (const p of players) if (!split || !p.finish) yield p.me; for (const r of rivals) if (!r.gone) yield r; } };
function poseCars(dt) {
  each(() => { mine.pose({ x: car.x, y: car.y, z: car.z, yaw: car.yaw, pitch: car.pitch, roll: car.roll, leanP: car.leanP, leanR: car.leanR, heave: car.heave, steer: car.steer, dist: car.fwd * dt, brake: car.brake && mode === 'drive', lights: wx.wet || beam.intensity }); mine.tick(dt); puff(dt); });
  for (const r of rivals) { r.mesh.pose({ ...r, roll: 0, dist: r.v * dt, lights: wx.wet || beam.intensity }); r.mesh.tick(dt); }
}
const TURN = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // cars face +z, cameras -z
function view(dt) { // aim camera, sun, headlights and rain for the player being drawn
  for (const q of players) { const own = q === cur; (own ? mine : q.mine).hull.visible = !own || camMode !== 3 || mode === 'menu'; }
  camera(dt); const st = camMode > 1 && mode !== 'menu' && mine.scanning; ownArm.act(st || 0); if (st) { ownArm.root.position.set(.3, -.42, -.62).applyQuaternion(cam.quaternion).add(cam.position); ownArm.root.quaternion.premultiply(cam.quaternion.clone().multiply(TURN)); } if (shake > .01) { cam.position.x += (Math.random() - .5) * shake * .3; cam.position.y += (Math.random() - .5) * shake * .3; shake *= Math.exp(-dt * 7); }
  const near = (m, on) => { const e = m.root.position.distanceTo(cam.position); m.root.visible = on && !(camMode < 2 && mode !== 'menu' && e < 5); if (m.tag) { const k = Math.min(1, e / 16); m.tag.visible = m !== mine; m.tag.scale.set(3.2 * k, .6 * k, 1); } }; // don't look out from inside a car close behind, and keep close names small
  for (const q of players) if (q.mine) near(q === cur ? mine : q.mine, true); for (const q of rivals) near(q.mesh, !q.gone);
  sky.position.copy(cam.position); sky.material.uniforms.t.value = clock; const d = sky.material.uniforms.dir.value; const fx = car.x + Math.sin(car.yaw) * 22, fz = car.z + Math.cos(car.yaw) * 22; sun.target.position.set(Math.round(fx / 2) * 2, car.y, Math.round(fz / 2) * 2); sun.position.copy(sun.target.position).addScaledVector(d, 200); const sc = sun.shadow.camera; if (sc.right !== 60) { sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.updateProjectionMatrix(); }
  if (beam.intensity) { beam.position.set(car.x + Math.sin(car.yaw) * 1.9, car.y + .95, car.z + Math.cos(car.yaw) * 1.9); beam.target.position.set(car.x + Math.sin(car.yaw) * 30, car.y + .1 - Math.sin(car.pitch) * 30, car.z + Math.cos(car.yaw) * 30); }
  if (rain.visible) { const a = rain.geometry.attributes.position, p = a.array, vx = car.vx * .035, vz = car.vz * .035; rain.position.copy(cam.position); rain.seed.forEach((s, i) => { const w = (v, m) => ((v % m) + m) % m, x = w(s[0] - cam.position.x, 30) - 15, y = w(s[1] - clock * 11 - cam.position.y, 14) - 7, z = w(s[2] - cam.position.z, 30) - 15; p[i * 6] = x; p[i * 6 + 1] = y; p[i * 6 + 2] = z; p[i * 6 + 3] = x + vx * .5; p[i * 6 + 4] = y + .38; p[i * 6 + 5] = z + vz * .5; }); a.needsUpdate = true; }
}
function puff(dt) { // dust, spray and tyre smoke
  dust.org = dust.n % 400 === 0 && !dust.a.some(v => v > 0) ? [car.x, car.y, car.z] : dust.org; if (Math.hypot(car.x - dust.org[0], car.z - dust.org[2]) > 900) { dust.org = [car.x, car.y, car.z]; dust.a.fill(0); } dust.position.set(...dust.org); const loose = !['road', 'yard'].includes(car.surf); if (dt && car.speed > 5 && !car.air && (loose || car.slip > .2 || wx.wet)) { dust.material.uniforms.c.value.set(wx.wet ? '#c3ced2' : loose ? '#a99f7c' : '#dadada'); const i = dust.n++ % DN, s = dust.n % 2 ? .7 : -.7; dust.p[i * 3] = car.x - Math.sin(car.yaw) * 1.7 + Math.cos(car.yaw) * s - dust.org[0]; dust.p[i * 3 + 1] = car.y + .3 - dust.org[1]; dust.p[i * 3 + 2] = car.z - Math.cos(car.yaw) * 1.7 - Math.sin(car.yaw) * s - dust.org[2]; dust.a[i] = Math.min(.9, car.speed / 22); } for (let i = 0; i < DN; i++) if (dust.a[i] > 0) { dust.a[i] -= dt * .9; dust.p[i * 3 + 1] += dt * .8; } dust.geometry.attributes.position.needsUpdate = dust.geometry.attributes.a.needsUpdate = true;
}
function drawViews(dt) {
  poseCars(dt); if (!split) { view(dt); renderer.render(scene, cam); return; }
  renderer.setScissorTest(true); each((p, i) => { scenery.view(i); view(dt); const y = innerHeight - box[1] - box[3]; renderer.setViewport(box[0], y, box[2], box[3]); renderer.setScissor(box[0], y, box[2], box[3]); renderer.render(scene, cam); });
  renderer.setScissorTest(false); renderer.setViewport(0, 0, innerWidth, innerHeight); if (mode === 'drive') drawQuad(dt);
}
const follow = b => players.length > 1 ? scenery.follow(players.map(p => [p.car.x, p.car.z]), b, clock) : scenery.update(car.x, car.z, b, clock);
let last = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000, dt = Math.min(.1, raw || .016); last = now; if (hook.manual) return; if (mode === 'load') return; clock += dt;
  const live = mode === 'drive' && $('big').hidden; if (raw > .034 && mode === 'drive') { if ((slow += dt) > 3 && res > .55) { res *= .82; slow = 0; size(); } } else slow = Math.max(0, slow - dt * .5);
  readPads(); if (mode === 'drive' && !$('big').hidden) padMap(dt); if (mode === 'load') return;
  if (live || (mp && (mode === 'drive' || mode === 'pause'))) { let l = inputs(); if (mode === 'pause') padCard(); if (mode !== 'drive' || !live) l = [{ ...still(), brake: .4 }]; if (!split || mode === 'drive') { acc += dt; let n = 0; while (acc >= DT && n++ < 14) { sim(l); for (const q of l) q.up = q.down = false; acc -= DT; } if (n > 13) acc = 0; } } else if (mode === 'menu') { padMenu(); for (let i = 0; i < 2; i++) sim({}); } else if (mode === 'pause') padCard();
  if (mode === 'load') return; follow(5); netFrame(now, dt); drawViews(mode === 'pause' && !mp ? 0 : dt); if (mode === 'drive') each(() => hud(dt)); sound.update(players.map(p => p.car), mode === 'drive' && $('big').hidden, wx.wet);
}
const hook = { manual: false }; // small handle for automated checks
if (location.hash === '#test') window.__dmr = { hook, routeOf, get plan() { return { pl, pview, pat, picking }; }, get car() { return car; }, players, sync, use, each, goSplit, padMenu, readPads, padCard, inputs, follow, padMap, get pad() { return [myPad, padUI]; }, get split() { return split; }, get over() { return over; }, get raceT() { return raceT; }, get count() { return count; }, C, W, routes, byId, scenery, renderer, scene, cam, opt, start, menu, autopilot, sim, setGfx, setWeather, visuals(dt) { poseCars(dt); view(dt); }, hud, get mode() { return mode; }, get rivals() { return rivals; }, get prog() { return prog; }, get finish() { return finish; }, get car0() { return mine; }, get mp() { return mp; }, get session() { return session; }, netFrame, netTick, tch, get time() { return time; }, set camMode(v) { camMode = v; }, draw() { drawViews(.016); each(() => { hudT = 0; hud(.1); }); } };

opts('specs', Object.entries(SPECS).map(([k, s]) => [k, `${s.name}, ${s.hp} hp`]), 'spec'); opts('paints', PAINTS.map((p, i) => [i, p[0], p[1]]), 'paint', true); opts('weathers', Object.entries(WEATHER).map(([k, w]) => [k, w.n]), 'weather'); opts('levels', Object.entries(LEVELS).map(([k, l]) => [k, l[0]]), 'level'); opts('boxes', [['auto', 'Automatic'], ['manual', 'Manual']], 'box'); opts('gfx', Object.entries(GFX).map(([k, g]) => [k, g.n]), 'gfx');
$('bye').hidden = location.protocol !== 'game:'; $('bye').onclick = () => window.close();
document.fonts?.load('700 20px Overpass').catch(() => {}); setGfx(opt.gfx); requestAnimationFrame(frame); menu().then(() => { const j = /^#join-([a-z]{5})$/.exec(location.hash); if (j) { $('code').value = j[1].toUpperCase(); showNet(true); netSay('Put in your name and press Join.'); } });
