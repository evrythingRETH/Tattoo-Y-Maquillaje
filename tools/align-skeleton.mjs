// Poses and aligns 'Lowpoly Human Skeleton (Rigged)' to fit inside Ezren_SimpleHumanBody.fbx,
// then writes a static, texture-free copy to 3D_models/skeleton_aligned/ (same units + origin as the body).
// It also shrinks/nudges the skull and hands until they sit inside the body surface (takes ~15 min).
// Re-run only if you swap either model. Needs Node and three.js:
//   cd tools && npm i three@0.160.0
//   node align-skeleton.mjs "<path to website folder>" "<path to website folder>/3D_models/skeleton_aligned"

import fs from 'fs';
globalThis.ProgressEvent=class{constructor(t,o){Object.assign(this,o)}};globalThis.self=globalThis;globalThis.window=globalThis;globalThis.document={createElementNS:()=>({style:{},addEventListener(){}})};
const THREE=await import('three');
const {GLTFLoader}=await import('three/examples/jsm/loaders/GLTFLoader.js');
const {FBXLoader}=await import('three/examples/jsm/loaders/FBXLoader.js');
const SITE=process.argv[2], OUTDIR=process.argv[3];
const SK=SITE+'/3D_models/Lowpoly Human Skeleton (Rigged)';
const V=(x=0,y=0,z=0)=>new THREE.Vector3(x,y,z);

/* ---------- body points ---------- */
const fb=fs.readFileSync(SITE+'/3D_models/Ezren_SimpleHumanBody.fbx');
const body=new FBXLoader().parse(fb.buffer.slice(fb.byteOffset,fb.byteOffset+fb.byteLength),'');body.updateMatrixWorld(true);
const B=[];body.traverse(o=>{if(o.isMesh){const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++)B.push(V().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld));}});
const cen=(arr)=>arr.reduce((a,p)=>a.add(p),V()).divideScalar(arr.length);
const bodyMinY=Math.min(...B.map(p=>p.y)), bodyMaxY=Math.max(...B.map(p=>p.y));
// limb centerlines: centroid per y-slice
function centerline(filter, y0, y1, step=4){const out=[];for(let y=y0;y<y1;y+=step){const s=B.filter(p=>p.y>=y&&p.y<y+step&&filter(p));if(s.length>3)out.push(cen(s));}return out;}
const fitLine=(pts)=>{const c=cen(pts);let best=null,bv=-1;// principal direction via power iteration
  const m=[[0,0,0],[0,0,0],[0,0,0]];for(const p of pts){const d=p.clone().sub(c).toArray();for(let i=0;i<3;i++)for(let k=0;k<3;k++)m[i][k]+=d[i]*d[k];}
  let v=[0,1,0];for(let it=0;it<50;it++){const n=[0,1,2].map(i=>m[i][0]*v[0]+m[i][1]*v[1]+m[i][2]*v[2]);const l=Math.hypot(...n);v=n.map(x=>x/l);}
  const dir=V(...v);if(dir.y>0)dir.negate();return {c,dir};}; // dir points downward
const bodyArm={ '+':fitLine(centerline(p=>p.x>21,82,124)), '-':fitLine(centerline(p=>p.x<-21,82,124)) };
const bodyLeg={ '+':fitLine(centerline(p=>p.x>0,12,80)), '-':fitLine(centerline(p=>p.x<0,12,80)) };
const pelvisBody=cen(B.filter(p=>p.y>88&&p.y<100&&Math.abs(p.x)<17));
const neckBody=cen(B.filter(p=>p.y>150&&p.y<158));
console.log('body arm+',bodyArm['+'],'leg+',bodyLeg['+'],'pelvis',pelvisBody,'neck',neckBody);

/* ---------- skeleton ---------- */
const j=JSON.parse(fs.readFileSync(SK+'/Lowpoly Human Skeleton (Rigged).gltf'));
delete j.images;delete j.textures;delete j.samplers;j.materials=j.materials.map(m=>({name:m.name}));
j.buffers[0].uri='data:application/octet-stream;base64,'+fs.readFileSync(SK+'/Lowpoly Human Skeleton (Rigged).bin').toString('base64');
const g=await new Promise((res,rej)=>new GLTFLoader().parse(JSON.stringify(j),'',res,rej));
const wrap=new THREE.Group();wrap.add(g.scene);
const meshes=[];let skel;g.scene.traverse(o=>{if(o.isSkinnedMesh){meshes.push(o);skel=o.skeleton;}});
const bone=n=>skel.bones.find(b=>b.name.startsWith(n));
const wp=b=>{wrap.updateMatrixWorld(true);return b.getWorldPosition(V());};
function skinPts(){wrap.updateMatrixWorld(true);skel.update();const out=[];for(const m of meshes){const p=m.geometry.attributes.position;for(let i=0;i<p.count;i++){const v=V().fromBufferAttribute(p,i);m.applyBoneTransform(i,v);out.push(v.applyMatrix4(m.matrixWorld));}}return out;}

// 1. turn to face +z: hip vector (model L -> R) must point to -x
const L=bone('bone_Leg_L_thig'),R=bone('bone_Leg_R_thig');
let d=wp(R).sub(wp(L));d.y=0;d.normalize();
const qY=new THREE.Quaternion().setFromUnitVectors(d,V(1,0,0));
wrap.quaternion.premultiply(qY);
// 2. match spine lean to body (pelvis -> neck)
const spineS=wp(bone('Bone024')).sub(wp(bone('Bone019'))).normalize();
const spineB=neckBody.clone().sub(pelvisBody).normalize();
wrap.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(spineS,spineB));
// 3. scale: skeleton spans from sole+1.5 to top-4.5
let P=skinPts();let bx=new THREE.Box3().setFromPoints(P);
const targetH=(bodyMaxY-4.5)-(bodyMinY+1.5);
wrap.scale.setScalar(targetH/(bx.max.y-bx.min.y));
// 4. translate: pelvis xz onto body pelvis, feet onto sole
P=skinPts();bx.setFromPoints(P);
const root=wp(bone('Bone019'));
wrap.position.add(V(pelvisBody.x-root.x,(bodyMinY+1.5)-bx.min.y,pelvisBody.z-root.z));

// 5. pose limbs: rotate a bone so (joint -> end joint) points along the body's limb line
function aimBone(b, endBone, line){
  const S=wp(b), E=wp(endBone);
  const len=E.distanceTo(S);
  // point on body line at distance len from S (downward solution)
  const {c,dir}=line;const oc=S.clone().sub(c);
  const bq=oc.dot(dir), cq=oc.lengthSq()-len*len;const t=bq+Math.sqrt(Math.max(0,bq*bq-cq));
  const T=c.clone().add(dir.clone().multiplyScalar(t));
  const from=E.clone().sub(S).normalize(), to=T.clone().sub(S).normalize();
  const qWorld=new THREE.Quaternion().setFromUnitVectors(from,to);
  // apply world-space rotation to bone: q_local' = parentWorld^-1 * qWorld * boneWorld
  const pw=new THREE.Quaternion();b.parent.getWorldQuaternion(pw);
  const bw=new THREE.Quaternion();b.getWorldQuaternion(bw);
  b.quaternion.copy(pw.clone().invert().multiply(qWorld).multiply(bw));
  console.log(b.name,'rotated',(2*Math.acos(Math.min(1,Math.abs(qWorld.w)))*180/Math.PI).toFixed(1),'deg; end now',wp(endBone).toArray().map(n=>n.toFixed(1)),'target',T.toArray().map(n=>n.toFixed(1)));
}
const side=b=>wp(b).x>0?'+':'-';
const chains=[['Bone001(mirrored)','Bone002(mirrored)','Bone003(mirrored)',bodyArm],['Bone001_','Bone002_','Bone003_',bodyArm],
 ['bone_Leg_L_thig','bone_Leg_L_calf','bone_L_foot',bodyLeg],['bone_Leg_R_thig','bone_Leg_R_calf','bone_R_foot',bodyLeg]];
for(const [a,b,c,lines] of chains){const A=bone(a),Bn=bone(b),C=bone(c);const line=lines[side(A)];aimBone(A,Bn,line);aimBone(Bn,C,line);}
// hands: point them down the arm line and shrink a little so the fingers stay inside the body's hand
for(const [h,tip] of [['Bone003(mirrored)','Bone008(mirrored)'],['Bone003_','Bone011_']]){const H=bone(h);H.scale.setScalar(0.8);aimBone(H,bone(tip),bodyArm[side(H)]);}

/* ---------- report ---------- */
P=skinPts();bx.setFromPoints(P);console.log('skeleton box',bx.min,bx.max,'body y',bodyMinY,bodyMaxY);
const N=20;for(let k=0;k<N;k++){const lo=bodyMinY+(bodyMaxY-bodyMinY)*k/N,hi=lo+(bodyMaxY-bodyMinY)/N;
 const row=(arr)=>{const h=new Array(30).fill(0);for(const p of arr)if(p.y>=lo&&p.y<hi)h[Math.max(0,Math.min(29,Math.floor((p.x+48)/96*30)))]++;return h;};
 const hb=row(B),hs=row(P);console.log(lo.toFixed(0).padStart(4),hb.map((c,i)=>hs[i]?(c?'@':'X'):(c?'.':' ')).join(''));}
// skeleton points outside the body silhouette per slice?

/* ---------- bake: static mesh in body coordinates ---------- */
const pos=[],idx=[],tag=[];let base=0;
// which hand (if any) a vertex belongs to: its strongest bone is the wrist bone or one of its children
const handOf=new Map();
for(const [name,label] of [['Bone003(mirrored)','handA'],['Bone003_','handB']])bone(name).traverse(b=>handOf.set(b,label));
for(const m of meshes){const p=m.geometry.attributes.position;const ix=m.geometry.index;const si=m.geometry.attributes.skinIndex,sw=m.geometry.attributes.skinWeight;
  const isSkull=/skull/.test(m.name);
  for(let i=0;i<p.count;i++){const v=V().fromBufferAttribute(p,i);m.applyBoneTransform(i,v);v.applyMatrix4(m.matrixWorld);pos.push(v.x,v.y,v.z);
    let t='bone';if(isSkull)t='skull';else{let best=0,bi=0;for(let k=0;k<4;k++){const w=sw.getComponent(i,k);if(w>best){best=w;bi=si.getComponent(i,k);}}t=handOf.get(m.skeleton.bones[bi])||'bone';}
    tag.push(t);}
  for(let i=0;i<ix.count;i++)idx.push(ix.getX(i)+base);base+=p.count;}

/* ---------- fit skull + hands inside the body surface ---------- */
// inside test: a point is inside when rays in at least 2 of 3 directions cross the body surface an odd number of times
let bodyMesh;body.traverse(o=>{if(o.isMesh)bodyMesh=o;});
bodyMesh.material=new THREE.MeshBasicMaterial({side:THREE.DoubleSide});
const rc=new THREE.Raycaster();const rays=[V(1,0.013,0.021).normalize(),V(-0.017,1,0.011).normalize(),V(0.012,-0.019,-1).normalize()];
const inside=(v)=>{let n=0;for(const d of rays){rc.set(v,d);if(rc.intersectObject(bodyMesh,false).length%2)n++;if(n>=2)return true;}return false;};
function fitGroup(label,pivot,{scales,offsets}){
  const ids=[];tag.forEach((t,i)=>{if(t===label)ids.push(i);});
  const sample=ids.filter((_,k)=>k%3===0);
  const at=(i,s,o)=>V(pos[i*3],pos[i*3+1],pos[i*3+2]).sub(pivot).multiplyScalar(s).add(pivot).add(o);
  const outside=(s,o)=>sample.reduce((n,i)=>n+(inside(at(i,s,o))?0:1),0);
  const before=outside(1,V());let best={s:1,o:V(),out:before,score:Infinity};
  for(const s of scales)for(const o of offsets){const out=outside(s,o);
    // prefer: few points outside, then as little shrinking / moving as possible
    const score=out/sample.length*100+(1-s)*40+o.length()*0.6;if(score<best.score)best={s,o,out,score};}
  for(const i of ids){at(i,best.s,best.o).toArray(pos,i*3);}
  console.log(label,'outside before',before,'after',best.out,'of',sample.length,'scale',best.s,'offset',best.o.toArray().map(n=>n.toFixed(1)));
}
const range=(a,b,st)=>{const r=[];for(let x=a;x<=b+1e-9;x+=st)r.push(+x.toFixed(3));return r;};
const grid=(xs,ys,zs)=>{const r=[];for(const x of xs)for(const y of ys)for(const z of zs)r.push(V(x,y,z));return r;};
// skull: scale about the bottom-centre of the skull (where it meets the neck) and nudge up/back
{const sk=[];tag.forEach((t,i)=>{if(t==='skull')sk.push(V(pos[i*3],pos[i*3+1],pos[i*3+2]));});const b=new THREE.Box3().setFromPoints(sk);
 const pivot=V((b.min.x+b.max.x)/2,b.min.y,(b.min.z+b.max.z)/2);
 fitGroup('skull',pivot,{scales:range(0.7,1,0.05),offsets:grid([0],range(0,8,1),range(-5,3,1))});}
// hands: scale about the wrist joint and nudge toward the body's hand
for(const [name,label] of [['Bone003(mirrored)','handA'],['Bone003_','handB']])
  fitGroup(label,wp(bone(name)),{scales:range(0.6,1,0.05),offsets:grid(range(-3,3,1.5),range(-2,4,2),range(-6,2,1))});
const posA=new Float32Array(pos),idxA=new Uint32Array(idx);
const mn=[0,1,2].map(a=>Math.min(...posA.filter((_,i)=>i%3===a))),mx=[0,1,2].map(a=>Math.max(...posA.filter((_,i)=>i%3===a)));
const bin=Buffer.concat([Buffer.from(posA.buffer),Buffer.from(idxA.buffer)]);
fs.mkdirSync(OUTDIR,{recursive:true});
fs.writeFileSync(OUTDIR+'/skeleton_aligned.bin',bin);
fs.writeFileSync(OUTDIR+'/skeleton_aligned.gltf',JSON.stringify({
  asset:{version:'2.0',generator:'baked from "Lowpoly Human Skeleton (Rigged)", posed + aligned to Ezren_SimpleHumanBody.fbx (same units/origin)'},
  scene:0,scenes:[{nodes:[0]}],nodes:[{name:'skeleton',mesh:0}],
  meshes:[{name:'skeleton',primitives:[{attributes:{POSITION:0},indices:1}]}],
  accessors:[{bufferView:0,componentType:5126,count:posA.length/3,type:'VEC3',min:mn,max:mx},{bufferView:1,componentType:5125,count:idxA.length,type:'SCALAR'}],
  bufferViews:[{buffer:0,byteOffset:0,byteLength:posA.byteLength,target:34962},{buffer:0,byteOffset:posA.byteLength,byteLength:idxA.byteLength,target:34963}],
  buffers:[{uri:'skeleton_aligned.bin',byteLength:bin.length}]}));
console.log('baked',posA.length/3,'verts',idxA.length/3,'tris',bin.length,'bytes');
// side-view check (z vs y)
console.log('--- side view (z), . body  @ both  X skeleton only');
for(let k=0;k<N;k++){const lo=bodyMinY+(bodyMaxY-bodyMinY)*k/N,hi=lo+(bodyMaxY-bodyMinY)/N;
 const row=(arr)=>{const h=new Array(24).fill(0);for(const p of arr)if(p.y>=lo&&p.y<hi)h[Math.max(0,Math.min(23,Math.floor((p.z+32)/50*24)))]++;return h;};
 const hb=row(B),hs=row(P);console.log(lo.toFixed(0).padStart(4),hb.map((c,i)=>hs[i]?(c?'@':'X'):(c?'.':' ')).join(''));}
