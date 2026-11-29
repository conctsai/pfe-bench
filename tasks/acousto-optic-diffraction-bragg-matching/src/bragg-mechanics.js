import {THREE} from '../shared/stage.js';
import {B,radians} from './bragg-geometry.js';
import {signedBoxOverlap} from './geometry.js';

const bounds=o=>{const b=new THREE.Box3().setFromObject(o);return {min:b.min.toArray(),max:b.max.toArray()};};
function cloud(object,inverse=null){
 const points=[];object.traverse(o=>{if(!o.isMesh)return;const a=o.geometry.attributes.position;
  for(let i=0;i<a.count;i++){const p=new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);if(inverse)p.applyMatrix4(inverse);points.push(p);}
 });return points;
}
function ringMeasure(o){
 const center=o.getWorldPosition(new THREE.Vector3()),p=cloud(o),r=p.map(v=>Math.hypot(v.x-center.x,v.y-center.y));
 const inner=Math.min(...r),outer=Math.max(...r);let bore=inner;
 const ix=o.geometry.index,at=i=>ix?ix.getX(i):i,count=ix?ix.count:p.length;
 for(let i=0;i<count;i+=3)for(const [a,b] of [[i,i+1],[i+1,i+2],[i+2,i]]){
  const ia=at(a),ib=at(b);if(r[ia]>inner+1e-4||r[ib]>inner+1e-4)continue;
  const x=p[ia].x-center.x,y=p[ia].y-center.y,dx=p[ib].x-p[ia].x,dy=p[ib].y-p[ia].y;
  const d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,-(x*dx+y*dy)/d)):0;
  bore=Math.min(bore,Math.hypot(x+t*dx,y+t*dy));
 }
 return {center:center.toArray(),inner,outer,bore,...bounds(o),vertices:p.length};
}
// Exact support of every mesh vertex through a continuous yaw interval.
// Includes interior sine/cosine extrema, not just endpoint sampling.
export function sweptProjection(points,axis,lo,hi){
 let min=Infinity,max=-Infinity;
 for(const p of points){
  const A=axis[0]*p.x+axis[1]*p.y,C=-axis[0]*p.y+axis[1]*p.x,z=(axis[2]??0)*p.z;
  const angles=[lo,hi],ext=Math.atan2(C,A);
  for(let k=-2;k<=2;k++){const a=ext+k*Math.PI;if(a>lo&&a<hi)angles.push(a);}
  for(const a of angles){const v=A*Math.cos(a)+C*Math.sin(a)+z;min=Math.min(min,v);max=Math.max(max,v);}
 }
 return [min,max];
}

export function braggMechanics(stage,state,{knobs,buttons,mounts,rotor,crystalMount,bearing,stops,beams},read){
 const {root}=stage,parts={...knobs,...buttons},moving=new Set();
 [...Object.values(parts),rotor].forEach(o=>o.traverse(m=>{if(m.isMesh)moving.add(m);}));
 const fixed=[];root.traverse(o=>{if(o.isMesh&&!moving.has(o)&&!beams.includes(o)&&o.geometry.type!=='PlaneGeometry')fixed.push(o);});
 // Fixed annular meshes do not move during normal operation. Cache the
 // measured bore facets, not a clearance verdict: any rendered geometry or
 // world-transform change invalidates the measurement, including defect tests.
 const ringCache=new WeakMap();
 function measuredRing(o){
  const stamp=o.geometry.uuid+':'+o.geometry.attributes.position.version+':'+(o.geometry.index?.version??0)+':'+o.matrixWorld.elements.join(',');
  const cached=ringCache.get(o);if(cached?.stamp===stamp)return cached.value;
  const value=ringMeasure(o);ringCache.set(o,{stamp,value});return value;
 }
 let history=0;
 return function physicsReport(){
  root.updateWorldMatrix(true,true);
  let meshError=0,vertices=0,maxSigned=-Infinity,worstPair=null,pairs=0;
  const error=(a,b)=>{for(let i=0;i<a.length;i++)meshError=Math.max(meshError,Math.abs(a[i]-b[i]));};
  function record(v,a,b,method){pairs++;if(v>maxSigned){maxSigned=v;worstPair={moving:a,fixed:b,method,signedOverlapMm:v};}}
  const rows=[],seats={},gaps={};
  for(const [id,o] of Object.entries(parts)){
   const rotary=!!knobs[id],spec=rotary?B.knob:B.button,center=o.getWorldPosition(new THREE.Vector3()),p=cloud(o);
   vertices+=p.length;const recovery=rotary?0:state.buttonTravel[id],radius=Math.max(...p.map(v=>Math.hypot(v.x-center.x,v.y-center.y)));
   const low=Math.min(...p.map(v=>v.z))+recovery-(rotary?0:spec.travelMm),high=Math.max(...p.map(v=>v.z))+recovery;
   const pos=B.controls[id],expectedRadius=rotary?Math.hypot(spec.radius+spec.ridgeHalfRadial,spec.ridgeHalfTangential):spec.radius;
   const row={id,center:[center.x,center.y,center.z+recovery],radius,
    min:[center.x-radius,center.y-radius,low],max:[center.x+radius,center.y+radius,high],
    travel:rotary?{turns:[0,(B[id].max-B[id].min)/B[id].pitch]}:{downMm:[0,spec.travelMm]}};
   error(row.min,[pos[0]-expectedRadius,pos[1]-expectedRadius,pos[2]-spec.height/2-(rotary?0:spec.travelMm)]);
   error(row.max,[pos[0]+expectedRadius,pos[1]+expectedRadius,pos[2]+(rotary?spec.topZ:spec.height/2)]);
   if(rotary){
    const q=o.userData.baseQuaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-2*Math.PI*state.winding[id]));
    const dot=Math.min(1,Math.abs(q.dot(o.quaternion)));meshError=Math.max(meshError,2*expectedRadius*Math.sqrt(Math.max(0,1-dot*dot)));
   }
   const seat=measuredRing(mounts[id]);seats[id]=seat;vertices+=seat.vertices;
   error(seat.center,[pos[0],pos[1],pos[2]+spec.mount.z]);
   error([seat.inner,seat.outer,seat.max[2]-seat.min[2]],[spec.mount.inner,spec.mount.outer,spec.mount.height]);
   if(rotary)gaps[id]=low-seat.max[2];rows.push(row);
  }
  const stator=measuredRing(bearing);vertices+=stator.vertices;
  error(stator.center,[B.pivot[0],B.pivot[1],B.bearing.z]);
  error([stator.inner,stator.outer,stator.max[2]-stator.min[2]],[B.bearing.inner,B.bearing.outer,B.bearing.height]);
  for(const [i,stop] of stops.entries()){
   const sign=i===0?-1:1,a=radians(sign*B.angle.max),x=B.stop.radius;
   const y=sign*(B.stop.lugSize[1]/2+B.stop.size[1]/2+B.stop.gapMm);
   error(stop.position.toArray(),[B.pivot[0]+x*Math.cos(a)-y*Math.sin(a),B.pivot[1]+x*Math.sin(a)+y*Math.cos(a),54]);
   error([stop.rotation.x,stop.rotation.y,stop.rotation.z].map(v=>v*74),[0,0,a*74]);
   stop.geometry.computeBoundingBox();error(stop.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(stop.scale).toArray(),B.stop.size);
  }
  for(const [name,body] of [['source',B.source],['controller',B.controller],['receiver',B.receiver]]){
   const b=bounds(fixed.find(o=>o.name===name+'.face')),p=body.center,s=body.size,top=p[2]+s[2]/2+.2;
   error(b.min,[p[0]-(s[0]-5)/2,p[1]-(s[1]-5)/2,top-.6]);error(b.max,[p[0]+(s[0]-5)/2,p[1]+(s[1]-5)/2,top+.6]);
  }
  error(rotor.position.toArray(),B.pivot);
  error([rotor.rotation.x,rotor.rotation.y,rotor.rotation.z].map(x=>x*B.rotor.radius),[0,0,radians(state.angleDeg)*B.rotor.radius]);
  meshError=Math.max(meshError,Math.max(0,B.angle.min-state.angleDeg,state.angleDeg-B.angle.max)*Math.PI/180*74);
  if(read)error([crystalMount.rotation.z*40],[radians(read().scene.crystalYawDeg-state.angleDeg)*40]);
  const inv=new THREE.Matrix4().copy(rotor.matrixWorld).invert(),lo=radians(B.angle.min),hi=radians(B.angle.max);
  const axes=[[1,0,0],[0,1,0],[0,0,1],...stops.flatMap(o=>{const a=o.rotation.z;return [[Math.cos(a),Math.sin(a),0],[-Math.sin(a),Math.cos(a),0]];})];
  const rotorRows=[];
  rotor.traverse(o=>{if(!o.isMesh||o.geometry.type==='PlaneGeometry')return;
   const p=cloud(o,inv);vertices+=p.length;
   const projections=axes.map(axis=>{const v=sweptProjection(p,axis,lo,hi),origin=axis[0]*B.pivot[0]+axis[1]*B.pivot[1];return v.map(x=>x+origin);});
   const row={id:o.name||'rotor part #'+o.id,object:o,projections,
    min:projections.slice(0,3).map(v=>v[0]),max:projections.slice(0,3).map(v=>v[1]),radius:Math.max(...p.map(v=>Math.hypot(v.x,v.y)))};
   rotorRows.push(row);
   if(['stage.shaft','stage.platter','crystal.active-slab'].includes(o.name)){
    o.geometry.computeBoundingBox();const bb=o.geometry.boundingBox,size=bb.getSize(new THREE.Vector3()).multiply(o.scale).toArray();
    const expected=o.name==='stage.shaft'?[34,34,25]:o.name==='stage.platter'?[124,124,8]:[26,B.interactionMm,24];error(size,expected);
   }
  });
  const staticRows=fixed.map(o=>({object:o,...bounds(o)}));
  for(const a of rows)for(const b of staticRows){
   if(b.object===mounts[a.id]){
    const s=seats[a.id],off=Math.hypot(a.center[0]-s.center[0],a.center[1]-s.center[1]);
    record(Math.min(off+a.radius-s.bore,s.outer+a.radius-off,a.max[2]-s.min[2],s.max[2]-a.min[2]),a.id,b.object.name,'actual polygon bore / full stroke');
   }else record(signedBoxOverlap(a,b),a.id,b.object.name||b.object.geometry.type,'full rotary/button envelope vs mesh AABB');
  }
  for(const a of rotorRows)for(const b of staticRows){
   let overlap,method='exact angular support / static mesh AABB';
   if(b.object===bearing){
    const off=Math.hypot(stator.center[0]-B.pivot[0],stator.center[1]-B.pivot[1]);
    overlap=Math.min(a.radius+off-stator.bore,a.max[2]-stator.min[2],stator.max[2]-a.min[2]);method='swept vertex radius / actual bearing bore';
   }else if(stops.includes(b.object)){
    const p=cloud(b.object);overlap=Infinity;
    for(let k=0;k<axes.length;k++){
     const v=p.map(q=>axes[k][0]*q.x+axes[k][1]*q.y+axes[k][2]*q.z),min=Math.min(...v),max=Math.max(...v);
     overlap=Math.min(overlap,a.projections[k][1]-min,max-a.projections[k][0]);
    }
    method='continuous angular support on stop face separating axes';
   }else overlap=signedBoxOverlap(a,b);
   record(overlap,a.id,b.object.name||b.object.geometry.type,method);
  }
  for(let i=0;i<rows.length;i++){
   for(let j=i+1;j<rows.length;j++)record(signedBoxOverlap(rows[i],rows[j]),rows[i].id,rows[j].id,'independent control sweeps');
   for(const a of rotorRows)record(signedBoxOverlap(rows[i],a),rows[i].id,a.id,'independent control / stage sweeps');
  }
  const magnitude=Math.max(0,maxSigned);history=Math.max(history,magnitude);
  const min=[0,1,2].map(i=>Math.min(...rotorRows.map(r=>r.min[i]))),max=[0,1,2].map(i=>Math.max(...rotorRows.map(r=>r.max[i])));
  const optical=read?.(),powerResidual=optical?Math.abs(optical.scene.orders.reduce((s,o)=>s+o.powerMw,0)-(optical.laser?B.optical.inputMw:0)):0;
  return {units:'mm',maximumSignedOverlapMm:maxSigned,maximumOverlapMagnitudeMm:magnitude,
   max_recorded_penetration:history,meshEnvelopeMaxErrorMm:meshError,checkedMeshVertices:vertices,checkedPairs:pairs,
   releaseGateMm:B.mechanicalGateMm,passed:history<B.mechanicalGateMm&&meshError<B.mechanicalGateMm&&powerResidual<1e-10,
   worstPair,dialMountClearanceMm:gaps,opticalPowerResidualMw:powerResidual,
   physicalTimeS:state.t,stageActualDeg:state.angleDeg,stageCommandDeg:state.angleSetDeg,
   trajectories:[...rows.map(r=>({id:r.id,travel:r.travel,sweptMinMm:r.min,sweptMaxMm:r.max})),
    {id:'goniometer.rotor',travel:{yawDeg:[B.angle.min,B.angle.max]},sweptMinMm:min,sweptMaxMm:max}],
   scope:'Full controller revolutions and button strokes; continuous vertex extrema over the native ±0.9° rotor travel. Actual annular bore facets and oriented hard-stop faces, with 6 μm end-stop backoff. All independent moving/static and moving/moving pairs checked. Rigid assembly joints, printed zero-thickness planes and light rays are excluded. Other static AABBs are conservative, not a triangle-contact solver.'};
 };
}
