import {THREE} from '../shared/stage.js';
import {T,cellToWorld} from './transit-geometry.js';
import {signedBoxOverlap} from './geometry.js';
const limits=p=>({min:[0,1,2].map(i=>Math.min(...p.map(v=>v.getComponent(i)))),max:[0,1,2].map(i=>Math.max(...p.map(v=>v.getComponent(i))))});
function vertices(o,inverse=null){
 const out=[];o.traverse(m=>{if(!m.isMesh)return;const a=m.geometry.attributes.position;if(!a)return;
  for(let i=0;i<a.count;i++){const p=new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(m.matrixWorld);if(inverse)p.applyMatrix4(inverse);out.push(p);}
 });return out;
}
function boreMeasure(o,inverse=null,axis=2){
 const p=vertices(o,inverse),center=o.getWorldPosition(new THREE.Vector3());if(inverse)center.applyMatrix4(inverse);
 const dims=[0,1,2].filter(i=>i!==axis),r=p.map(v=>Math.hypot(...dims.map(i=>v.getComponent(i)-center.getComponent(i))));
 const inner=Math.min(...r),outer=Math.max(...r),ix=o.geometry.index,at=i=>ix?ix.getX(i):i,count=ix?ix.count:p.length;
 let bore=inner;
 for(let i=0;i<count;i+=3)for(const [j,k] of [[i,i+1],[i+1,i+2],[i+2,i]]){
  const ia=at(j),ib=at(k);if(r[ia]>inner+1e-4||r[ib]>inner+1e-4)continue;
  const x=p[ia].getComponent(dims[0])-center.getComponent(dims[0]),y=p[ia].getComponent(dims[1])-center.getComponent(dims[1]);
  const dx=p[ib].getComponent(dims[0])-p[ia].getComponent(dims[0]),dy=p[ib].getComponent(dims[1])-p[ia].getComponent(dims[1]);
  const den=dx*dx+dy*dy,t=den?Math.max(0,Math.min(1,-(x*dx+y*dy)/den)):0;
  bore=Math.min(bore,Math.hypot(x+t*dx,y+t*dy));
 }
 return {...limits(p),center:center.toArray(),inner,outer,bore,vertices:p.length};
}
const stamp=o=>o.geometry.uuid+':'+o.geometry.attributes.position.version+':'+(o.geometry.index?.version??0)+':'+o.matrixWorld.elements.join(',');
function splitBezier(p,t){
 const mix=(a,b)=>a.map((v,i)=>v+(b[i]-v)*t),a=mix(p[0],p[1]),b=mix(p[1],p[2]),c=mix(p[2],p[3]),d=mix(a,b),e=mix(b,c),f=mix(d,e);
 return [[p[0],a,d,f],[f,e,c,p[3]]];
}
// Exact convex-hull bound on every point of a Bezier subarc. All four
// controls depend linearly on carriage x, so its full travel is also bounded.
export function flexSweeps(pointsAt,segments=40,radius=1.15){
 return Array.from({length:segments},(_,i)=>{
  const p=[];for(const x of [T.beam.min,T.beam.max]){
   const left=splitBezier(pointsAt(x),(i+1)/segments)[0],arc=splitBezier(left,i/(i+1))[1];p.push(...arc);
  }
  return {min:[0,1,2].map(k=>Math.min(...p.map(a=>a[k]))-radius),max:[0,1,2].map(k=>Math.max(...p.map(a=>a[k]))+radius)};
 });
}
export function transitMechanics(stage,state,parts,read){
 const {root}=stage,{knobs,buttons,mounts,bed,carriage,rods,stops,bearings,visual,flex,service,flexPoints}=parts;
 const controls={...knobs,...buttons},moving=new Set();
 [...Object.values(controls),carriage].forEach(o=>o.traverse(m=>{if(m.isMesh)moving.add(m);}));
 const fixed=[];root.traverse(o=>{if(o.isMesh&&!moving.has(o)&&!visual.includes(o)&&o!==flex&&o.geometry.type!=='PlaneGeometry')fixed.push(o);});
 const fixedCache=new WeakMap(),ringCache=new WeakMap();let history=0;
 const ring=(o,inv=null,axis=2)=>{
  const key=stamp(o)+(inv?inv.elements.join(','):'')+axis,old=ringCache.get(o);if(old?.key===key)return old.value;
  const value=boreMeasure(o,inv,axis);ringCache.set(o,{key,value});return value;
 };
 const worldBounds=row=>{
  const p=[];for(const x of [row.min[0],row.max[0]])for(const y of [row.min[1],row.max[1]])for(const z of [row.min[2],row.max[2]])p.push(new THREE.Vector3(...cellToWorld([x,y,z])));
  return limits(p);
 };
 const flexRows=flexSweeps(flexPoints);
 return function physicsReport(){
  root.updateWorldMatrix(true,true);const inverse=bed.matrixWorld.clone().invert();
  let meshError=0,checked=0,pairs=0,maxSigned=-Infinity,worstPair=null;
  const error=(a,b)=>a.forEach((v,i)=>{meshError=Math.max(meshError,Math.abs(v-b[i]));});
  const record=(v,a,b,method)=>{pairs++;if(v>maxSigned){maxSigned=v;worstPair={moving:a,fixed:b,signedOverlapMm:v,method};}};
  const staticRows=fixed.map(o=>{
   const key=stamp(o)+inverse.elements.join(','),old=fixedCache.get(o);let data=old?.key===key?old.value:null;
   if(!data){const p=vertices(o);data={world:limits(p),local:limits(p.map(v=>v.clone().applyMatrix4(inverse))),count:p.length};fixedCache.set(o,{key,value:data});}
   checked+=data.count;return {object:o,...data};
  });
  const rows=[],seats={},gaps={};
  for(const [id,o] of Object.entries(controls)){
   const rotary=!!knobs[id],s=rotary?T.knob:T.button,pos=T.controls[id],p=vertices(o),center=o.getWorldPosition(new THREE.Vector3());checked+=p.length;
   const recover=rotary?0:state.buttonTravel[id],radius=Math.max(...p.map(v=>Math.hypot(v.x-center.x,v.y-center.y)));
   const low=Math.min(...p.map(v=>v.z))+recover-(rotary?0:s.travelMm),high=Math.max(...p.map(v=>v.z))+recover;
   const expected=rotary?Math.hypot(s.radius+s.ridgeHalfRadial,s.ridgeHalfTangential):s.radius;
   const row={id,radius,center:[center.x,center.y,center.z+recover],min:[center.x-radius,center.y-radius,low],max:[center.x+radius,center.y+radius,high],
    travel:rotary?{turns:[0,(T[id].max-T[id].min)/T[id].pitch]}:{downMm:[0,s.travelMm]}};
   error(row.min,[pos[0]-expected,pos[1]-expected,pos[2]-s.height/2-(rotary?0:s.travelMm)]);
   error(row.max,[pos[0]+expected,pos[1]+expected,pos[2]+(rotary?s.topZ:s.height/2)]);
   if(rotary){const q=o.userData.baseQuaternion.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,0,1),-2*Math.PI*state.winding[id]));
    const dot=Math.min(1,Math.abs(q.dot(o.quaternion)));meshError=Math.max(meshError,2*expected*Math.sqrt(Math.max(0,1-dot*dot)));}
   const seat=ring(mounts[id]);seats[id]=seat;checked+=seat.vertices;
   error(seat.center,[pos[0],pos[1],pos[2]+s.mount.z]);error([seat.inner,seat.outer,seat.max[2]-seat.min[2]],[s.mount.inner,s.mount.outer,s.mount.height]);
   if(rotary)gaps[id]=low-seat.max[2];rows.push(row);
  }
  for(const a of rows)for(const b of staticRows){
   if(b.object===mounts[a.id]){
    const s=seats[a.id],off=Math.hypot(a.center[0]-s.center[0],a.center[1]-s.center[1]);
    record(Math.min(off+a.radius-s.bore,s.outer+a.radius-off,a.max[2]-s.min[2],s.max[2]-a.min[2]),a.id,b.object.name,'polygon bore / full button stroke');
   }else record(signedBoxOverlap(a,b.world),a.id,b.object.name||b.object.geometry.type,'full control envelope / mesh AABB');
  }
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++)record(signedBoxOverlap(rows[i],rows[j]),rows[i].id,rows[j].id,'independent control sweeps');
  error(bed.position.toArray(),T.cell.origin);error([bed.rotation.x*60,bed.rotation.y*60,bed.rotation.z*60],[0,0,T.cell.yawRad*60]);
  error(carriage.position.toArray(),[state.beamMm,0,0]);error(carriage.rotation.toArray().slice(0,3).map(x=>x*250),[0,0,0]);
  meshError=Math.max(meshError,Math.max(0,T.beam.min-state.beamMm,state.beamMm-T.beam.max));
  const gantry=[];
  carriage.traverse(o=>{if(!o.isMesh||o.geometry.type==='PlaneGeometry')return;
   const p=vertices(o,inverse);checked+=p.length;const b=limits(p);
   b.min[0]+=T.beam.min-state.beamMm;b.max[0]+=T.beam.max-state.beamMm;
   gantry.push({id:o.name||'gantry #'+o.id,object:o,...b});
  });
  const boreRows=bearings.map((o,j)=>{
   const s=ring(o,inverse,0);checked+=s.vertices;
   error(s.center,[state.beamMm,T.guide.ys[j],T.guide.z]);
   error([s.inner,s.outer,s.max[0]-s.min[0]],[T.guide.bore,T.guide.bearingRadius,T.guide.bearingLength]);return s;
  });
  const rodRows=rods.map((o,j)=>{
   const p=vertices(o,inverse),b=limits(p),r=Math.max(...p.map(v=>Math.hypot(v.y-T.guide.ys[j],v.z-T.guide.z)));checked+=p.length;
   error(b.min,[T.guide.centerX-50,T.guide.ys[j]-6,T.guide.z-6]);error(b.max,[T.guide.centerX+50,T.guide.ys[j]+6,T.guide.z+6]);return {r,...b};
  });
  for(const [i,o] of stops.entries()){
   const j=Math.floor(i/2),sign=i%2===0?-1:1,s=ring(o,inverse,0),g=T.guide;
   const x=(sign<0?T.beam.min:T.beam.max)+sign*(g.bearingLength/2+g.stopGapMm+g.stopLength/2);
   error(s.center,[x,g.ys[j],g.z]);error([s.inner,s.outer,s.max[0]-s.min[0]],[6.25,12,g.stopLength]);
  }
  for(const a of gantry)for(const b of staticRows){
   const j=bearings.indexOf(a.object),k=rods.indexOf(b.object);
   if(j>=0&&j===k){const s=boreRows[j],r=rodRows[j],off=Math.hypot(s.center[1]-T.guide.ys[j],s.center[2]-T.guide.z);
    record(Math.min(r.r+off-s.bore,a.max[0]-r.min[0],r.max[0]-a.min[0]),a.id,b.object.name,'actual linear-bearing bore / full slide');
   }else record(signedBoxOverlap(a,b.local),a.id,b.object.name||b.object.geometry.type,'exact translation sweep / oriented static mesh bounds');
  }
  for(const a of gantry)for(const b of rows)record(signedBoxOverlap(worldBounds(a),b),a.id,b.id,'independent carriage / control sweeps');
  // Flexible coax: continuous Bezier hulls, not a few safe sampled poses.
  // Only its two electrical terminations are intentional contact joints.
  error(flex.position.toArray(),[0,0,0]);error(flex.scale.toArray(),[1,1,1]);
  const curve=new THREE.CubicBezierCurve3(...flexPoints(state.beamMm).map(p=>new THREE.Vector3(...p)));
  const expectedFlex=new THREE.TubeGeometry(curve,40,1.15,8,false),actual=flex.geometry.attributes.position;
  if(actual.count!==expectedFlex.attributes.position.count)meshError=Infinity;
  else for(let i=0;i<actual.count;i++)error([actual.getX(i),actual.getY(i),actual.getZ(i)],[expectedFlex.attributes.position.getX(i),expectedFlex.attributes.position.getY(i),expectedFlex.attributes.position.getZ(i)]);
  checked+=actual.count;expectedFlex.dispose();
  for(const a of flexRows){
   for(const b of staticRows){let joint=false;for(let p=b.object;p;p=p.parent)joint ||= !!p.userData.flexJoint;
    if(!joint)record(signedBoxOverlap(a,b.world),'pd.flex-coax',b.object.name||b.object.geometry.type,'continuous Bezier hull + tube radius');}
   for(const b of gantry)if(b.object!==service)record(signedBoxOverlap(a,worldBounds(b)),'pd.flex-coax',b.id,'coax / rigid carriage sweep');
   for(const b of rows)record(signedBoxOverlap(a,b),'pd.flex-coax',b.id,'coax / control sweep');
  }
  for(const [name,body] of [['source',T.source],['controller',T.controller],['receiver',T.receiver]]){
   const b=staticRows.find(r=>r.object.name===name+'.face').world,p=body.center,s=body.size,z=p[2]+s[2]/2+.2;
   error(b.min,[p[0]-(s[0]-5)/2,p[1]-(s[1]-5)/2,z-.6]);error(b.max,[p[0]+(s[0]-5)/2,p[1]+(s[1]-5)/2,z+.6]);
  }
  for(const [name,size] of [['crystal.active-volume',[50,12,14]],['beam.fixed-mm-scale',T.ruler.size],['index.knife-edge',[.25,14,1]]]){
   const o=root.getObjectByName(name);o.geometry.computeBoundingBox();error(o.geometry.boundingBox.getSize(new THREE.Vector3()).multiply(o.scale).toArray(),size);
  }
  const d=read(),powerResidual=Math.abs(d.scene.orders.reduce((s,o)=>s+o.powerMw,0)-(d.laser?1:0));
  const magnitude=Math.max(0,maxSigned);history=Math.max(history,magnitude);
  const all=b=>[0,1,2].map(i=>(b==='min'?Math.min:Math.max)(...gantry.map(g=>g[b][i])));
  return {units:'mm',releaseGateMm:T.mechanicalGateMm,maximumSignedOverlapMm:maxSigned,maximumOverlapMagnitudeMm:magnitude,
   max_recorded_penetration:history,meshEnvelopeMaxErrorMm:meshError,checkedMeshVertices:checked,checkedPairs:pairs,worstPair,
   passed:history<T.mechanicalGateMm&&meshError<T.mechanicalGateMm&&powerResidual<1e-10,
   dialMountClearanceMm:gaps,opticalPowerResidualMw:powerResidual,physicalTimeS:state.t,
   beamActualMm:state.beamMm,beamCommandMm:state.beamSetMm,
   trajectories:[...rows.map(r=>({id:r.id,travel:r.travel,sweptMinMm:r.min,sweptMaxMm:r.max})),
    {id:'beam.gantry',frame:'cell',travel:{xMm:[T.beam.min,T.beam.max]},sweptMinMm:all('min'),sweptMaxMm:all('max')},
    {id:'pd.flex-coax',travel:{xMm:[T.beam.min,T.beam.max]},method:'continuous Bezier subarc hulls + 1.15 mm tube radius'}],
   scope:'All rigid control and carriage sweeps, actual annular bores, 10 µm hard-stop backoff, and deforming coax hulls. Fixed structures and rigid assembly joints are intentional; only the two coax terminations, zero-thickness printing, optical rays and acoustic-envelope illustration are excluded from contact pairs. Other mesh bounds are conservative. No time scaling of stage or pulse motion.'};
 };
}
