import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {H, HAY_FRONT} from './hay-geometry.js';
import {K} from './hay-coupled-physics.js';
import {sectionalWinding} from './hay-assets.js';
import {REFERENCES} from './hay-substitution.js';

export const hayMeterView = () => ({horizontal:0, vertical:80, zoom:2.7, target:[270,114,101]});
export const haySourceView = () => ({horizontal:0, vertical:80, zoom:3.2, target:[275,-151,101]});
export const hayStandardsView = () => ({horizontal:0, vertical:82, zoom:2.5, target:[825,-151,63]});
export const hayBridgeView = () => ({horizontal:0, vertical:82, zoom:1.35, target:[820,20,49]});
export const hayCoilView = () => ({horizontal:0, vertical:74, zoom:3.5, target:[825,210,105]});
export const hayFixtureView = () => ({horizontal:0, vertical:82, zoom:2.7, target:[825,52,65]});
export const hayBathView = () => ({horizontal:0, vertical:82, zoom:2.7, target:[825,-28,64]});
export const hayCarriageView = () => ({horizontal:0, vertical:85, zoom:2.7, target:[911,250,74]});

export function makeHayRenderer(canvas, state, renderSize) {
 const s = createStage(canvas, {renderSize}), h = hardware(s);
 const {root, materials:m, box, cylinder, texture, panel} = s;
 const navy=s.mat('#465352',.4,.4), cream=s.mat('#e1e6e4',.12,.63);
 const red=s.mat('#b04439',.16,.48), amber=s.mat('#c39136',.45,.4);
 const blue=s.mat('#326f99',.2,.4), green=s.mat('#4b7865',.3,.5);
 const ink='#243b46', displays=[], knobs=[];
 const shadowLights=[];
 s.scene.traverse(o=>{
  if(o.isLight&&o.castShadow){
   o.shadow.autoUpdate=false;o.shadow.needsUpdate=true;shadowLights.push(o);
  }
 });
 const label=(text,w,d,pos,color=ink)=>h.print(root,text,[w,d],pos,color);
 function blank(c,cv,bg) {
  c.fillStyle=bg;c.fillRect(0,0,cv.width,cv.height);
  c.textAlign='center';c.textBaseline='middle';
 }
 function display(x,y,z,w,d,draw,key) {
  box(root,[w+6,d+6,3],[x,y,z-2],m.black);
  const tex=texture(1024,Math.round(1024*d/w),()=>{});
  const p=panel(root,[w,d],[x,y,z],tex);
  if(p)p.castShadow=false;
  displays.push({tex,draw,key,previous:null});
 }
 function screen(c,cv,title,text,unit) {
  blank(c,cv,state.power?'#173637':'#293a3a');
  c.fillStyle=state.power?'#c9f0d3':'#879791';
  c.textAlign='left';c.font=`${cv.height*.25}px sans-serif`;
  c.fillText(title,cv.width*.035,cv.height*.24);
  c.textAlign='right';c.font=`600 ${cv.height*.65}px monospace`;
  c.fillText(state.hardening&&title==='AC'?text:state.power?text:'OFF',cv.width*.84,cv.height*.60);
  c.font=`${cv.height*.24}px sans-serif`;c.fillText(unit,cv.width*.975,cv.height*.66);
 }
 function counter(c,cv,text) {
  blank(c,cv,'#eee9d8');
  const shade=c.createLinearGradient(0,0,0,cv.height);
  shade.addColorStop(0,'#83877c');shade.addColorStop(.3,'#f6f1df');
  shade.addColorStop(.7,'#fff9e7');shade.addColorStop(1,'#8b8b80');
  c.fillStyle=shade;c.fillRect(0,0,cv.width,cv.height);
  c.fillStyle=ink;c.font=`600 ${cv.height*.76}px monospace`;
  c.fillText(text,cv.width/2,cv.height*.52);
 }
 function knob(id,pitchText,rangeText,faceZ) {
  const [x,y,z]=H.controls[id];
  s.ring(root,6,27,2,[x,y,faceZ+2],m.metal,'z');
  cylinder(root,5,10,[x,y,z-4],m.steel);
  const k=h.dialKnob(root,[x,y,z],H.knobRadius);
  // Instance the existing grip pieces without changing their geometry or poses.
  const ridges=k.children.slice(2,-1);
  const grips=new THREE.InstancedMesh(ridges[0].geometry,ridges[0].material,ridges.length);
  ridges.forEach((ridge,i)=>{
   ridge.updateMatrix();grips.setMatrixAt(i,ridge.matrix);k.remove(ridge);
  });
  grips.castShadow=true;grips.receiveShadow=true;k.add(grips);
  s.register(id,k,['turn']);knobs.push({id,k,faceZ});
  // Static scale marks share one draw call. Exact box dimensions and poses
  // are unchanged; the knob remains a separate registered physical surface.
  const ticks=new THREE.InstancedMesh(new THREE.BoxGeometry(1,1,1),m.ink,100);
  const transform=new THREE.Object3D();
  for(let i=0;i<100;i++) {
   const a=i*Math.PI/50,major=i%10===0;
   transform.position.set(x+32*Math.sin(a),y+32*Math.cos(a),faceZ+.3);
   transform.rotation.set(0,0,-a);transform.scale.set(major?.7:.4,major?4:2,.2);
   transform.updateMatrix();ticks.setMatrixAt(i,transform.matrix);
  }
  ticks.castShadow=true;ticks.receiveShadow=true;root.add(ticks);
  if(!['input','specimen'].includes(id)) {
   label(pitchText,136,8,[x,y-47,faceZ+.3]);
   label(rangeText,148,7,[x,y-62,faceZ+.3]);
  }
 }
 function port(pos,material,name,labelOffset=16) {
  const end=h.terminal(root,pos,material);
  label(name,28,10,[pos[0],pos[1]+labelOffset,pos[2]+.25]);
  return end;
 }
 const wire=(points,material=m.rubber,r=1.65)=>h.cable(root,points,material,r);
 function railBearing(parent,length,pos,material) {
  const shape=new THREE.Shape();
  shape.moveTo(-6,-7);shape.lineTo(6,-7);shape.lineTo(6,7);
  shape.lineTo(-6,7);shape.closePath();
  const bore=new THREE.Path();bore.absarc(0,0,3.25,0,2*Math.PI,true);
  shape.holes.push(bore);
  const geometry=new THREE.ExtrudeGeometry(shape,{
   depth:length,bevelEnabled:false,curveSegments:24
  });
  geometry.translate(0,0,-length/2);geometry.rotateY(Math.PI/2);
  return s.mesh(parent,geometry,material,pos);
 }

 // Fixed, screw-mounted tabletop equipment; no translational degrees of freedom.
 box(root,[1160,720,24],[600,10,-12],m.bench);
 box(root,[1160,10,28],[600,-345,-13],m.black);
 h.housing(root,[360,540,90],[270,0,51],navy,9);
 box(root,[350,530,2],[270,0,97],cream);
 label('SOURCE / DETECTOR',315,12,[270,247,98.3]);
 box(root,[310,1,.4],[270,-6,98.3],m.metal);
 if(state.hardening) {
  knob('input','','',98);
  label('INPUT',63,8,[166,111,98.4]);
  label('BRIDGE / ZERO / CAL / I / Q',230,8,[270,18,98.4]);
  display(166,-1,102,79,14,(c,cv)=>counter(c,cv,['BRIDGE','ZERO','CAL','I','Q'][state.input]),
   ()=>String(state.input));
 } else {
  label('B − C   ·   ±1000 mV RMS',295,10,[258,35,98.4]);
  
 }
 if(state.hardening){
  display(263,187,102,245,52,(c,cv)=>{
   const signed=state.input>=3,value=signed?state.signedMV:state.rmsMV;
   screen(c,cv,signed?['I','Q'][state.input-3]:'AC',
    state.overload?'OL':(signed&&value>=0?'+':'')+value.toFixed(1+state.range),'mV');
  },()=>JSON.stringify([state.power,state.overload,state.rmsMV,state.signedMV,state.input,state.range]));
  knob('range','RANGE','1000 / 100 / 10 / 1 mV',98);
  display(365,111,102,43,19,(c,cv)=>counter(c,cv,String([1000,100,10,1][state.range])),
   ()=>String(state.range));
 }
 else for(const [channel,y] of [['X',187],['Y',111]]) {
  display(263,y,102,245,52,(c,cv)=>{
   const value=channel==='X'?state.xMV:state.yMV;
   const over=channel==='X'?state.xOverload:state.yOverload;
   screen(c,cv,channel,over?'OL':(value<0?'−':'+')+Math.abs(value).toFixed(2),'mV');
  },()=>JSON.stringify([state.power,state.xMV,state.yMV,state.xOverload,state.yOverload]));
 }
 label('OSCILLATOR',267,11,[268,-35,98.3]);
 display(272,-96,102,219,43,(c,cv)=>screen(c,cv,'f',String(state.frequencyHz),'Hz'),
  ()=>JSON.stringify([state.power,state.frequencyHz]));
 knob('frequency','100 Hz / rev','800-2000 Hz',98);
 if(state.hardening){
  const p=H.controls.band;
  cylinder(root,12,3,[p[0],p[1],p[2]-4],m.metal);
  const button=cylinder(root,9,6,p,m.black);s.register('band',button,['press']);
  display(355,-180,102,52,17,(c,cv)=>counter(c,cv,state.band?'x10':'x1'),
   ()=>String(state.band));
 }
 const [px,py,pz]=H.controls.power;
 cylinder(root,12,3,[px,py,pz-4],m.metal);
 const power=cylinder(root,9,6,[px,py,pz],m.black);
 s.register('power',power,['press']);
 label('POWER',57,9,[px,py-20,98.3]);
 const lamp=s.mat('#284338',.1,.4);
 cylinder(root,3,2,[px+27,py,100],lamp);
 const detectorB=port([412,212,99],amber,'B');
 const detectorC=port([412,64,99],blue,'C');
 const sourceA=port([412,-73,99],red,'A');
 const sourceD=port([412,-226,99],m.black,'D');

 h.housing(root,[620,560,41],[820,20,26.5],navy,8);
 box(root,[608,548,2],[820,20,48],cream);
 if(!state.hardening)label('HAY BRIDGE',234,16,[825,62,49.3]);
 const node={};
 for(const [id,material] of [['A',red],['B',amber],['C',blue],['D',m.black],['E',m.black]])
  node[id]=port(H.nodes[id],material,id,id==='E'?18:24);

 // The cantilever shelf is supported to the left of the carriage's swept path.
 const coilLift=state.hardening?10:0;
 if(state.hardening) {
  box(root,[220,82,3],[825,210,57.5],m.steel);
  for(const y of [175,245])box(root,[20,20,7],[725,y,52.5],m.steel);
 }
 if(state.hardening) {
  box(root,[224,94,4],[825,210,67],navy);
  for(const y of [165,255])box(root,[224,4,36],[825,y,86],navy);
  for(const x of [715,935])box(root,[4,86,36],[x,210,86],navy);
  box(root,[214,26,2],[825,178,104],m.black);
  box(root,[214,24,2],[825,243,104],m.black);
  for(const x of [726,924])box(root,[16,40,2],[x,211,104],m.black);
  sectionalWinding(s,root,[825,210,85]);
  const glass=s.mat('#e0eee9',0,.18);glass.transparent=true;
  glass.opacity=.15;glass.depthWrite=false;
  const lid=box(root,[182,40,1],[825,211,104.5],glass);
  lid.userData.ignoreRay=true;lid.castShadow=false;
  for(const x of [725,925])for(const y of [175,245])s.bolt(root,[x,y,105],2.4);
  label('UNKNOWN COIL',169,8,[825,244,105.3],'#e8ebdf');
 } else {
  h.housing(root,[224,94,38],[825,210,74],navy,5);
  box(root,[214,84,2],[825,210,94],m.black);
  label('UNKNOWN COIL',169,13,[825,228,95.3],'#e8ebdf');
  label('Zx   ·   R + jωL',159,10,[825,202,95.3],'#e8ebdf');
 }
 let collar=null;
 if(state.hardening) {
  display(825,182,106,65,13,(c,cv)=>counter(c,cv,state.temperatureC.toFixed(1)+' C'),
   ()=>String(state.temperatureC));
  // The copper shorted turn travels along two rails. Its aperture clears the
  // sealed winding, binding posts, leads and enclosure over the complete path.
  const copper=s.mat('#b97562',.82,.28);
  for(const y of [140,280]) {
   cylinder(root,3,232,[917,y,55],m.steel,'x');
   for(const x of [801,1033])railBearing(root,10,[x,y,55],m.black);
  }
  collar=new THREE.Group();root.add(collar);
  for(const y of [-54,54])box(collar,[5,6,77],[0,y,89.5],copper);
  for(const z of [52,128])box(collar,[5,102,5],[0,0,z],copper);
  for(const y of [-70,70]) {
   railBearing(collar,12,[0,y,55],m.black);
   box(collar,[5,19,5],[0,Math.sign(y)*62,55],copper);
  }
  box(collar,[10,12,25],[0,70,73.5],m.steel);
  const grip=cylinder(collar,9,10,[0,70,91],red);
  s.register('collar',grip,['pick']);
  const pointer=box(collar,[1,15,.5],[0,87,54],red);
  pointer.castShadow=false;
  const ruler=texture(1440,150,(c,cv)=>{
   blank(c,cv,'#e4e8e7');c.strokeStyle=ink;c.fillStyle=ink;
   c.font='25px sans-serif';
   for(let x=0;x<=180;x++) {
    const p=(6+x)*cv.width/192,major=x%10===0;
    c.lineWidth=major?2:1;c.beginPath();c.moveTo(p,3);
    c.lineTo(p,major?55:28);c.stroke();
    if(major)c.fillText(String(x),p,80);
   }
   c.font='23px sans-serif';c.fillText('x / mm',cv.width/2,126);
  });
  panel(root,[192,20],[915,304,52],ruler);
  label('Cu',30,9,[914,326,49.3]);
  box(root,[276,82,10],[825,70,55],navy);
  box(root,[272,78,2],[825,70,61],cream);
  knob('specimen','','',62);
  label('X / SHORT / OPEN / R / C',210,8,[825,116,62.3]);
  display(825,13,66,65,15,(c,cv)=>counter(c,cv,['X','SHORT','OPEN','R','C'][state.specimen]),
   ()=>String(state.specimen));
  // Real reference components and exposed selector contacts.
  cylinder(root,8,58,[729,72,74],green,'x');
  for(const x of [693,765])h.terminal(root,[x,72,67],m.black);
  label(REFERENCES.resistanceOhm+' ohm',73,9,[729,94,62.3]);
  box(root,[50,25,18],[922,73,73],amber);
  for(const x of [887,957])h.terminal(root,[x,72,67],m.black);
  label(REFERENCES.capacitanceNF+' nF',65,9,[922,97,62.3]);
  for(const x of [693,765,887,957])wire([[x,72,67],[x,51,66],[825,45,65]],m.rubber,1);
  wire([[765,72,67],[775,130,70],[705,170,89],[725,210,105]],red,1);
  const bath=H.controls.bath;
  cylinder(root,12,3,[bath[0],bath[1],bath[2]-4],m.metal);
  const valve=cylinder(root,9,6,bath,blue);s.register('bath',valve,['press']);
  label('BATH',50,9,[bath[0],bath[1]-22,62.3]);
  display(765,-30,66,40,17,(c,cv)=>counter(c,cv,state.bath?'ON':'OFF'),
   ()=>String(state.bath));
  knob('coolant','2 C / rev','5-50 C',62);
  display(1010,-30,66,60,17,(c,cv)=>counter(c,cv,state.bathC.toFixed(1)+' C'),
   ()=>String(state.bathC));
  display(825,-30,66,62,17,(c,cv)=>counter(c,cv,state.thermometerC.toFixed(1)+' C'),
   ()=>String(state.thermometerC));
  wire([[825,-18,67],[810,147,63],[801,188,82]],m.metal,1);
  for(const [x,color]of [[746,blue],[757,red]])
   wire([[x,-27,65],[x,-5,70],[702,115,70],[713,205,85]],color,3);
  const water=s.mat('#84b6b3',.15,.3);water.transparent=true;water.opacity=.24;water.depthWrite=false;
  const fluid=box(root,[204,74,23],[825,210,82],water);
  fluid.name='bath-fluid';fluid.userData.ignoreRay=true;fluid.castShadow=false;
 }
 const coilA=h.terminal(root,[725,210,95+coilLift],red);
 const coilB=h.terminal(root,[925,210,95+coilLift],amber);
 wire([node.A,[654,210,80],coilA],red);
 wire([coilB,[1006,210,80],node.B],amber);

 // Mounted ratio standards include calibrated winding and terminal parasitics.
 for(const [x,id,upper,lower,value] of [
  [575,'R3','A','C',state.hardening?K.r3Ohm:H.r3Ohm],
  [1075,'R2','B','D',state.hardening?K.r2Ohm:H.r2Ohm]
 ]) {
  box(root,[74,108,16],[x,32.5,57],green);
  box(root,[67,98,1],[x,32.5,65.5],m.white);
  label(id,53,12,[x,48,66.3]);
  label(value+' Ω',60,11,[x,25,66.3]);
  const up=h.terminal(root,[x,77,67],m.black);
  const down=h.terminal(root,[x,-12,67],m.black);
  wire([node[upper],[x,133,71],up]);
  wire([down,[x,-79,70],node[lower]]);
 }

 // C--Rs--E--Cs--D. Each two-terminal standard is in SERIES, never shunted.
 for(const [id,x,title,format,pitch,range] of [
  ['rs',705,'Rs / Ω',()=>state.rsOhm.toFixed(1).padStart(5,'0'),'10 Ω / rev','5.0–260.0 Ω'],
  ['cap',945,'Cs / µF',()=>state.capUF.toFixed(4),'.0100 µF / rev','.0600–.2200 µF']
 ]) {
  box(root,[176,146,11],[x,-155,54.5],navy);
  box(root,[172,142,2],[x,-155,61],m.white);
  label(title,126,11,[x,-88,62.3]);
  display(x,-108,66,123,24,(c,cv)=>counter(c,cv,format()),format);
  knob(id,pitch,range,62);
  const input=h.terminal(root,[x-78,-125,63],m.black);
  const output=h.terminal(root,[x+78,-125,63],m.black);
  wire([node[id==='rs'?'C':'E'],[x-98,-137,69],input]);
  wire([output,[x+98,-137,69],node[id==='rs'?'E':'D']]);
 }
 // Short topology inscriptions identify connections, without solving the task.
 if(!state.hardening){
  
  
 }

 // Actual excitation A-D and sensing B-C. Separate routing lanes; crossings
 // are insulated cables at different heights, NOT additional bridge junctions.
 wire([detectorB,[452,264,115],[508,322,91],[1110,322,79],[1116,252,74],node.B],amber,2.2);
 wire([detectorC,[459,30,102],[503,-173,79],node.C],blue,2.2);
 wire([sourceA,[470,-48,133],[480,183,116],node.A],red,2.2);
 wire([sourceD,[468,-284,90],[1109,-284,74],[1122,-215,72],node.D],m.rubber,2.2);

 let previous='', previousGeometry='', maxPenetration=0;
 function sync() {
  const geometry=JSON.stringify([knobs.map(({id})=>state.winding[id]),state.collarMM]);
  if(geometry!==previousGeometry){
   previousGeometry=geometry;
   for(const {id,k} of knobs)h.spin(k,-2*Math.PI*state.winding[id]);
   if(collar)collar.position.set(825+state.collarMM,210,0);
   // Camera and converter changes cannot alter world-space light shadows.
   for(const light of shadowLights)light.shadow.needsUpdate=true;
  }
  lamp.color.set(state.power?'#65d59b':'#284338');
  lamp.emissive.set(state.power?'#1c512f':'#000000');
  const signature=JSON.stringify([state.power,state.rsOhm,state.capUF,state.frequencyHz,
   state.xMV,state.yMV,state.xOverload,state.yOverload,state.rmsMV,state.overload,state.range,
   state.input,state.temperatureC,state.collarMM,state.signedMV,state.specimen,
   state.band,state.bath,state.bathC,state.thermometerC]);
  if(signature===previous)return;
  previous=signature;
  const fluid=root.getObjectByName('bath-fluid');if(fluid)fluid.visible=state.bath;
  for(const item of displays)if(item.tex) {
   const value=item.key?.()??signature;
   if(value===item.previous)continue;
   item.previous=value;
   item.draw(item.tex.canvas.getContext('2d'),item.tex.canvas);
   item.tex.texture.needsUpdate=true;
  }
 }
 function audit() {
  const r=H.knobEnvelope;
  const clearances=knobs.map(({id,faceZ})=>H.controls[id][2]-3.5-faceZ);
  for(let i=0;i<knobs.length;i++)for(let j=i+1;j<knobs.length;j++) {
   const a=H.controls[knobs[i].id],b=H.controls[knobs[j].id];
   clearances.push(Math.hypot(a[0]-b[0],a[1]-b[1])-2*r);
  }
  // Swept rotary envelopes versus counter bezels, module edges and power button.
  clearances.push(47-r-15, 86-r, 71-r,
   Math.hypot(H.controls.frequency[0]-px,H.controls.frequency[1]-py)-r-9);
  if(collar) {
   const x=825+state.collarMM;
   clearances.push(x-825,1005-x,51-48,125.5-117,
    56-54.5,49.5-49,51-42,825-2.5-735,
    x-6-806,1028-x-6,319.8-305.5);
  }
  const minClearance=Math.min(...clearances);
  maxPenetration=Math.max(maxPenetration,Math.max(0,-minClearance));
  return {max_recorded_penetration:maxPenetration, min_clearance_mm:minClearance,
   scope:'mm; rotary swept envelopes and complete constrained carriage travel: loop versus beveled winding enclosure, shelf, feet, terminals and deck; bearings versus rail supports; pointer versus detector cable. Rail-bearing, bolted shelf/foot, end-stop, shaft and cable-terminal joints are intentional contacts.'};
 }
 sync();audit();
 return {...s, render(view=HAY_FRONT) {sync();audit();s.render(view);}, audit};
}
