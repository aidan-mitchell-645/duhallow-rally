// Small mesh builder: collects triangles per material, with colours, then makes Three.js geometry.
import * as THREE from '../lib/three.module.min.js';
export class Geo {
  constructor() { this.p = []; this.c = []; this.u = []; this.i = []; this.n = null; }
  v(x, y, z, c, u = 0, v = 0) { this.p.push(x, y, z); this.c.push(c[0], c[1], c[2]); this.u.push(u, v); return this.p.length / 3 - 1; }
  tri(a, b, c) { this.i.push(a, b, c); }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // flat quad from 4 points, own vertices
  face(A, B, C, D, c, uv = [[0, 0], [1, 0], [1, 1], [0, 1]]) { const a = this.v(...A, c, ...uv[0]), b = this.v(...B, c, ...uv[1]), e = this.v(...C, c, ...uv[2]), f = this.v(...D, c, ...uv[3]); this.quad(a, b, e, f); }
  box(x, y, z, sx, sy, sz, c) {
    const a = sx / 2, b = sy / 2, d = sz / 2, q = (s) => s.map(([i, j, k]) => [x + i * a, y + j * b, z + k * d]);
    for (const f of [[[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]], [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]], [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]], [[-1, 1, 1], [1, 1, 1], [1, 1, -1], [-1, 1, -1]], [[-1, -1, -1], [1, -1, -1], [1, -1, 1], [-1, -1, 1]]]) this.face(...q(f), c);
  }
  // append a Three geometry with a transform and a colour
  add(g, m, c) {
    const src = g.toNonIndexed ? (g.index ? g.toNonIndexed() : g) : g, q = src.attributes.position, uv = src.attributes.uv, t = new THREE.Vector3(), flip = m.determinant() < 0; const s = this.p.length / 3;
    for (let k = 0; k < q.count; k++) { t.fromBufferAttribute(q, k).applyMatrix4(m); this.v(t.x, t.y, t.z, c, uv ? uv.getX(k) : 0, uv ? uv.getY(k) : 0); }
    for (let k = 0; k < q.count; k += 3) flip ? this.tri(s + k, s + k + 2, s + k + 1) : this.tri(s + k, s + k + 1, s + k + 2);
  }
  build(normals = true) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(this.u), 2));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.i), 1) : new THREE.BufferAttribute(new Uint16Array(this.i), 1));
    if (this.n) g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3)); else if (normals) g.computeVertexNormals();
    g.computeBoundingSphere(); return g;
  }
}
export const rgb = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export const mul = (c, f) => [c[0] * f, c[1] * f, c[2] * f];
export function canvasTex(w, h, draw, rep = true, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
