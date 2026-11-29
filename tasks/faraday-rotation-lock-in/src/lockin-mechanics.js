import {THREE} from '../shared/stage.js';
import {AC} from './lockin-geometry.js';
import {MECHANICS as M,sweepBox,signedBoxOverlap,signedTriangleSweep,signedSweeps} from './geometry.js';

// Rigid controls have actual stops. Certify their full continuous swept mesh
// envelopes, not just the sampled orientations or overlapping bounding boxes.
export function createACAudit(stage,state,moving,checks){
 const L=AC.layout,knobIds=['current','analyzer','phase','tau'];
 const specs=knobIds.map(id=>({id,axis:2,origin:L.controls[id],radius:Math.hypot(AC.knobRadius+.55,.6),
  lo:-3.5,hi:4.7,offset:[0,0],command:[AC[id].min,AC[id].max],
  unit:id==='current'?'A rms':id==='tau'?'s':'deg',
  revolutions:[0,(AC[id].max-AC[id].min)/AC[id].perTurn]}));
 for(const id of ['power','reverse'])specs.push({id,axis:2,origin:L.controls[id],radius:9,
  lo:-2.5,hi:2.5,offset:[-.7,0],command:[0,.7],unit:'mm stroke'});
 specs.push({id:'rotor',axis:0,origin:[L.analyzerX,L.axis[1],L.axis[2]],radius:37,
  lo:-5.3,hi:4,offset:[0,0],command:[0,180],unit:'deg',revolutions:[0,.5]});
 const properties={current:'currentA',analyzer:'analyzerDeg',phase:'phaseDeg',tau:'timeConstantS',rotor:'analyzerDeg'};
 const nodes=new Set();Object.values(moving).forEach(o=>o.traverse(n=>nodes.add(n)));
 const vector=new THREE.Vector3(),axes=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
 const seen=Object.fromEntries(specs.map(s=>[s.id,{min:Infinity,max:-Infinity}]));
 let statics=[],maxSigned=-Infinity,meshError=0,poseError=0,worst=null,records=0,triangleTests=0;
 const vertices=o=>{
  const result=[];o.traverse(n=>{const a=n.geometry?.attributes?.position;if(a)for(let i=0;i<a.count;i++)
   result.push(vector.fromBufferAttribute(a,i).applyMatrix4(n.matrixWorld).toArray());});return result;
 };
 const bounds=p=>({min:[0,1,2].map(k=>Math.min(...p.map(v=>v[k]))),max:[0,1,2].map(k=>Math.max(...p.map(v=>v[k])))});
 function profile(points,origin,axis){
  const radial=[0,1,2].filter(k=>k!==axis);let radius=0,inner=Infinity,lo=Infinity,hi=-Infinity;
  for(const p of points){const r=Math.hypot(...radial.map(k=>p[k]-origin[k]));radius=Math.max(radius,r);inner=Math.min(inner,r);
   lo=Math.min(lo,p[axis]-origin[axis]);hi=Math.max(hi,p[axis]-origin[axis]);}
  return {radius,inner,lo,hi};
 }
 function capture(){
  statics=[];stage.root.traverse(n=>{
   if(!n.isMesh||nodes.has(n)||n.userData.ignoreRay||n.userData.opticalGuide)return;
   const p=vertices(n),index=n.geometry.index,triangles=[],count=index?index.count:p.length;
   for(let i=0;i<count;i+=3)triangles.push([0,1,2].map(j=>p[index?index.getX(i+j):i+j]));
   statics.push({object:n,id:n.name||`mesh-${n.id}`,box:bounds(p),triangles,
    closed:['BoxGeometry','CylinderGeometry','ExtrudeGeometry'].includes(n.geometry.type)});
  });
 }
 function inside(mesh,p){
  if(!mesh.closed||p.some((v,k)=>v<=mesh.box.min[k]||v>=mesh.box.max[k]))return false;
  const sub=(a,b)=>a.map((v,k)=>v-b[k]),dot=(a,b)=>a.reduce((sum,v,k)=>sum+v*b[k],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const d=[1,.37139,.52973],hits=[];
  for(const [a,b,c] of mesh.triangles){
   const e1=sub(b,a),e2=sub(c,a),h=cross(d,e2),det=dot(e1,h);if(Math.abs(det)<1e-12)continue;
   const s=sub(p,a),u=dot(s,h)/det;if(u<0||u>1)continue;
   const q=cross(s,e1),v=dot(d,q)/det;if(v<0||u+v>1)continue;
   const t=dot(e2,q)/det;if(t>1e-8)hits.push(t);
  }
  hits.sort((a,b)=>a-b);return hits.filter((v,i)=>i===0||v-hits[i-1]>1e-7).length%2===1;
 }
 function record(recapture=false){
  stage.root.updateWorldMatrix(true,true);if(recapture||!statics.length)capture();records++;
  const sweeps=[];
  for(const s of specs){
   const o=moving[s.id],stroke=s.id==='power'?(state.power ? .7 : 0):s.id==='reverse'?(state.polarity<0 ? .7 : 0):0;
   const origin=[...s.origin];origin[s.axis]-=stroke;
   const actual=profile(vertices(o),origin,s.axis);
   for(const k of ['radius','lo','hi'])meshError=Math.max(meshError,Math.abs(actual[k]-s[k]));
   const angle=knobIds.includes(s.id)?Math.PI/2-2*Math.PI*state.winding[s.id]:s.id==='rotor'?state.analyzerDeg*Math.PI/180:0;
   const q=new THREE.Quaternion().setFromAxisAngle(axes[s.axis],angle);
   poseError=Math.max(poseError,vector.set(...origin).distanceTo(o.position),2*Math.acos(Math.min(1,Math.abs(q.dot(o.quaternion))))*s.radius);
   sweeps.push({...s,radius:actual.radius,lo:actual.lo,hi:actual.hi});
   const command=properties[s.id]?state[properties[s.id]]:stroke;
   seen[s.id].min=Math.min(seen[s.id].min,command);seen[s.id].max=Math.max(seen[s.id].max,command);
  }
  for(const c of checks){
   const points=vertices(c.object);
   if(c.box){const b=bounds(points);for(let k=0;k<3;k++)meshError=Math.max(meshError,
    Math.abs(b.min[k]-c.box.center[k]+c.box.size[k]/2),Math.abs(b.max[k]-c.box.center[k]-c.box.size[k]/2));}
   else{const p=profile(points,c.origin,c.axis);for(const k of ['radius','inner','lo','hi'])
    if(c[k]!==undefined)meshError=Math.max(meshError,Math.abs(p[k]-c[k]));}
  }
  function submit(value,pair){if(value>maxSigned){maxSigned=value;worst=pair;}}
  for(let i=0;i<sweeps.length;i++){
   const s=sweeps[i],b=sweepBox(s);
   for(let j=0;j<i;j++)submit(signedSweeps(s,sweeps[j]),[s.id,sweeps[j].id]);
   for(const mesh of statics){
    if(mesh.object.userData.jointFor?.includes(s.id))continue;
    const broad=signedBoxOverlap(b,mesh.box);if(broad<0){submit(broad,[s.id,mesh.id]);continue;}
    let overlap=-Infinity;
    for(const t of mesh.triangles){overlap=Math.max(overlap,signedTriangleSweep(s,t));triangleTests++;}
    const center=[...s.origin];center[s.axis]+=(s.lo+s.hi+s.offset[0]+s.offset[1])/2;
    if(inside(mesh,center))overlap=Math.max(overlap,Math.min(s.radius,(b.max[s.axis]-b.min[s.axis])/2));
    submit(overlap,[s.id,mesh.id]);
   }
  }
 }
 function report(){
  const magnitude=Math.max(0,maxSigned);
  return structuredClone({report:'physicsReport()',units:'mm',max_signed_overlap_mm:maxSigned,
   maximum_signed_overlap_magnitude_mm:magnitude,max_recorded_penetration:magnitude,
   mesh_geometry_error_mm:meshError,mesh_pose_error_mm:poseError,release_gate_mm:M.releaseMM,
   release_ok:magnitude<M.releaseMM&&meshError<M.releaseMM&&poseError<M.releaseMM,worst_pair:worst,
   mesh_checks:checks.length+specs.length,stationary_meshes:statics.length,
   intentional_joint_pairs:statics.flatMap(s=>(s.object.userData.jointFor??[]).map(id=>[id,s.id])),
   trajectory:specs.map(s=>({id:s.id,command:s.command,unit:s.unit,revolutions:s.revolutions,observed:seen[s.id]})),
   scope:'Continuous rotary/linear swept envelopes versus real transformed triangles and closed-solid containment; only optical guide rays, decals and named coaxial shaft joints are exempt.'});
 }
 return {record,report,work:()=>({records,triangle_tests:triangleTests})};
}
