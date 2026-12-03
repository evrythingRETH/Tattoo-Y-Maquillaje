// FBX (non-indexed, vertex colours) -> welded OBJ with "v x y z r g b", for convert-scan.mjs
// usage (with three@0.160.0 installed): node fbx-to-obj.mjs <in.fbx> <out.obj>
import fs from 'fs';
globalThis.self = globalThis; globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ style:{}, addEventListener(){}, }) };
const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
const buf = fs.readFileSync(process.argv[2]);
const obj = new FBXLoader().parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset+buf.byteLength), '');
obj.updateMatrixWorld(true);
const vlines = [], flines = [];
const key = new Map(); let n = 0; const v = new THREE.Vector3();
obj.traverse(o => { if (!o.isMesh) return;
  const p = o.geometry.attributes.position, c = o.geometry.attributes.color;
  const id = new Uint32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld);
    const k = v.x.toFixed(5)+','+v.y.toFixed(5)+','+v.z.toFixed(5);
    let j = key.get(k);
    if (j === undefined) { j = ++n; key.set(k, j); vlines.push(`v ${v.x} ${v.y} ${v.z} ${c.getX(i).toFixed(4)} ${c.getY(i).toFixed(4)} ${c.getZ(i).toFixed(4)}`); }
    id[i] = j;
  }
  for (let i = 0; i < p.count; i += 3) flines.push(`f ${id[i]} ${id[i+1]} ${id[i+2]}`);
});
fs.writeFileSync(process.argv[3], vlines.join('\n') + '\n' + flines.join('\n') + '\n');
console.log('verts', n, 'faces', flines.length);
