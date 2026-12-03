// Converts a RealityScan OBJ into a compact, simplified GLB for the web.
//
// usage (from a folder where `npm i meshoptimizer@0.21.0` was run):
//   MAX_EDGE=0.15 ROTATE=x90,z170 TEXTURE=scan_diffuse.jpg \
//     node convert-scan.mjs <in.obj> <out.glb> [targetTriangles=160000]
//
// - with TEXTURE set: keeps the UVs and points the material at that image
//   (a path relative to the .glb). Without it: keeps the per-vertex colours,
//   converted from sRGB to linear as glTF expects
// - removes the reconstruction-box fill triangles and stray crumbs
// - simplifies with meshoptimizer (UV seams are preserved)
import fs from 'node:fs';
import { MeshoptSimplifier } from 'meshoptimizer';

const [inPath, outPath, targetArg] = process.argv.slice(2);
const target = Number(targetArg || 160000);
const TEXTURE = process.env.TEXTURE || '';

const text = fs.readFileSync(inPath, 'utf8');
const oPos = [], oCol = [], oUV = [];
// one output vertex per distinct (position, uv) pair
const key = new Map(), pos = [], col = [], uv = [], orig = [], idx = [];
const vert = (vi, ti) => {
  const k = vi * 1e7 + (TEXTURE ? ti + 1 : 0);
  let id = key.get(k);
  if (id === undefined) {
    id = orig.length; key.set(k, id); orig.push(vi);
    pos.push(oPos[vi * 3], oPos[vi * 3 + 1], oPos[vi * 3 + 2]);
    col.push(oCol[vi * 3], oCol[vi * 3 + 1], oCol[vi * 3 + 2]);
    uv.push(ti >= 0 ? oUV[ti * 2] : 0, ti >= 0 ? 1 - oUV[ti * 2 + 1] : 0); // glTF V points down
  }
  return id;
};
for (const line of text.split('\n')) {
  if (line.startsWith('v ')) {
    const p = line.trim().split(/\s+/);
    oPos.push(+p[1], +p[2], +p[3]);
    oCol.push(p.length >= 7 ? +p[4] : 1, p.length >= 7 ? +p[5] : 1, p.length >= 7 ? +p[6] : 1);
  } else if (line.startsWith('vt ')) {
    const p = line.trim().split(/\s+/);
    oUV.push(+p[1], +p[2]);
  } else if (line.startsWith('f ')) {
    const nv = oPos.length / 3, nt = oUV.length / 2;
    const v = line.trim().split(/\s+/).slice(1).map((s) => {
      const [a, b] = s.split('/');
      const vi = parseInt(a, 10), ti = b ? parseInt(b, 10) : 0;
      return vert(vi < 0 ? nv + vi : vi - 1, !b ? -1 : ti < 0 ? nt + ti : ti - 1);
    });
    for (let k = 1; k + 1 < v.length; k++) idx.push(v[0], v[k], v[k + 1]);
  }
}
const P = new Float32Array(pos);
console.log('in:', oPos.length / 3, 'positions', P.length / 3, 'verts', idx.length / 3, 'tris');

// 1) drop the big flat "fill" triangles RealityScan stretches across the
//    reconstruction box (real scan detail has edges well under this)
const MAX_EDGE = Number(process.env.MAX_EDGE || 0.06);
const d = (a, b) => Math.hypot(P[a * 3] - P[b * 3], P[a * 3 + 1] - P[b * 3 + 1], P[a * 3 + 2] - P[b * 3 + 2]);
let kept = [];
for (let i = 0; i < idx.length; i += 3) {
  const [a, b, c] = [idx[i], idx[i + 1], idx[i + 2]];
  if (Math.max(d(a, b), d(b, c), d(c, a)) <= MAX_EDGE) kept.push(a, b, c);
}
// 2) keep the largest connected piece (drops floating crumbs); connectivity
//    uses the original positions so UV seams don't split the surface
const parent = new Int32Array(oPos.length / 3).map((_, i) => i);
const find = (x) => { while (parent[x] !== x) x = parent[x] = parent[parent[x]]; return x; };
for (let i = 0; i < kept.length; i += 3) {
  const r = find(orig[kept[i]]);
  parent[find(orig[kept[i + 1]])] = r; parent[find(orig[kept[i + 2]])] = find(orig[kept[i]]);
}
const size = new Map();
for (let i = 0; i < kept.length; i += 3) { const r = find(orig[kept[i]]); size.set(r, (size.get(r) || 0) + 1); }
const biggest = [...size.entries()].sort((a, b) => b[1] - a[1])[0][0];
kept = kept.filter((_, i) => find(orig[kept[i - (i % 3)]]) === biggest);
let I = new Uint32Array(kept);
console.log('cleaned:', I.length / 3, 'tris (max edge', MAX_EDGE + ')');

await MeshoptSimplifier.ready;
if (I.length / 3 > target) {
  const [out, err] = MeshoptSimplifier.simplify(I, P, 3, target * 3, 0.01);
  I = out;
  console.log('simplified to', I.length / 3, 'tris, error', err.toFixed(5));
}

// optional re-orientation baked into the vertices, e.g. ROTATE=x90,z170,y20
// (steps applied in order, degrees, right-handed about world axes)
for (const step of (process.env.ROTATE || '').split(',').filter(Boolean)) {
  const ax = step[0], a = (Number(step.slice(1)) * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
  const [i, j] = ax === 'x' ? [1, 2] : ax === 'y' ? [2, 0] : [0, 1];
  for (let v = 0; v < P.length; v += 3) {
    const p = P[v + i], q = P[v + j];
    P[v + i] = p * c - q * s; P[v + j] = p * s + q * c;
  }
}

// compact: keep only referenced vertices
const remap = new Int32Array(P.length / 3).fill(-1);
const nP = [], nC = [], nT = [];
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const nI = new Uint32Array(I.length);
for (let i = 0; i < I.length; i++) {
  const v = I[i];
  if (remap[v] < 0) {
    remap[v] = nP.length / 3;
    nP.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]);
    nC.push(toLin(col[v * 3]), toLin(col[v * 3 + 1]), toLin(col[v * 3 + 2]));
    nT.push(uv[v * 2], uv[v * 2 + 1]);
  }
  nI[i] = remap[v];
}
const vCount = nP.length / 3;
const posBuf = new Float32Array(nP);
const colBuf = new Uint16Array(vCount * 4);
for (let i = 0; i < vCount; i++) {
  for (let k = 0; k < 3; k++) colBuf[i * 4 + k] = Math.round(Math.min(1, Math.max(0, nC[i * 3 + k])) * 65535);
  colBuf[i * 4 + 3] = 65535;
}
const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
for (let i = 0; i < vCount; i++) for (let k = 0; k < 3; k++) {
  min[k] = Math.min(min[k], posBuf[i * 3 + k]); max[k] = Math.max(max[k], posBuf[i * 3 + k]);
}
console.log('out:', vCount, 'verts', nI.length / 3, 'tris; bbox', min.map((x) => x.toFixed(3)), max.map((x) => x.toFixed(3)));

// ---- GLB ----
const attr = TEXTURE
  ? { name: 'TEXCOORD_0', buf: new Float32Array(nT), acc: { componentType: 5126, type: 'VEC2' } }
  : { name: 'COLOR_0', buf: colBuf, acc: { componentType: 5123, normalized: true, type: 'VEC4' } };
const parts = [Buffer.from(posBuf.buffer), Buffer.from(attr.buf.buffer), Buffer.from(nI.buffer)];
const views = []; let off = 0;
for (const [i, b] of parts.entries()) {
  views.push({ buffer: 0, byteOffset: off, byteLength: b.length, target: i < 2 ? 34962 : 34963 });
  off += b.length;
}
const bin = Buffer.concat(parts);
const pbr = { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.85 };
if (TEXTURE) pbr.baseColorTexture = { index: 0 };
const json = {
  asset: { version: '2.0', generator: 'convert-scan.mjs' },
  scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0, name: 'scan' }],
  meshes: [{ primitives: [{ attributes: { POSITION: 0, [attr.name]: 1 }, indices: 2, material: 0 }] }],
  materials: [{ pbrMetallicRoughness: pbr, doubleSided: true }],
  ...(TEXTURE && {
    textures: [{ source: 0, sampler: 0 }],
    images: [{ uri: TEXTURE }],
    samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 33071, wrapT: 33071 }],
  }),
  buffers: [{ byteLength: bin.length }],
  bufferViews: views,
  accessors: [
    { bufferView: 0, componentType: 5126, count: vCount, type: 'VEC3', min, max },
    { bufferView: 1, count: vCount, ...attr.acc },
    { bufferView: 2, componentType: 5125, count: nI.length, type: 'SCALAR' },
  ],
};
let js = Buffer.from(JSON.stringify(json));
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
const binP = Buffer.concat([bin, Buffer.alloc((4 - (bin.length % 4)) % 4)]);
const header = Buffer.alloc(12);
header.writeUInt32LE(0x46546c67, 0); header.writeUInt32LE(2, 4);
header.writeUInt32LE(12 + 8 + js.length + 8 + binP.length, 8);
const chunk = (len, type) => { const b = Buffer.alloc(8); b.writeUInt32LE(len, 0); b.writeUInt32LE(type, 4); return b; };
fs.writeFileSync(outPath, Buffer.concat([header, chunk(js.length, 0x4e4f534a), js, chunk(binP.length, 0x004e4942), binP]));
console.log('wrote', outPath, (fs.statSync(outPath).size / 1e6).toFixed(1), 'MB');
