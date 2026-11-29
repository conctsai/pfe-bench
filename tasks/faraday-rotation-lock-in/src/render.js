import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {observeMechanicalPose} from './world.js';
import {G,layoutFor,coilFor,clearances,MECHANICS,mechanicalSweeps,sweepBox,signedBoxOverlap,signedTriangleSweep,signedSweeps} from './geometry.js';

const pose=(target,zoom,vertical=72,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export function readoutView(s){const L=layoutFor(s);return pose([(L.angleScreen[0]+L.powerScreen[0])/2,L.angleScreen[1]-39,L.faceZ+3],3.15);}
export function sourceView(s){const L=layoutFor(s);return pose([L.fieldScreen[0],L.fieldScreen[1]-47,L.faceZ+3],3.65);}
export function calibrationView(s){return pose(layoutFor(s).plate.center,4.8,77);}
export function specimenView(s){return pose(layoutFor(s).axis,3.45,27,-52);}
export function travelView(s){const L=layoutFor(s);return pose([s.variant==='module'?600:625,L.fieldScreen[1]-52,L.faceZ],s.variant==='module'?1.7:1.5,77);}
export function rotorView(s){const L=layoutFor(s);return pose([L.analyzerX,L.axis[1],L.axis[2]],5.8,26,-60);}

// Mechanical certification uses real transformed vertex/index buffers. The
// continuous sweep is an analytic envelope, not a few sampled knob poses.
function createMechanicalAudit(stage,state,moving,checks){
 const specs=mechanicalSweeps(state.variant),movingNodes=new Set();
 Object.values(moving).forEach(o=>o.traverse(n=>movingNodes.add(n)));
 const vector=new THREE.Vector3(),axisVectors=[new THREE.Vector3(1,0,0),new THREE.Vector3(0,1,0),new THREE.Vector3(0,0,1)];
 let statics=null,maxSigned=-Infinity,maxMeshError=0,maxPoseError=0,witness=null,records=0,triangleTests=0;
 const seen=Object.fromEntries(specs.map(s=>[s.id,{min:Infinity,max:-Infinity}]));
 function vertices(object){
  const out=[];
  object.traverse(n=>{
   const a=n.geometry?.attributes?.position;if(!a)return;
   for(let i=0;i<a.count;i++)out.push(vector.fromBufferAttribute(a,i).applyMatrix4(n.matrixWorld).toArray());
  });return out;
 }
 function bounds(points){
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(const p of points)for(let k=0;k<3;k++){min[k]=Math.min(min[k],p[k]);max[k]=Math.max(max[k],p[k]);}
  return {min,max};
 }
 function profile(points,origin,axis){
  let radius=0,inner=Infinity,lo=Infinity,hi=-Infinity;
  const radial=[0,1,2].filter(k=>k!==axis);
  for(const p of points){
   const r=Math.hypot(...radial.map(k=>p[k]-origin[k]));radius=Math.max(radius,r);inner=Math.min(inner,r);
   lo=Math.min(lo,p[axis]-origin[axis]);hi=Math.max(hi,p[axis]-origin[axis]);
  }return {radius,inner,lo,hi};
 }
 function captureStatics(){
  statics=[];
  stage.root.traverse(n=>{
   if(!n.isMesh||movingNodes.has(n)||n.userData.ignoreRay||n.userData.opticalGuide)return;
   const a=n.geometry.attributes?.position;if(!a)return;
   const points=vertices(n),index=n.geometry.index,triangles=[];
   const count=index?index.count:points.length;
   for(let i=0;i<count;i+=3)triangles.push([0,1,2].map(j=>points[index?index.getX(i+j):i+j]));
   statics.push({id:n.name||`mesh-${n.id}`,object:n,box:bounds(points),triangles,
    closed:['BoxGeometry','CylinderGeometry','ExtrudeGeometry'].includes(n.geometry.type)});
  });
 }
 // Closed-solid containment supplements surface intersection, including a
 // moving part wholly buried in a housing. Joined shafts are pair-specific.
 function inside(mesh,p){
  if(!mesh.closed||p.some((x,k)=>x<=mesh.box.min[k]||x>=mesh.box.max[k]))return false;
  const d=[1,.37139,.52973],hits=[];
  const sub=(a,b)=>a.map((x,k)=>x-b[k]),dot=(a,b)=>a.reduce((v,x,k)=>v+x*b[k],0);
  const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  for(const [a,b,c] of mesh.triangles){
   const e1=sub(b,a),e2=sub(c,a),h=cross(d,e2),det=dot(e1,h);if(Math.abs(det)<1e-12)continue;
   const s=sub(p,a),u=dot(s,h)/det;if(u<0||u>1)continue;
   const q=cross(s,e1),v=dot(d,q)/det;if(v<0||u+v>1)continue;
   const t=dot(e2,q)/det;if(t>1e-8)hits.push(t);
  }
  hits.sort((a,b)=>a-b);return hits.filter((x,i)=>i===0||x-hits[i-1]>1e-7).length%2===1;
 }
 function record(force=false){
  stage.root.updateWorldMatrix(true,true);if(force||!statics)captureStatics();records++;
  const sweeps=[];
  for(const spec of specs){
   const object=moving[spec.id],origin=[...spec.origin];
   const stroke=spec.id==='power'?(state.power?MECHANICS.buttonTravel:0):spec.id==='reverse'?(state.polarity<0?MECHANICS.buttonTravel:0):0;
   origin[spec.axis]-=stroke;
   const actual=profile(vertices(object),origin,spec.axis);
   maxMeshError=Math.max(maxMeshError,Math.abs(actual.radius-spec.radius),Math.abs(actual.lo-spec.lo),Math.abs(actual.hi-spec.hi));
   const desired=spec.id==='current'?Math.PI/2-2*Math.PI*state.currentA/G.current.perTurn:
    spec.id==='analyzer'?Math.PI/2-2*Math.PI*state.analyzerDeg/G.analyzer.perTurn:
    spec.id==='rotor'?state.analyzerDeg*Math.PI/180:0;
   const q=new THREE.Quaternion().setFromAxisAngle(axisVectors[spec.axis],desired);
   const angle=2*Math.acos(Math.min(1,Math.abs(q.dot(object.quaternion))));
   maxPoseError=Math.max(maxPoseError,vector.set(...origin).distanceTo(object.position),angle*spec.radius);
   sweeps.push({...spec,radius:actual.radius,lo:actual.lo,hi:actual.hi});
   const command=spec.id==='current'?state.currentA:spec.id==='analyzer'||spec.id==='rotor'?state.analyzerDeg:stroke;
   seen[spec.id].min=Math.min(seen[spec.id].min,command);seen[spec.id].max=Math.max(seen[spec.id].max,command);
  }
  for(const c of checks){
   const points=vertices(c.object);
   if(c.box){
    const b=bounds(points);
    for(let k=0;k<3;k++)maxMeshError=Math.max(maxMeshError,
     Math.abs(b.min[k]-(c.box.center[k]-c.box.size[k]/2)),Math.abs(b.max[k]-(c.box.center[k]+c.box.size[k]/2)));
   }else{
    const p=profile(points,c.origin,c.axis);
    for(const key of ['radius','lo','hi','inner'])if(c[key]!==undefined)maxMeshError=Math.max(maxMeshError,Math.abs(p[key]-c[key]));
   }
  }
  function submit(value,pair){if(value>maxSigned){maxSigned=value;witness=pair;}}
  for(let i=0;i<sweeps.length;i++){
   const s=sweeps[i],b=sweepBox(s);
   for(let j=0;j<i;j++)submit(signedSweeps(s,sweeps[j]),[s.id,sweeps[j].id]);
   for(const mesh of statics){
    if(mesh.object.userData.jointFor?.includes(s.id))continue;
    const broad=signedBoxOverlap(b,mesh.box);
    if(broad<0){submit(broad,[s.id,mesh.id]);continue;}
    let overlap=-Infinity;
    for(const t of mesh.triangles){overlap=Math.max(overlap,signedTriangleSweep(s,t));triangleTests++;}
    const center=[...s.origin];center[s.axis]+=(s.lo+s.hi+s.offset[0]+s.offset[1])/2;
    if(inside(mesh,center))overlap=Math.max(overlap,Math.min(s.radius,(b.max[s.axis]-b.min[s.axis])/2));
    submit(overlap,[s.id,mesh.id]);
   }
  }
 }
 function physicsReport(){
  // Observation only: no mesh capture, pose acceptance, or work counter here.
  // Copy nested extrema so a saved snapshot cannot change on a later motion.
  const magnitude=Math.max(0,maxSigned);
  return structuredClone({
   report:'physicsReport()',units:'mm',max_signed_overlap_mm:maxSigned,
   maximum_signed_overlap_magnitude_mm:magnitude,max_recorded_penetration:magnitude,
   mesh_geometry_error_mm:maxMeshError,mesh_pose_error_mm:maxPoseError,
   release_gate_mm:MECHANICS.releaseMM,
   release_ok:magnitude<MECHANICS.releaseMM&&maxMeshError<MECHANICS.releaseMM&&maxPoseError<MECHANICS.releaseMM,
   worst_pair:witness,mesh_checks:checks.length+specs.length,stationary_meshes:statics.length,
   mesh_check_basis:'Radial/axial vertex extrema and box dimensions/poses versus geometry.js; penetration uses the actual tessellated facets, not ideal circular holes.',
   intentional_joint_pairs:statics.flatMap(s=>(s.object.userData.jointFor??[]).map(id=>[id,s.id])),
   trajectory:specs.map(s=>({id:s.id,command:s.command,unit:s.unit,revolutions:s.revolutions,observed:seen[s.id]})),
   scope:'Continuous closed-range rotary/linear swept envelopes against real transformed mesh triangles, with axial clipping and closed-solid containment. Includes both stops and all intermediate phases. Positive signed bounds mean overlap; magnitude=max(0,bound). Only optical guide rays/decals and explicitly joined shaft pairs are exempt.'
  });
 }
 return {record,physicsReport,workReport:()=>({records,triangle_tests:triangleTests})};
}

export function makeRenderer(canvas,state,renderSize,readDisplay){
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage),L=layoutFor(state),C=coilFor(state),compact=state.variant==='module';
 const navy=stage.mat('#174e65',.48,.36),teal=stage.mat('#146b70',.42,.35);
 const cream=stage.mat('#e6dfcd',.12,.6),copper=stage.mat('#af6738',.74,.29);
 const red=stage.mat('#b84036',.24,.38),green=stage.mat('#4c9062',.15,.4);
 const bodyMat=compact?teal:navy;
 const label=(text,size,pos,color='#213d48')=>h.print(root,text,size,pos,color);
 box(root,L.base.size,L.base.center,m.bench);
 for(const x of [L.base.center[0]-L.base.size[0]/2+18,L.base.center[0]+L.base.size[0]/2-18])
  box(root,[14,L.base.size[1]-12,18],[x,L.base.center[1],-5],m.black);
 function enclosure(spec,title){
  h.housing(root,spec.size,spec.center,bodyMat,9);
  const top=spec.center[2]+spec.size[2]/2;
  box(root,[spec.size[0]-6,spec.size[1]-6,2],[spec.center[0],spec.center[1],top+1],cream);
  label(title,[spec.size[0]-38,8],[spec.center[0],spec.center[1]+spec.size[1]/2-7,top+2.2]);
 }
 if(compact)enclosure(L.housing,'FR–532   •   MAGNETO-OPTIC MODULE');
 else{
  enclosure(L.sourceBox,'BIPOLAR SOLENOID DRIVER');
  enclosure(L.readerBox,'ROTARY ANALYZER  /  OPTICAL POWER');
 }
 box(root,L.rail.size,L.rail.center,m.black);
 if(!compact)for(const x of [270,940])box(root,[54,68,14],[x,135,7],m.black);
 for(const y of [-20,20])box(root,[L.rail.size[0]-12,5,3],[L.rail.center[0],L.rail.center[1]+y,L.rail.center[2]+L.rail.size[2]/2+1.5],m.metal);

 const screens=[];
 function screen(pos,w,ht,draw){
  box(root,[w+9,ht+9,5],[pos[0],pos[1],pos[2]-3],m.black);
  const tex=texture(1024,Math.round(1024*ht/w),()=>{});
  if(tex){const f=panel(root,[w,ht],pos,tex);f.castShadow=false;screens.push({tex,draw});}
 }
 function face(c,title){
  const w=c.canvas.width,ht=c.canvas.height;
  c.fillStyle='#102e2e';c.fillRect(0,0,w,ht);c.fillStyle='#b9efd0';
  c.textAlign='left';c.textBaseline='middle';c.font=`600 ${ht*.125}px sans-serif`;
  c.fillText(title,w*.04,ht*.13);return {w,ht};
 }
 const sign=(v,n)=>(v<0?'−':'+')+Math.abs(v).toFixed(n);
 screen(L.fieldScreen,236,84,(c,r)=>{
  const {w,ht}=face(c,'LONGITUDINAL MEAN FIELD');
  c.font=`${ht*.215}px monospace`;
  c.fillText('I',w*.04,ht*.38);c.textAlign='right';c.fillText(sign(r.currentA,3)+' A',w*.96,ht*.38);
  c.textAlign='left';c.fillText('B̄',w*.04,ht*.67);c.textAlign='right';c.fillText(sign(r.fieldMT,2)+' mT',w*.96,ht*.67);
  c.textAlign='left';c.font=`${ht*.102}px monospace`;
  c.fillText(`SET ${r.setA.toFixed(3)} A   ${r.power?'ON':'OFF'}   ${r.polarity>0?'+B':'−B'}`,w*.04,ht*.91);
 });
 screen(L.angleScreen,170,84,(c,r)=>{
  const {w,ht}=face(c,'ANALYZER  α');c.font=`600 ${ht*.39}px monospace`;
  c.textAlign='right';c.fillText(r.angleDeg.toFixed(2)+'°',w*.95,ht*.52,w*.91);
  c.textAlign='left';c.font=`${ht*.12}px sans-serif`;c.fillText('ENCODER   •   0.01°',w*.04,ht*.88);
 });
 screen(L.powerScreen,170,84,(c,r)=>{
  const {w,ht}=face(c,'PHOTOMETER');c.font=`600 ${ht*.37}px monospace`;
  c.textAlign='right';c.fillText(r.overload?'OL':r.powerUW.toFixed(3),w*.95,ht*.52,w*.91);
  c.textAlign='left';c.font=`${ht*.12}px sans-serif`;c.fillText('µW   •   RES 0.001 µW',w*.04,ht*.88);
 });
 const knobs={};
 for(const id of ['current','analyzer']){
  const p=L.controls[id];
  const dial=texture(512,512,c=>{
   c.clearRect(0,0,512,512);c.strokeStyle='#344b54';c.lineWidth=3;
   for(let i=0;i<50;i++){
    const a=i*Math.PI/25,inner=i%5?218:198;
    c.beginPath();c.moveTo(256+inner*Math.sin(a),256+inner*Math.cos(a));
    c.lineTo(256+242*Math.sin(a),256+242*Math.cos(a));c.stroke();
   }
  });
  const d=panel(root,[73,73],[p[0],p[1],L.faceZ+.25],dial);
  if(d){d.material.transparent=true;d.castShadow=false;d.userData.ignoreRay=true;}
  ring(root,18,27,2,[p[0],p[1],L.faceZ+4],m.metal,'z');
  cylinder(root,8,7,[p[0],p[1],L.faceZ+5],m.black);
  knobs[id]=h.dialKnob(root,p,G.knob.radius);stage.register(id,knobs[id],['turn']);
  label(id==='current'?'CURRENT':'ANALYZER',[83,8],[p[0]+72,p[1]-25,L.faceZ+.3]);
  label(id==='current'?'0.5 A / rev':'10° / rev',[88,8],[p[0]+72,p[1]-37,L.faceZ+.3]);
 }
 const caps={};
 for(const id of ['power','reverse']){
  const p=L.controls[id];
  cylinder(root,12,3,[p[0],p[1],L.faceZ+2.5],m.metal);
  cylinder(root,5,4,[p[0],p[1],L.faceZ+5],m.black);
  caps[id]=cylinder(root,9,5,p,id==='power'?green:red);stage.register(id,caps[id],['press']);
  label(id==='power'?'OUTPUT':'REVERSE',[49,8],[p[0],p[1]-22,L.faceZ+.3]);
 }
 const lamp=stage.mat('#3c5143',.1,.4);
 cylinder(root,3,2,[L.controls.power[0]+19,L.controls.power[1],L.faceZ+2],lamp);
 label('0 … 5 A  |  ±B → +X',[157,8],[L.fieldScreen[0]+33,L.fieldScreen[1]-53,L.faceZ+.3]);
 label('0 … 180°  |  +α about +X',[200,8],[L.angleScreen[0]+95,L.angleScreen[1]-54,L.faceZ+.3]);

 const r0=readDisplay();
 box(root,[L.plate.size[0]+3,L.plate.size[1]+3,1],[L.plate.center[0],L.plate.center[1],L.plate.center[2]-.6],m.metal);
 const plate=texture(1536,330,c=>{
  c.fillStyle='#eee6cd';c.fillRect(0,0,1536,330);c.fillStyle='#243c43';c.textAlign='center';c.textBaseline='middle';
  c.font='600 67px sans-serif';c.fillText(`GLASS  L = ${r0.lengthMM.toFixed(1)} mm   |   λ = 532 nm`,768,64);
  c.font='51px sans-serif';c.fillText(`a = ${C.length} mm   R_eff = ${C.radius} mm   N = ${C.turns}`,768,210);
 });
 const plaque=panel(root,L.plate.size,L.plate.center,plate);if(plaque)plaque.castShadow=false;
 box(root,[490,30,1.3],[600,-250,.8],bodyMat);
 label(`FR–532   /   FARADAY ROTATION   /   ${compact?'MODULE':'BENCH'}`,[460,10],[600,-245,1.6],'#eceddf');
 label('Magneto-optic rotation in glass',[333,8],[600,-256,1.6],'#eceddf');

 // Optical rail module: all elements share the same longitudinal axis.
 const [cx,cy,cz]=L.axis,railTop=L.rail.center[2]+L.rail.size[2]/2;
 function mount(x,r,title){
  box(root,[47,55,8],[x,cy,railTop+7],m.black);
  const bottom=railTop+11,top=cz-r;
  cylinder(root,7,top-bottom,[x,cy,(top+bottom)/2],m.steel);
  for(const dx of [-16,16])stage.bolt(root,[x+dx,cy-18,railTop+11.5],2.3);
  label(title,[43,8],[x,cy-24,railTop+11.7]);
 }
 mount(L.sourceX,22,'532 nm');mount(L.polarizerX,38,'P');
 mount(L.analyzerX,47,'A');mount(L.detectorX,24,'PD');
 for(const dx of [-C.length*.34,C.length*.34])mount(cx+dx,C.outerRadius,'');
 if(!compact)for(const dx of [-95,95])
  box(root,[14,62,3],[L.plate.center[0]+dx,83,L.plate.center[2]-2.1],m.metal);

 // Collimated green source and fixed input polarizer.
 cylinder(root,22,62,[L.sourceX,cy,cz],bodyMat,'x');
 ring(root,11,23,4,[L.sourceX-29,cy,cz],m.black);
 cylinder(root,11,21,[L.sourceX+41.5,cy,cz],m.black,'x');
 const lens=stage.mat('#33766e',.25,.18);lens.transparent=true;lens.opacity=.42;
 cylinder(root,9,2,[L.sourceX+53,cy,cz],lens,'x');
 box(root,[47,19,2],[L.sourceX,cy,cz+22],m.black);
 label('532 nm  •  CW',[43,8],[L.sourceX,cy,cz+23.1],'#dfeddf');
 ring(root,22,38,12,[L.polarizerX,cy,cz],m.black);
 ring(root,22,26,14,[L.polarizerX,cy,cz],m.metal);
 cylinder(root,21.8,1.4,[L.polarizerX,cy,cz],lens,'x');
 box(root,[.5,39,.65],[L.polarizerX-7.2,cy,cz],m.metal);

 // Ten radial winding layers; exterior helix represents the visible layer.
 // The effective radius on the plate is used in the field calibration.
 ring(root,G.boreRadius,C.radius-5,C.length+10,[cx,cy,cz],m.black);
 ring(root,C.radius-5,C.radius+4.2,C.length,[cx,cy,cz],copper);
 const turns=C.turns/10,helix=[];
 for(let i=0;i<=turns*16;i++){
  const f=i/(turns*16),a=2*Math.PI*turns*f;
  helix.push(new THREE.Vector3(cx-C.length/2+.5+f*(C.length-1),cy+(C.radius+4.5)*Math.cos(a),cz+(C.radius+4.5)*Math.sin(a)));
 }
 stage.mesh(root,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(helix),Math.ceil(turns*16),.46,6,false),copper);
 for(const sign of [-1,1]){
  ring(root,G.boreRadius,C.outerRadius,6,[cx+sign*(C.length/2+3),cy,cz],compact?teal:m.black);
  ring(root,G.boreRadius,G.boreRadius+3,7,[cx+sign*(C.length/2+4),cy,cz],m.metal);
 }
 const glass=stage.mat('#63a995',.05,.12);glass.transparent=true;glass.opacity=.55;glass.depthWrite=false;
 cylinder(root,G.glassRadius,C.sampleLength,[cx,cy,cz],glass,'x');
 for(const sign of [-1,1])ring(root,G.glassRadius+.2,9,3,[cx+sign*(C.sampleLength/2+2),cy,cz],m.metal);
 if(compact){
  for(const sign of [-1,1])box(root,[C.length+12,8,86],[cx,cy+sign*(C.outerRadius+6),cz],teal);
  box(root,[C.length+16,100,8],[cx,cy,cz+47],teal);
  label('GLASS CARTRIDGE  /  AIR CORE',[166,12],[cx,cy,cz+51.2],'#e6eee3');
  for(const dx of [-C.length/2+4,C.length/2-4])for(const dy of [-40,40])
   stage.bolt(root,[cx+dx,cy+dy,cz+51.4],2.1);
 }

 // Mechanically driven analyzer rotor, with a real radial bearing clearance.
 ring(root,G.analyzer.statorInner,G.analyzer.outerRadius,12,[L.analyzerX,cy,cz],bodyMat);
 const rotor=new THREE.Group();rotor.position.set(L.analyzerX,cy,cz);root.add(rotor);
 ring(rotor,22,G.analyzer.rotorRadius,8,[0,0,0],m.metal);
 cylinder(rotor,21.8,1.5,[0,0,0],lens,'x');
 box(rotor,[.6,40,.65],[-4.8,0,0],m.black);
 box(rotor,[1,12,1.6],[-4.8,30,0],red);
 for(let i=0;i<36;i++){
  const a=i*Math.PI/18;
  const tick=box(root,[.5,i%3?3:6,.8],[L.analyzerX-6.3,cy+43*Math.cos(a),cz+43*Math.sin(a)],m.white);
  tick.rotation.x=a;
 }
 cylinder(root,24,38,[L.detectorX,cy,cz],m.black,'x');
 ring(root,11,24,7,[L.detectorX-20,cy,cz],m.metal);
 const detectorGlow=stage.mat('#123c23',.1,.2);
 cylinder(root,10.8,1,[L.detectorX-24,cy,cz],detectorGlow,'x');
 const guide=stage.mat('#41c463',0,.6);guide.transparent=true;guide.opacity=.26;guide.emissive.set('#135226');
 const start=L.sourceX+54,end=L.analyzerX-7;
 cylinder(root,.55,end-start,[(start+end)/2,cy,cz],guide,'x');
 // Downstream light is represented by a photodiode signal lamp, not a
 // fictitious field/angle overlay or a direct display of the unknown V.
 const downstream=stage.mat('#3bc364',0,.6);downstream.transparent=true;
 cylinder(root,.55,L.detectorX-24-(L.analyzerX+7),[(L.detectorX-24+L.analyzerX+7)/2,cy,cz],downstream,'x');
 const driveX=(L.angleScreen[0]+L.powerScreen[0])/2;
 const encoderCable=h.cable(root,[[L.controls.analyzer[0],L.controls.analyzer[1]+27,L.faceZ+2],
  [driveX,L.controls.analyzer[1]+38,L.faceZ+4],[driveX,L.angleScreen[1]-10,L.faceZ+4],
  [driveX,L.angleScreen[1]+68,L.faceZ+3],
  [L.analyzerX+18,cy-50,Math.max(L.faceZ+3,railTop+18)],
  [L.analyzerX+12,cy-24,cz-38]],m.rubber,2.3);
 encoderCable.userData.description='Flexible geared drive routed between the LCD bezels';
 box(root,[16,14,16],[L.analyzerX+12,cy-24,cz-38],m.black);
 h.cable(root,[[L.detectorX+15,cy,cz-22],[L.detectorX+27,cy-52,Math.max(L.faceZ+3,railTop+18)],
  [L.powerScreen[0]+93,L.powerScreen[1]+50,L.faceZ+2]],m.rubber,1.9);

 // Bipolar winding connections are real terminals with separate return lead.
 const portX=compact?250:222,portY=L.controls.current[1],leadSkins=[];
 for(let i=0;i<2;i++){
  const color=i?m.rubber:red;
  const from=h.terminal(root,[portX,portY-i*31,L.faceZ+1],color);
  label(i?'I −':'I +',[23,7],[portX,portY-i*31+13,L.faceZ+.3]);
  const tx=cx+(i?1:-1)*(C.length/2-18),ty=cy-36,tz=cz+24;
  box(root,[21,18,8],[tx,ty,tz-4],m.black);
  const to=h.terminal(root,[tx,ty,tz],color);
  const riserX=tx+(i?1:-1)*40;
  const route=compact?[[portX-11,portY-5,from[2]+15],[portX-16,45,124],[tx-20,cy-68,cz+28]]:
   [[190-i*11,portY-18,82],[185-i*11,38,12],[185-i*11,57,12],
    [riserX-30,74,12],[riserX,74,12],[riserX,94,12],
    [riserX,95,cz-30],[riserX,cy-40,cz+34]];
  const lead=h.cable(root,[from,...route,to],color,1.8);
  lead.geometry.computeBoundingBox();leadSkins.push(lead.geometry.boundingBox.min.z);
 }
 const measuredClearances={...clearances(state.variant),windingLeadTable:Math.min(...leadSkins)};
 const moving={current:knobs.current,analyzer:knobs.analyzer,power:caps.power,reverse:caps.reverse,rotor};
 const checks=[];
 // Bind known, unpadded hardware solids by their construction placement.
 // A missing or ambiguous solid is an error, not an omitted collision check.
 function bind(id,type,center){
  const candidates=root.children.filter(n=>n.isMesh&&n.geometry.type===type&&n.position.distanceTo(new THREE.Vector3(...center))<1e-6);
  if(candidates.length!==1)throw Error('Mechanical mesh binding: '+id);
  candidates[0].name=id;return candidates[0];
 }
 function radialCheck(id,type,origin,axis,radius,lo,hi,inner){
  const object=bind(id,type,origin);checks.push({id,object,origin,axis,radius,lo,hi,inner});return object;
 }
 const M=MECHANICS;
 for(const id of ['current','analyzer']){
  const p=L.controls[id],mount=M.knobMount;
  radialCheck(id+'-mount','ExtrudeGeometry',[p[0],p[1],L.faceZ+mount.aboveFace],2,mount.outer,-mount.height/2,mount.height/2,mount.inner);
  const shaft=radialCheck(id+'-drive-shaft','CylinderGeometry',[p[0],p[1],L.faceZ+5],2,8,-3.5,3.5);
  shaft.userData.jointFor=[id]; // coaxial rigid drive coupling, not housing clearance
 }
 for(const id of ['power','reverse']){
  const p=L.controls[id],mount=M.buttonMount;
  radialCheck(id+'-mount','CylinderGeometry',[p[0],p[1],L.faceZ+mount.aboveFace],2,mount.radius,-mount.height/2,mount.height/2);
  const stem=radialCheck(id+'-plunger','CylinderGeometry',[p[0],p[1],L.faceZ+5],2,5,-2,2);
  stem.userData.jointFor=[id];
 }
 radialCheck('analyzer-bearing','ExtrudeGeometry',[L.analyzerX,cy,cz],0,G.analyzer.outerRadius,-M.statorLength/2,M.statorLength/2,G.analyzer.statorInner);
 const driveCenter=[L.analyzerX+12,cy-24,cz-38];
 checks.push({id:'analyzer-drive-case',object:bind('analyzer-drive-case','BoxGeometry',driveCenter),box:{center:driveCenter,size:[16,14,16]}});
 radialCheck('glass-rod','CylinderGeometry',[cx,cy,cz],0,G.glassRadius,-C.sampleLength/2,C.sampleLength/2);
 checks.push({id:'optical-rail',object:bind('optical-rail','BoxGeometry',L.rail.center),box:L.rail});
 for(const body of compact?[L.housing]:[L.sourceBox,L.readerBox]){
  const center=[body.center[0],body.center[1],body.center[2]+body.size[2]/2+1];
  const size=[body.size[0]-6,body.size[1]-6,2];
  checks.push({id:'faceplate',object:bind('faceplate-'+body.center[0],'BoxGeometry',center),box:{center,size}});
 }
 for(const n of root.children)if(n.material===guide||n.material===downstream)n.userData.opticalGuide=true;
 const mechanical=createMechanicalAudit(stage,state,moving,checks);
 const updateOptics=r=>{
  rotor.rotation.x=state.analyzerDeg*Math.PI/180;
  const f=Math.max(0,Math.min(1,r.powerUW/1100));
  detectorGlow.emissive.setRGB(.015*f,.42*f,.08*f);
  downstream.opacity=.025+.3*f;downstream.emissive.setRGB(0,.22*f,.035*f);
 };
 let last='';
 const baseRender=stage.render;
 function sync(){
  const r=readDisplay();
  for(const id of ['current','analyzer'])h.spin(knobs[id],Math.PI/2-2*Math.PI*state.winding[id]);
  lamp.color.set(state.power?'#6be49b':'#3c5143');lamp.emissive.set(state.power?'#194b2e':'#000000');
  caps.power.position.z=L.controls.power[2]-(state.power?M.buttonTravel:0);
  caps.reverse.position.z=L.controls.reverse[2]-(state.polarity<0?M.buttonTravel:0);
  const key=JSON.stringify(r);
  if(key!==last)for(const d of screens){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
  last=key;updateOptics(r);
 }
 function physicsReport(){
  const r=mechanical.physicsReport();
  const signed=Math.max(r.max_signed_overlap_mm,...Object.values(measuredClearances).map(x=>-x));
  const magnitude=Math.max(0,signed);
  return {...r,max_signed_overlap_mm:signed,maximum_signed_overlap_magnitude_mm:magnitude,
   max_recorded_penetration:magnitude,release_ok:r.release_ok&&magnitude<M.releaseMM,
   clearances_mm:{...measuredClearances}};
 }
 sync();mechanical.record();
 const unobserve=observeMechanicalPose(state,()=>{sync();mechanical.record();});
 return {...stage,render(v){sync();baseRender(v);},physicsReport,audit:physicsReport,
  // Explicit author-only mesh acceptance for controlled geometry regressions.
  // It does not repaint/repair an intentionally displaced test mesh.
  acceptMechanicalPose(){mechanical.record(true);},auditWork:mechanical.workReport,
  destroy(){unobserve();stage.destroy();}
 };
}
