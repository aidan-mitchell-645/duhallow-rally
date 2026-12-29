// Working the menus from a controller: which way the pad points, moving the highlight between buttons, and a screen keyboard.
const vis = e => !e.disabled && !e.closest('[hidden]') && e.getClientRects().length > 0;
const list = root => [...root.querySelectorAll('button,select,input')].filter(e => vis(e) && !e.closest('#credit'));

// Directions from the D-pad or left stick of any pad; held directions repeat.
let held = '', since = 0, fired = 0, frames = 0;
export function direction(pads, now = performance.now()) {
  let x = 0, y = 0;
  for (const g of pads) {
    const b = i => g.buttons[i]?.pressed || g.buttons[i]?.value > .5; let u = (b(15) ? 1 : 0) - (b(14) ? 1 : 0), v = (b(13) ? 1 : 0) - (b(12) ? 1 : 0);
    if (g.mapping !== 'standard' && g.axes.length > 9 && Math.abs(g.axes[9]) <= 1.01) { const h = Math.round((g.axes[9] + 1) * 3.5); u = [0, 1, 1, 1, 0, -1, -1, -1][h] || 0; v = [-1, -1, 0, 1, 1, 1, 0, -1][h] || 0; } // older pads report the D-pad as one axis
    if (!u && !v) { const a = g.axes[0] || 0, c = g.axes[1] || 0; if (Math.hypot(a, c) > .55) Math.abs(a) > Math.abs(c) ? u = Math.sign(a) : v = Math.sign(c); }
    if (u || v) { x = u; y = v; break; }
  }
  if (x && y) x = 0; const k = x || y ? x + ',' + y : ''; if (k !== held) { held = k; frames = 0; since = fired = now; return k ? [x, y] : null; }
  if (!k || ++frames < 5 || now - since < 380 || now - fired < 110) return null; fired = now; return [x, y];
}

// Moves the highlight to the nearest control that way. Lists of choices are entered at the chosen one.
const group = e => e.closest('.opts,#routes'), chosen = g => g.querySelector('[aria-pressed=true],[aria-selected=true]');
export function focusOn(e) { if (!e) return; e.focus(); e.scrollIntoView({ block: 'nearest' }); if (e.closest('#routes') && e.getAttribute('aria-selected') !== 'true') e.click(); }
export function current(root) { const a = document.activeElement; return a && root.contains(a) && vis(a) && a.matches('button,select,input') ? a : null; }
export function move(root, [dx, dy], first) {
  const at = current(root); if (!at) return focusOn(first && vis(first) ? first : list(root)[0]); const A = at.getBoundingClientRect(); let best = null, m = 1e9;
  for (const e of list(root)) {
    if (e === at) continue; const B = e.getBoundingClientRect(), gap = dx ? (dx > 0 ? B.left - A.right : A.left - B.right) : dy > 0 ? B.top - A.bottom : A.top - B.bottom; if (gap < -4) continue;
    const off = dx ? Math.max(0, B.top - A.bottom, A.top - B.bottom) : Math.max(0, B.left - A.right, A.left - B.right), mid = dx ? Math.abs(B.top + B.bottom - A.top - A.bottom) : Math.abs(B.left + B.right - A.left - A.right), s = Math.max(0, gap) + off * 2.5 + mid * .12; if (s < m) { m = s; best = e; }
  }
  if (!best) return; const g = group(best); if (g && g !== group(at)) best = chosen(g) || best; focusOn(best);
}
export function step(sel, d) { const n = sel.options.length; if (!n) return; sel.selectedIndex = (sel.selectedIndex + d + n) % n; sel.dispatchEvent(new Event('change')); sel.focus(); }

// Screen keyboard for the name and the race code.
let field = null; const osk = document.getElementById('osk'), shown = document.getElementById('osktxt');
export const typingOn = () => field && !osk.hidden;
const draw = () => { shown.textContent = field.value || ' '; };
function type(c) { if (field.value.length >= field.maxLength) return; field.value += field.id === 'code' || !field.value || /[ -]$/.test(field.value) ? c : c.toLowerCase(); draw(); }
export const rub = () => { field.value = field.value.slice(0, -1); draw(); };
export function closeKeys() { if (!field) return; osk.hidden = true; const f = field; field = null; focusOn(f); f.dispatchEvent(new Event('change')); }
export function openKeys(input) {
  field = input; document.getElementById('oskh').textContent = input.id === 'code' ? 'Race code' : input.id === 'pin0' ? 'Start: a place or Eircode' : input.id === 'pin1' ? 'Finish: a place or Eircode' : 'Your name'; const K = document.getElementById('oskk'), b = (t, f, cls = '') => { const x = document.createElement('button'); x.type = 'button'; x.textContent = t; x.className = cls; x.onclick = f; return x; };
  const keys = input.id === 'code' ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-'"; K.replaceChildren(...[...keys].map(c => b(c, () => type(c)))); if (input.id !== 'code') K.append(b('Space', () => type(' '), 'wide')); K.append(b('Delete', rub, 'wide'), b('Done', closeKeys, 'wide'));
  osk.hidden = false; draw(); focusOn(K.firstChild);
}
osk.addEventListener('submit', e => e.preventDefault());

// Button names as printed on the controller in use.
export const names = g => /054c|playstation|dualsense|dualshock|^wireless controller/i.test(g?.id || '') ? { a: 'Cross', b: 'Circle', x: 'Square', y: 'Triangle', lb: 'L1', rb: 'R1', start: 'Options', view: 'Share', lt: 'L2', rt: 'R2' } : { a: 'A', b: 'B', x: 'X', y: 'Y', lb: 'LB', rb: 'RB', start: 'Menu', view: 'View', lt: 'LT', rt: 'RT' };
