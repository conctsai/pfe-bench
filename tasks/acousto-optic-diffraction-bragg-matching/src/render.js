import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor,mechanicalClearance,controlSweep,signedBoxOverlap} from './geometry.js';

const pose=(target,zoom,vertical=76,horizontal=0)=>({target,zoom,vertical,horizontal});
export const sourceView=s=>{const L=layoutFor(s.variant),p=L.sourceFace.center;return s.variant==='module'?pose([p[0],28,p[2]],1.8,78):pose([p[0],p[1]-62,p[2]],3.1);};
export const buttonView=s=>{const p=layoutFor(s.variant).controls.laser;return pose([...p],8,38,20);};
export const meterView=s=>{const p=layoutFor(s.variant).meterFace.center;return pose([...p],3.9);};
export const calibrationView=s=>{const L=layoutFor(s.variant);return pose([...L.calibration],s.variant==='module'?5.3:6.3,78);};
export const crystalView=s=>{const L=layoutFor(s.variant);return pose([L.beamX,L.exitY,L.beamZ],6,38,22);};
export const detectorView=s=>{const L=layoutFor(s.variant);return pose([L.beamX,L.exitY+L.distanceMm,L.beamZ+18],6.5,10,0);};
const signed=x=>(x<0?'−':'+')+Math.abs(x).toFixed(2);

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,panel,texture}=stage;
 const L=layoutFor(state.variant),compact=state.variant==='module';
 const teal=stage.mat('#155968',.55,.32),cream=stage.mat('#e7e7db',.15,.65);
 const displays=[],knobs={},buttons={};
 box(root,G.base.size,G.base.center,m.bench);
 for(const x of [90,1110]) box(root,[16,840,14],[x,55,-29],m.black);
 function print(t,size,p,color='#1b3847',axis='z') { return h.print(root,t,size,p,color,axis); }
 function enclosure(body,title) {
  const [x,y,z]=body.center,[w,d,hgt]=body.size,top=z+hgt/2;
  h.housing(root,body.size,body.center,teal,10);
  const face=box(root,[w-5,d-5,G.face.thickness],[x,y,top+G.face.offsetZ],cream);
  face.name=(body===L.housing?'module':body===L.source?'source':'receiver')+'.faceplate';
  const integrated=body===L.housing;
  print(title,[integrated?324:w-34,12],[integrated?426:x,y+d/2-17,top+1]);
  for(let i=0;i<9;i++) box(root,[.6,11,3],[x+w/2+.3,y-60+14*i,z+10],m.ink);
 }
 if(compact) enclosure(L.housing,'AO-41M  /  ACOUSTO-OPTICS');
 else {enclosure(L.source,'AO-41  /  RF SYNTHESIZER');enclosure(L.receiver,'LINE CCD  /  BEAM PROFILER');}
 print(compact?'AO DIFFRACTION / MODULE':'AO DIFFRACTION / BENCH',[300,16],[300,-342,1]);
 function display(spec,draw) {
  const [w,ht]=spec.size,[x,y,z]=spec.center;
  box(root,[w+7,ht+7,3],[x,y,z+1],m.black);
  const tex=texture(1200,Math.round(1200*ht/w),()=>{});
  const face=panel(root,[w,ht],[x,y,z+2.6],tex);
  if(face) {face.castShadow=false;displays.push({tex,draw});}
 }
 function base(c,title) {
  const w=c.canvas.width,ht=c.canvas.height;
  c.fillStyle='#102d34';c.fillRect(0,0,w,ht);c.textBaseline='middle';c.textAlign='left';
  c.fillStyle='#98c3c5';c.font=`600 ${ht*.06}px sans-serif`;c.fillText(title,w*.035,ht*.065);
  return [w,ht];
 }
 display(L.sourceFace,(c,d)=>{
  const [w,ht]=base(c,'DDS  •  FREQUENCY / RF OUTPUT');
  c.fillStyle='#b6f8dc';c.font=`600 ${ht*.29}px monospace`;
  c.fillText(d.frequencyMHz.toFixed(2)+' MHz',w*.04,ht*.34);
  c.font=`${ht*.115}px monospace`;c.fillStyle='#dceacb';
  c.fillText(`SET ${d.setPowerW.toFixed(2)} W   OUT ${d.rfPowerW.toFixed(2)} W`,w*.04,ht*.65);
  c.font=`${ht*.095}px sans-serif`;c.fillStyle='#99cbd3';
  c.fillText(`RF ${d.rf?'ON':'OFF'}    LASER ${d.laser?'OPEN':'CLOSED'}`,w*.04,ht*.86);
 });
 display(L.meterFace,(c,d)=>{
  const [w,ht]=base(c,`LINE CCD   /   ORDER ${d.order>0?'+':''}${d.order}`);
  c.textAlign='right';c.font=`${ht*.052}px monospace`;c.fillText(d.frequencyMHz.toFixed(2)+' MHz',w*.965,ht*.065);
  c.textAlign='left';c.fillStyle=d.status==='OK'?'#c0f7da':'#dfa873';c.font=`600 ${ht*.139}px monospace`;
  c.fillText(d.xMm===null?'— — — mm':signed(d.xMm)+' mm',w*.04,ht*.21);
  c.font=`${ht*.049}px monospace`;c.fillStyle='#a2c9cb';
  c.fillText(d.status==='OK'?`PEAK ${d.intensityMw.toFixed(3)} mW    RES 0.01 mm`:d.status,w*.04,ht*.32);
  const x0=w*.10,x1=w*.95,y0=ht*.40,y1=ht*.74;
  c.fillStyle='#071b22';c.fillRect(x0,y0,x1-x0,y1-y0);c.strokeStyle='#37545b';c.lineWidth=1;
  c.font=`${ht*.04}px monospace`;c.textAlign='center';c.fillStyle='#a8c8cd';
  for(const mm of [-20,-10,0,10,20]) {
   const x=x0+(mm+20.48)/40.96*(x1-x0);
   c.beginPath();c.moveTo(x,y0);c.lineTo(x,y1);c.stroke();c.fillText(String(mm),x,y1+ht*.035);
  }
  c.textAlign='left';c.fillText('1.0',w*.006,y0);c.fillText('0',w*.05,y1);c.fillText('mm',w*.93,y1+ht*.075);
  c.strokeStyle='#ff968a';c.lineWidth=2.5;c.beginPath();
  d.profile.forEach((a,i)=>{const x=x0+i/(d.profile.length-1)*(x1-x0),y=y1-a/4095*(y1-y0);if(!i)c.moveTo(x,y);else c.lineTo(x,y);});c.stroke();
  if(d.xMm!==null) {
   const x=x0+(d.xMm+20.48)/40.96*(x1-x0);
   c.strokeStyle='#ffdb84';c.setLineDash([6,6]);c.beginPath();c.moveTo(x,y0);c.lineTo(x,y1);c.stroke();c.setLineDash([]);
  }
  c.fillStyle='#c4d9dd';c.font=`${ht*.05}px monospace`;
  c.fillText(`L ${d.distanceMm.toFixed(1)} mm   λ₀ ${d.wavelengthNm.toFixed(1)} nm`,w*.035,ht*.87);
  c.font=`${ht*.038}px sans-serif`;c.fillStyle='#90b0b8';
  c.fillText('AIR ANGLE   •   x = L tan θ + x₀   •   4096 × 10 μm',w*.035,ht*.95);
 });
 const mounts={};
 for(const id of ['frequency','amplitude']) {
  const p=L.controls[id],spec=G[id],seat=G.knob.mount;
  const tex=texture(512,512,c=>{
   c.clearRect(0,0,512,512);c.strokeStyle='#244351';
   for(let i=0;i<40;i++){const a=i*Math.PI/20;c.lineWidth=i%4?1.5:3;c.beginPath();c.moveTo(256+205*Math.cos(a),256+205*Math.sin(a));c.lineTo(256+236*Math.cos(a),256+236*Math.sin(a));c.stroke();}
  });
  const ticks=panel(root,[2*G.knob.dialRadius,2*G.knob.dialRadius],[p[0],p[1],p[2]+seat.z],tex);
  if(ticks){ticks.material.transparent=true;ticks.userData.ignoreRay=true;}
  mounts[id]=ring(root,seat.inner,seat.outer,seat.height,[p[0],p[1],p[2]+seat.z],m.metal,'z');
  knobs[id]=h.dialKnob(root,p,G.knob.radius);stage.register(id,knobs[id],['turn']);
  print(id==='frequency'?'FREQUENCY':'RF POWER',[90,9],[p[0],p[1]+45,p[2]+seat.z]);
  print(`${spec.pitch.toFixed(2)} ${id==='frequency'?'MHz':'W'} / rev`,[100,9],[p[0],p[1]-45,p[2]+seat.z]);
 }
 for(const id of ['laser','rf','order']) {
  const p=L.controls[id],mat=stage.mat('#476879',.3,.4),seat=G.button.mount;
  // A real bore, not two interpenetrating solid cylinders. It clears the
  // moving cap radially throughout the complete 0.60 mm push stroke.
  mounts[id]=ring(root,seat.inner,seat.outer,seat.height,[p[0],p[1],p[2]+seat.z],m.metal,'z');
  buttons[id]=cylinder(root,G.button.radius,G.button.height,p,mat);stage.register(id,buttons[id],['press']);
  print(id==='laser'?'LASER':id==='rf'?'RF ON / OFF':'ORDER',[72,9],[p[0],p[1]-23,p[2]-3]);
 }
 print('0 → +1 → −1',[100,9],[L.controls.order[0],L.controls.order[1]+24,L.controls.order[2]-3]);
 // Optical lane: +Y propagation, +X acoustic grating vector. The distance is
 // measured from the active wafer's exit to the physical detector face.
 const bx=L.beamX,cy=L.exitY,bz=L.beamZ,sy=cy+L.distanceMm;
 const floor=compact?61:20;
 const gold=stage.mat('#be944b',.7,.28),dark=stage.mat('#253942',.65,.4);
 const glass=stage.mat(compact?'#77c5bf':'#8ac6df',.05,.12);
 glass.transparent=true;glass.opacity=.23;glass.depthWrite=false;
 box(root,compact?[248,620,8]:[180,830,20],[bx,compact?20:55,compact?57:10],m.metal);
 if(!compact) for(let x=bx-75;x<=bx+75;x+=25) for(let y=-345;y<465;y+=25)
  cylinder(root,1.9,.25,[x,y,20.15],m.ink);
 const railStart=compact?-250:-330,railEnd=sy+22;
 for(const dx of [-36,36]) cylinder(root,6,railEnd-railStart,[bx+dx,(railStart+railEnd)/2,floor+12],m.steel,'y');
 for(const y of [railStart,railEnd]) box(root,[92,14,24],[bx,y,floor+12],dark);
 function carriage(y,width=92) {
  for(const dx of [-36,36]) box(root,[19,35,19],[bx+dx,y,floor+18],dark);
  box(root,[width,48,12],[bx,y,floor+28],m.metal);
  for(const dx of [-width/2+9,width/2-9]) stage.bolt(root,[bx+dx,y,floor+34.6],2.5);
 }
 const ruler=texture(128,2048,c=>{
  c.fillStyle='#e0e5dd';c.fillRect(0,0,128,2048);c.fillStyle='#243a44';c.strokeStyle='#243a44';
  c.font='26px monospace';c.textAlign='center';c.textBaseline='middle';
  for(let d=0;d<=L.distanceMm;d+=10) {
   const y=(L.distanceMm+12.5-d)/(L.distanceMm+25)*2048;
   c.lineWidth=d%50?1.5:3;c.beginPath();c.moveTo(128,y);c.lineTo(d%50?95:72,y);c.stroke();
   if(d%100===0||d===L.distanceMm)c.fillText(String(d),38,y);
  }
 });
 panel(root,[18,L.distanceMm+25],[bx-73,cy+L.distanceMm/2,floor+.3],ruler);
 function yRing(inner,outer,length,pos,mat) {const o=ring(root,inner,outer,length,pos,mat,'z');o.rotation.x=Math.PI/2;return o;}
 // He-Ne tube versus a finned solid-state head: different real hardware forms.
 const ly=L.laserY,len=L.laserLength;
 for(const y of [ly-len*.30,ly+len*.30]) {
  carriage(y);
  const low=floor+34,high=bz-24;
  cylinder(root,7,high-low,[bx,y,(low+high)/2],m.metal);
  box(root,[48,18,9],[bx,y,bz-23],dark);
 }
 if(compact) {
  box(root,[48,len,40],[bx,ly,bz],dark);
  for(let y=ly-len/2+5;y<ly+len/2;y+=8) for(const dx of [-26,26])
   box(root,[5,3,38],[bx+dx,y,bz],m.black);
  yRing(5,13,8,[bx,ly+len/2+3,bz],gold);
 } else {
  cylinder(root,22,len,[bx,ly,bz],cream,'y');
  for(const y of [ly-len*.34,ly+len*.34]) yRing(22,26,9,[bx,y,bz],dark);
  cylinder(root,23,5,[bx,ly-len/2,bz],dark,'y');
  yRing(5,23,6,[bx,ly+len/2,bz],dark);
 }
 const laserLabel=print(compact?'DPSS 532.0 nm':'He-Ne 632.8 nm',[len-16,12],[bx,ly,bz+(compact?20.2:22.2)]);
 if(laserLabel) laserLabel.rotation.z=Math.PI/2;
 cylinder(root,5,1,[bx,ly+len/2+5,bz],glass,'y');
 // Transparent guard plates have open 10 mm optical ports: there is no
 // unmodelled exit-window refraction. The active wafer is 0.10 mm along Y.
 carriage(cy);
 const low=floor+34,high=bz-28;
 cylinder(root,9,high-low,[bx,cy,(low+high)/2],m.metal);
 cylinder(root,31,5,[bx,cy,bz-27],dark);
 for(const dx of [-24,24]) box(root,[5,24,54],[bx+dx,cy,bz],m.metal);
 for(const dz of [-26,26]) box(root,[53,24,5],[bx,cy,bz+dz],dark);
 for(const dy of [-7,7]) yRing(5,23,1.6,[bx,cy+dy,bz],glass);
 const wafer=stage.mat('#92d4b8',.1,.12);wafer.transparent=true;wafer.opacity=.46;wafer.depthWrite=false;
 box(root,[30,G.interactionMm,30],[bx,cy-G.interactionMm/2,bz],wafer);
 box(root,[6,4,30],[bx-18,cy-.05,bz],gold);
 box(root,[6,4,30],[bx+18,cy-.05,bz],m.rubber);
 print('RF → X',[43,4],[bx,cy-12.2,bz+26],'#d9ebe9','y');
 print('d = 0.10 mm',[45,7],[bx,cy,bz+28.7],'#d9ebe9');
 // Receiver frame is physically behind the calibrated measurement plane.
 carriage(sy+8,112);
 for(const dx of [-43,43]) cylinder(root,5,high-low,[bx+dx,sy+12,(low+high)/2],m.metal);
 box(root,[126,15,92],[bx,sy+8,bz+18],dark);
 for(const dx of [-57,57]) for(const dz of [-21,57]) stage.bolt(root,[bx+dx,sy-.1,bz+dz],2,'y');
 const target=texture(1536,1097,()=>{});
 const targetFace=panel(root,[112,80],[bx,sy,bz+18],target,'y');
 if(targetFace) {
  targetFace.castShadow=false;
  displays.push({tex:target,draw:(c,d)=>{
   const w=c.canvas.width,ht=c.canvas.height,ppm=w/112,axisY=ht*(.5+18/80);
   c.fillStyle='#dfe6df';c.fillRect(0,0,w,ht);c.fillStyle='#1e3944';
   c.textAlign='center';c.textBaseline='middle';c.font='bold 70px sans-serif';c.fillText('LINE CCD / DIFFUSER',w/2,ht*.105);
   c.font='42px monospace';c.fillText('4096 × 10 μm   /   1:1',w/2,ht*.23);
   c.font='37px sans-serif';c.fillText('MEASUREMENT PLANE  •  AIR',w/2,ht*.32);
   const left=w/2-20.48*ppm,span=40.96*ppm;
   c.fillStyle='#101d26';c.fillRect(left,axisY-6*ppm,span,12*ppm);
   c.strokeStyle='#263e48';c.lineWidth=2;c.font='34px monospace';
   for(let mm=-20;mm<=20;mm++) {
    const x=w/2+mm*ppm;c.beginPath();c.moveTo(x,axisY-6.4*ppm);c.lineTo(x,axisY-(mm%5?7.4:8.8)*ppm);c.stroke();
    if(mm%5===0)c.fillText(String(mm),x,axisY-10.8*ppm);
   }
   c.fillText('x / mm',w/2,axisY+10.8*ppm);
   for(let x=0;x<span;x++) {
    const a=d.profile[Math.min(4095,Math.floor(x/span*4096))]/4095;
    if(a<1/4095)continue;
    for(let j=-22;j<=22;j++) {
     const alpha=Math.sqrt(a)*Math.exp(-.5*(j/(.65*ppm))**2);
     c.fillStyle=compact?`rgba(74,255,143,${alpha})`:`rgba(255,79,61,${alpha})`;
     c.fillRect(left+x,axisY+j,1.2,1.2);
    }
   }
  }});
 }
 const beamMaterial=()=>new THREE.MeshBasicMaterial({color:compact?'#55ff95':'#ff563f',transparent:true,opacity:.25,depthWrite:false});
 const beams=Array.from({length:8},()=>{
  const o=stage.mesh(root,new THREE.CylinderGeometry(.16,.16,1,8),beamMaterial());
  o.castShadow=false;o.receiveShadow=false;o.userData.ignoreRay=true;return o;
 });
 function segment(o,a,b,intensity) {
  o.visible=intensity>0;if(!o.visible)return;
  const av=new THREE.Vector3(...a),bv=new THREE.Vector3(...b),delta=bv.clone().sub(av);
  o.position.copy(av.add(bv).multiplyScalar(.5));o.scale.y=delta.length();
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
  o.material.opacity=.32*Math.sqrt(intensity);
 }
 function updateOptics(d) {
  const x0=d.peaks.find(p=>p.order===0)?.xMm??0;
  segment(beams[0],[bx+x0,ly+len/2+5,bz],[bx+x0,cy,bz],d.laser?1:0);
  for(let i=0;i<7;i++) {
   const peak=d.peaks.find(p=>p.order===i-3);
   segment(beams[i+1],[bx+x0,cy,bz],[bx+(peak?.xMm??0),sy,bz],peak?.intensityMw??0);
  }
 }
 // Engraved calibration plate, also repeated on the monitor for direct use.
 const cp=L.calibration,cs=L.calibrationSize;
 box(root,[cs[0]+3,cs[1]+3,2],[cp[0],cp[1],cp[2]-1],dark);
 const calibration=texture(1200,Math.round(1200*cs[1]/cs[0]),c=>{
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#e7dfbd';c.fillRect(0,0,w,ht);
  c.fillStyle='#253640';c.textAlign='center';c.textBaseline='middle';
  const lines=compact?['λ₀ = 532.0 nm     L = 360.0 mm','n = 2.26    d = 0.10 mm    AIR']:
   ['CALIBRATION','λ₀ = 632.8 nm','L = 520.0 mm','n = 2.26','d = 0.10 mm','EXIT → CCD / AIR'];
  c.font=`${ht/(lines.length+1)*.64}px monospace`;
  lines.forEach((t,i)=>c.fillText(t,w/2,(i+.6)*ht/lines.length,w*.96));
 });
 panel(root,cs,[cp[0],cp[1],cp[2]+.06],calibration);
 const rfPort=compact?[591,-91,54]:[402,70,89];
 const rfStart=h.terminal(root,rfPort,gold);
 h.cable(root,[rfStart,[rfPort[0]+40,rfPort[1]+15,rfPort[2]+25],[bx-65,cy-30,bz-25],[bx-21,cy,bz]],m.rubber,1.8);
 cylinder(root,3.5,5,[bx-23,cy,bz],gold,'x');
 const dataPort=compact?[555,290,54]:[1004,181,104];
 const dataEnd=h.terminal(root,dataPort,dark);
 h.cable(root,[[bx+64,sy+9,bz+20],[bx+105,sy+10,bz-3],
  compact?[810,310,75]:[816,410,42],compact?[607,306,62]:[1030,285,40],dataEnd],m.rubber,2.4);
 cylinder(root,5,7,[bx+64,sy+9,bz+20],m.metal,'x');
 if(compact) for(const x of [208,992]) h.cable(root,[[x+10,160,33],[x,145,33],[x,-120,33],[x+10,-135,33]],dark,6);
 let last=null,maxPenetration=0;
 const parts={...knobs,...buttons},movingMeshes=new Set();
 Object.values(parts).forEach(part=>part.traverse(o=>{if(o.isMesh)movingMeshes.add(o);}));
 const fixedMeshes=[];
 root.traverse(o=>{if(o.isMesh&&!movingMeshes.has(o)&&!beams.includes(o)
  &&o.geometry.type!=='PlaneGeometry')fixedMeshes.push(o);});
 const bounds=o=>{const b=new THREE.Box3().setFromObject(o);return {min:b.min.toArray(),max:b.max.toArray()};};
 function vertexCloud(object) {
  const out=[];
  object.traverse(o=>{
   if(!o.isMesh)return;
   const p=o.geometry.attributes.position;
   for(let i=0;i<p.count;i++)out.push(new THREE.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld));
  });
  return out;
 }
 function measuredRing(object) {
  const center=object.getWorldPosition(new THREE.Vector3()),points=vertexCloud(object);
  const radii=points.map(p=>Math.hypot(p.x-center.x,p.y-center.y));
  const inner=Math.min(...radii),outer=Math.max(...radii);
  let bore=inner;
  const index=object.geometry.index,at=i=>index?index.getX(i):i;
  const count=index?index.count:points.length;
  // Use actual inner polygon edges, not the nominal circular hole radius.
  for(let i=0;i<count;i+=3)for(const [a,b] of [[i,i+1],[i+1,i+2],[i+2,i]]) {
   const ia=at(a),ib=at(b);if(radii[ia]>inner+1e-4||radii[ib]>inner+1e-4)continue;
   const p=points[ia],q=points[ib],dx=q.x-p.x,dy=q.y-p.y;
   const x=p.x-center.x,y=p.y-center.y,den=dx*dx+dy*dy;
   const t=den?Math.max(0,Math.min(1,-(x*dx+y*dy)/den)):0;
   bore=Math.min(bore,Math.hypot(x+t*dx,y+t*dy));
  }
  return {center:center.toArray(),inner,outer,bore,...bounds(object),vertices:points.length};
 }
 function physicsReport() {
  root.updateWorldMatrix(true,true);
  let meshError=0,checkedVertices=0,maxSigned=-Infinity,worstPair=null,pairCount=0;
  const rows=[],seats={},dialGaps={};
  const error=(a,b)=>{for(let i=0;i<a.length;i++)meshError=Math.max(meshError,Math.abs(a[i]-b[i]));};
  for(const [id,object] of Object.entries(parts)) {
   const expected=controlSweep(state.variant,id),points=vertexCloud(object);
   checkedVertices+=points.length;
   const center=object.getWorldPosition(new THREE.Vector3()),rotary=expected.kind==='rotation';
   const recovery=rotary?0:state.buttonTravel[id];
   const radius=Math.max(...points.map(p=>Math.hypot(p.x-center.x,p.y-center.y)));
   const zMin=Math.min(...points.map(p=>p.z)),zMax=Math.max(...points.map(p=>p.z));
   const actual={id,radius,center:[center.x,center.y,center.z+recovery],
    min:[center.x-radius,center.y-radius,zMin+recovery-(rotary?0:G.button.travelMm)],
    max:[center.x+radius,center.y+radius,zMax+recovery]};
   error(actual.min,expected.min);error(actual.max,expected.max);
   if(rotary) {
    const q=object.userData.baseQuaternion.clone().multiply(new THREE.Quaternion()
     .setFromAxisAngle(new THREE.Vector3(0,0,1),-2*Math.PI*state.winding[id]));
    const dot=Math.min(1,Math.abs(q.dot(object.quaternion)));
    meshError=Math.max(meshError,2*expected.radius*Math.sqrt(Math.max(0,1-dot*dot)));
   }
   const seat=measuredRing(mounts[id]);seats[id]=seat;checkedVertices+=seat.vertices;
   error(seat.center,expected.mount.center);
   error([seat.inner,seat.outer,seat.min[2],seat.max[2]],
    [expected.mount.inner,expected.mount.outer,expected.mount.center[2]-expected.mount.height/2,expected.mount.center[2]+expected.mount.height/2]);
   if(rotary)dialGaps[id]=zMin-seat.max[2];
   rows.push({...actual,travel:expected.travel});
  }
  // Check the enclosing face meshes against the same dimensional source too.
  for(const body of [L.housing,L.source,L.receiver].filter(Boolean)) {
   const name=(body===L.housing?'module':body===L.source?'source':'receiver')+'.faceplate';
   const mesh=fixedMeshes.find(o=>o.name===name),b=bounds(mesh),p=body.center,s=body.size;
   const top=p[2]+s[2]/2+G.face.offsetZ;
   error(b.min,[p[0]-(s[0]-5)/2,p[1]-(s[1]-5)/2,top-G.face.thickness/2]);
   error(b.max,[p[0]+(s[0]-5)/2,p[1]+(s[1]-5)/2,top+G.face.thickness/2]);
  }
  function record(value,a,b,method) {
   pairCount++;if(value>maxSigned){maxSigned=value;worstPair={moving:a,fixed:b,method,signedOverlapMm:value};}
  }
  const fixed=fixedMeshes.map(object=>({object,...bounds(object)}));
  for(const a of rows)for(const b of fixed) {
   if(b.object===mounts[a.id]) {
    const seat=seats[a.id],offset=Math.hypot(a.center[0]-seat.center[0],a.center[1]-seat.center[1]);
    const overlap=Math.min(offset+a.radius-seat.bore,seat.outer+a.radius-offset,
     a.max[2]-seat.min[2],seat.max[2]-a.min[2]);
    record(overlap,a.id,a.id+'.annular-mount','actual bore-facet clearance');
   } else record(signedBoxOverlap(a,b),a.id,b.object.name||b.object.geometry.type+' #'+b.object.id,'continuous swept envelope / static mesh AABB');
  }
  for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++)
   record(signedBoxOverlap(rows[i],rows[j]),rows[i].id,rows[j].id,'independent full-travel envelopes');
  const magnitude=Math.max(0,maxSigned);maxPenetration=Math.max(maxPenetration,magnitude);
  return {...mechanicalClearance(state.variant),units:'mm',
   maximumSignedOverlapMm:maxSigned,maximumOverlapMagnitudeMm:magnitude,
   meshEnvelopeMaxErrorMm:meshError,checkedMeshVertices:checkedVertices,checkedPairs:pairCount,
   releaseGateMm:G.mechanicalGateMm,passed:maxPenetration<G.mechanicalGateMm&&meshError<G.mechanicalGateMm,
   worstPair,dialMountClearanceMm:dialGaps,max_recorded_penetration:maxPenetration,
   trajectories:rows.map(r=>({id:r.id,travel:r.travel,sweptMinMm:r.min,sweptMaxMm:r.max})),
   scope:'Positive signed overlap means interference; negative means separation. Continuous full rotary sweeps and complete button strokes, including both stops, checked against actual mesh bounds and annular bore facets. Moving/moving pairs included. All other rendered solids are fixed; only zero-thickness printed planes and light rays are excluded. Static AABBs are conservative, not an exact triangle-contact solver.'};
 }
 function sync() {
  const d=read();updateOptics(d);
  for(const id of ['frequency','amplitude'])h.spin(knobs[id],-2*Math.PI*state.winding[id]);
  for(const id of ['laser','rf','order'])buttons[id].position.z=L.controls[id][2]-state.buttonTravel[id];
  buttons.laser.material.color.set(d.laser?'#49b17f':'#394f52');
  buttons.rf.material.color.set(d.rf?'#d59a40':'#394f52');
  if(last!==d)for(const item of displays){item.draw(item.tex.canvas.getContext('2d'),d);item.tex.texture.needsUpdate=true;}
  last=d;
 }
 const render=stage.render;sync();
 return {...stage,render(view){sync();render(view);},physicsReport,audit:physicsReport};
}
