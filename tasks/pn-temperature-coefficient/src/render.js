import {THREE,createStage,cameraFor} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,M,layoutFor,controlClearance,liquidDepth,mechanicalModel} from './geometry.js';
import {meterReading,physicsReport as certifyMechanics,RTD,RTD_CAL} from './physics.js';
import {drawCompensator,voltageKeys,DIVIDER_CAL} from './null-meter.js';

const close=(target,zoom,vertical=76,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const meterView=s=>{const [x,,z]=layoutFor(s).meterScreen.center;
 return s.variant==='bench'?close([x,0,z],3.2,80):close([x+32,0,z],2.9,85);};
export const sourceView=s=>close(s.variant==='bench'?[260,20,104]:[730,-43,127],3.5);
export const controlsView=s=>{
 const {current:a,power:b}=layoutFor(s).controls;
 return close(a.map((v,i)=>(v+b[i])/2),5.8,55,0);
};
export const thermalView=s=>close(layoutFor(s).thermalScreen.center,4);
export const bathView=s=>{const w=layoutFor(s).well;return close([w.center[0],w.center[1],w.center[2]+w.depth],4.4,60,15);};
export const routingView=s=>{const w=layoutFor(s).well;return close([w.center[0],w.center[1]+14,w.center[2]+w.depth+5],5.7,60,165);};
export const markView=()=>close([570,-222,3],1.95,80);
export const calibrationView=()=>close(G.calibrationScreen.center,4.4,85);
export const rtdCalibrationView=()=>close(G.rtdCalibrationScreen.center,4.4,85);
const ratioScreen=s=>layoutFor(s).ratioCalibrationScreen??G.ratioCalibrationScreen;
const ratioBox=s=>layoutFor(s).ratioCalibrationBox??G.ratioCalibrationBox;
export const ratioCalibrationView=s=>close(ratioScreen(s).center,1.95,85);

function meshStats(object) {
 object.updateWorldMatrix(true,true);
 const inverse=object.matrixWorld.clone().invert(),points=[];
 object.traverse(o=>{
  const a=o.geometry?.attributes.position;if(!a)return;
  const matrix=inverse.clone().multiply(o.matrixWorld);
  for(let i=0;i<a.count;i++)points.push(new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(matrix));
 });
 const b=new THREE.Box3().setFromPoints(points);
 const radii=points.map(p=>Math.hypot(p.x,p.y));
 return {points,min:b.min.toArray(),max:b.max.toArray(),radiusZ:Math.max(...radii),
  radialMin:Math.min(...radii),vertices:points.length};
}
function apertureApothem(stats) {
 const unique=new Map();
 for(const p of stats.points)if(Math.hypot(p.x,p.y)<stats.radialMin+1e-4) {
  const a=(Math.atan2(p.y,p.x)+2*Math.PI)%(2*Math.PI);
  unique.set(a.toFixed(7),{x:p.x,y:p.y,a});
 }
 const p=[...unique.values()].sort((a,b)=>a.a-b.a);let minimum=Infinity;
 for(let i=0;i<p.length;i++) {
  const a=p[i],b=p[(i+1)%p.length],length=Math.hypot(a.x-b.x,a.y-b.y);
  if(length>1e-7)minimum=Math.min(minimum,Math.abs(a.x*b.y-a.y*b.x)/length);
 }
 return minimum;
}
const meshBounds=o=>{const b=new THREE.Box3().setFromObject(o);return {min:b.min.toArray(),max:b.max.toArray()};};
function triangleBounds(o) {
 const g=o.geometry,a=g.attributes.position,index=g.index,triangles=[];
 for(let i=0;i<(index?.count??a.count);i+=3) {
  const vertices=[0,1,2].map(j=>new THREE.Vector3().fromBufferAttribute(a,index?index.getX(i+j):i+j).applyMatrix4(o.matrixWorld));
  const b=new THREE.Box3().setFromPoints(vertices);triangles.push({min:b.min.toArray(),max:b.max.toArray()});
 }
 return triangles;
}

export function makeRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage),L=layoutFor(state);
 const {root,box,cylinder,ring,texture,panel,materials:m}=stage;
 const model=mechanicalModel(state.variant),mechanicalMeshes=new Map();
 function buildPart(id,material,parent=root,position=null) {
  const d=model.parts[id],p=position??d.center;
  const object=d.kind==='box'?box(parent,d.size,p,material):
   d.kind==='knob'?h.dialKnob(parent,p,d.radius):d.kind==='ring'?
   ring(parent,d.inner,d.outer,d.height,p,material,'z'):
   cylinder(parent,d.radius,d.height,p,material,d.axis);
  object.userData.mechanicalName=id;object.userData.mechanicalRole=d.role;
  mechanicalMeshes.set(id,object);return object;
 }
 const read=readDisplay??(()=>meterReading(state));
 const teal=stage.mat('#185c65',.4,.35),cream=stage.mat('#e7e1cc',.12,.65);
 const copper=stage.mat('#ab7447',.7,.3),red=stage.mat('#b4382f',.1,.48);
 const blue=stage.mat('#315fac',.15,.5),water=stage.mat('#64b5c7',.15,.2);
 const nicr=stage.mat('#76519d',.1,.5),cuni=stage.mat('#deded1',.1,.5);
 water.transparent=true;water.opacity=.72;
 const label=(text,size,pos,color='#283b40')=>h.print(root,text,size,pos,color);
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[1000,12,25],[570,294,-6],m.black);
 for(const x of [110,1030])box(root,[22,490,12],[x,15,-29],m.black);
 function enclosure(H,title,color,titleY=H.center[1]+H.size[1]/2-16) {
  h.housing(root,H.size,H.center,color,8);
  const top=H.center[2]+H.size[2]/2;
  box(root,[H.size[0]-6,H.size[1]-6,2],[H.center[0],H.center[1],top+2],cream);
  label(title,[H.size[0]-32,10],[H.center[0],titleY,top+3.15]);
  for(const dx of [-H.size[0]/2+13,H.size[0]/2-13])for(const dy of [-H.size[1]/2+13,H.size[1]/2-13])
   stage.bolt(root,[H.center[0]+dx,H.center[1]+dy,top+3.4],2.2);
  for(let i=0;i<8;i++)box(root,[1,12,3],[H.center[0]+H.size[0]/2+.2,H.center[1]-56+i*16,top-21],m.ink);
 }
 if(state.variant==='module') {
  enclosure(L.housing,'B33  /  PN THERMAL MODULE',teal);
  box(root,[2,318,.5],[572,30,121.3],m.metal);
 } else {
  enclosure(L.source,'CONSTANT CURRENT  /  2 V',teal);
  enclosure(L.bath,'STIRRED THERMAL BATH',copper);
  // Unoccupied faceplate strip: below the input screen, above both knobs.
  // Keeps the title clear of the elevated input cables in measuring views.
  enclosure(L.meter,'RATIOMETRIC COMPENSATOR',teal,-13);
 }
 const displays=[],readoutSurfaces=new Map();
 let paintedReadout=null,renderedReadout=null,renderedView=null;
 const visibleCache=new Map();
 function display(id,spec,draw) {
  const [x,y,z]=spec.center,[w,d]=spec.size;
  const backing=box(root,[w+7,d+7,3],[x,y,z+1.5],m.black);
  const tex=texture(1024,Math.round(1024*d/w),()=>{});
  const face=panel(root,[w,d],[x,y,z+3.65],tex);
  if(face)face.castShadow=false;
  // Headless geometry tests have the same backing but no canvas/face texture.
  readoutSurfaces.set(id,{spec,surface:face??backing});
  if(tex)displays.push({tex,draw,key:null});
 }
 function base(c) {
  c.fillStyle='#cbdcca';c.fillRect(0,0,c.canvas.width,c.canvas.height);
  c.fillStyle='#183c35';c.textBaseline='middle';
 }
 function row(c,labelText,value,unit,y,height,footer) {
  const w=c.canvas.width;
  c.textAlign='left';c.font=`600 ${Math.min(height*.18,w*.055)}px sans-serif`;
  c.fillText(labelText,w*.04,y+height*.15,w*.91);
  c.font=`600 ${height*.48}px monospace`;c.textAlign='right';
  c.fillText(value,w*.77,y+height*.52,w*.72);
  c.font=`${Math.min(height*.25,w*.075)}px sans-serif`;c.fillText(unit,w*.96,y+height*.56);
  c.textAlign='left';c.font=`${Math.min(height*.15,w*.031)}px sans-serif`;
  c.fillText(footer,w*.04,y+height*.87,w*.92);
 }
 if(L.sourceScreen)display('source',L.sourceScreen,(c,r)=>{
  base(c);row(c,'I SUM  /  FORCE CURRENT',r.currentMA.toFixed(3),'mA',0,c.canvas.height,
   `SET ${r.setMA.toFixed(3)} mA   |   ${r.regulation}   |   RES 0.001 mA`);
 });
 display('thermal',L.thermalScreen,(c,r)=>{
  base(c);row(c,'BATH IND  /  2W  /  '+r.bathMode,r.bathC.toFixed(2),'°C',0,c.canvas.height,
   `SET IND ${r.setC.toFixed(1)} °C   |   RES 0.01 °C`);
 });
 display('meter',L.meterScreen,(c,r)=>{
  base(c);const n=state.variant==='module'?4:3,H=c.canvas.height/n;
  drawCompensator(c,r,H,row);
  row(c,'T IND  /  Pt100 BESIDE D1',r.probeC.toFixed(2),'°C',2*H,H,'2-WIRE / Cu LOOP   |   RES 0.01 °C');
  if(n===4)row(c,'I SUM  /  FORCE CURRENT',r.currentMA.toFixed(3),'mA',3*H,H,`SET ${r.setMA.toFixed(3)} mA   |   ${r.regulation}   |   RES 0.001 mA`);
  c.strokeStyle='#6a8d7a';c.lineWidth=2;
  for(let i=1;i<n;i++){c.beginPath();c.moveTo(20,i*H);c.lineTo(c.canvas.width-20,i*H);c.stroke();}
 });
 // Factory calibration plaque: fixed rounded resistance readings, not a solve
 // display. The NTC is an external parallel branch, separate from D1.
 box(root,G.calibrationBox.size,G.calibrationBox.center,cream);
 label('NTC  ||  D1   /   2k2 B3950',[156,8],[160,-132,3.15]);
 display('calibration',G.calibrationScreen,(c,r)=>{
  base(c);const H=c.canvas.height/3;
  for(const [n,C,key] of [[0,35,'r35Ohm'],[1,40,'r40Ohm'],[2,45,'r45Ohm']])
   row(c,`R NTC  /  ${C.toFixed(2)} °C`,r[key].toFixed(0),'Ω',n*H,H,
    '0.600 V');
 });
 box(root,G.rtdCalibrationBox.size,G.rtdCalibrationBox.center,cream);
 label(`Pt100 2W / Cu LOOP ${RTD.lead20Ohm.toFixed(3)} Ω @20°C`,[156,8],[980,-132,3.15]);
 display('rtdCalibration',G.rtdCalibrationScreen,(c,r)=>{
  base(c);const H=c.canvas.height/3;
  for(const [n,C,key] of [[0,35,'ind35C'],[1,40,'ind40C'],[2,45,'ind45C']])
   row(c,`APPLIED: ${C.toFixed(2)} °C`,r[key].toFixed(2),'°C',n*H,H,
    '');
 });
 // Printed circuit and independently calibrated input standard. This is raw
 // component calibration/topology, not a voltage inversion or lab recipe.
 const ratioBase=ratioBox(state);
 box(root,ratioBase.size,ratioBase.center,cream).userData.mechanicalName='ratio-certificate-base';
 display('ratioCalibration',ratioScreen(state),(c,r)=>{
  base(c);const w=c.canvas.width,H=c.canvas.height;
  c.textAlign='center';c.font=`600 ${H*.155}px sans-serif`;
  c.fillText('R−: W — −E−',w/2,H*.085,w*.98);
  c.font=`${H*.155}px monospace`;
  const left=w*.09,span=w*.89;
  c.textAlign='left';c.fillText('DIAL ‰',w*.008,H*.255);
  c.fillText('R− kΩ',w*.008,H*.425);
  r.trackRMinusOhm.forEach((R,n)=>{
   const x=left+(n+.5)*span/11;c.textAlign='center';
   c.fillText(String(-1000+200*n),x,H*.255,span/11*.95);
   c.fillText((R/1000).toFixed(5),x,H*.425,span/11*.95);
  });
  c.font=`600 ${H*.155}px sans-serif`;
  c.fillText('+E+ ─ (Rt−R−) ─ W ─ R− ─ −E−    W ─ RL ─ COMMON    ADC REF = (E+ + E−)/2',w/2,H*.595,w*.98);
  c.fillText(`Rt ${(r.trackOhm/1000).toFixed(3)} kΩ  RL ${(r.loadOhm/1000).toFixed(4)} kΩ  R− ±0.01Ω  Rt/RL ±0.01%  RAILS 20ppm`,w/2,H*.765,w*.98);
  c.fillText(`DETECTOR: SELECTED − W   SHORT: 0 V   STD: ${r.standardMV.toFixed(3)} ±0.005 mV`,w/2,H*.915,w*.98);
 });
 // Reference-only read facade. Full meterReading stays inside drawing. Each
 // accessor is a read-only view of the LAST RENDERED pixels, not a fresh sample.
 const nativeWindows={
  source:{screen:L.sourceScreen?'source':'meter',rows:L.sourceScreen?1:4,
   first:L.sourceScreen?0:3,count:1,keys:['currentMA','setMA','regulation']},
  thermal:{screen:'thermal',rows:1,first:0,count:1,
   keys:['bathC','setC','bathMode']},
  meter:{screen:'meter',rows:state.variant==='module'?4:3,first:0,count:3,
   keys:[...voltageKeys,'probeC']},
  calibration:{screen:'calibration',rows:3,first:0,count:3,
   keys:['r35Ohm','r40Ohm','r45Ohm']},
  rtdCalibration:{screen:'rtdCalibration',rows:3,first:0,count:3,
   keys:['ind35C','ind40C','ind45C']},
  ratioCalibration:{screen:'ratioCalibration',rows:1,first:0,count:1,
   keys:['trackOhm','loadOhm','standardMV','trackRMinusOhm']}
 };
 function nativeWindowVisible(id) {
  if(!renderedView||!renderedReadout)return false;
  const window=nativeWindows[id],{spec,surface}=readoutSurfaces.get(window.screen);
  const camera=cameraFor(renderedView),[x,y,z]=spec.center,[w,d]=spec.size;
  if(camera.position.z<=z+3.65)return false;
  const projected=(u,v)=>{
   const p=new THREE.Vector3(x+(u-.5)*w,y+(.5-v)*d,z+3.65).project(camera);
   return {x:(p.x+1)/2,y:(1-p.y)/2,z:p.z};
  };
  const inside=p=>p.z>=-1&&p.z<=1&&p.x>=0&&p.x<=1&&p.y>=0&&p.y<=1;
  const pixelDistance=(a,b)=>Math.hypot((a.x-b.x)*renderSize[0],(a.y-b.y)*renderSize[1]);
  const ray=new THREE.Raycaster();
  const unobscured=p=>{
   if(!inside(p))return false;
   ray.setFromCamera(new THREE.Vector2(2*p.x-1,1-2*p.y),camera);
   const first=ray.intersectObject(root,true).find(hit=>{
    for(let o=hit.object;o;o=o.parent)if(!o.visible||o.userData.ignoreRay)return false;
    return true;
   });
   return first?.object===surface;
  };
  for(let row=window.first;row<window.first+window.count;row++) {
   // Include headers, units and footers, not merely the large numeric centre.
   for(const u of [.035,.97])for(const v of [.035,.965])
    if(!inside(projected(u,(row+v)/window.rows)))return false;
   const fontMM=Math.min(d/window.rows*.15,w*.031),v=(row+.87)/window.rows;
   if(pixelDistance(projected(.5,v-fontMM/(2*d)),projected(.5,v+fontMM/(2*d)))<12)return false;
   // Actual surface raycasts over the native label/digit/footer region reject
   // cropped or obstructed readouts; no invisible hit area is substituted.
   for(const u of [.04,.155,.27,.385,.5,.615,.73,.845,.96])
    for(const f of [.06,.15,.28,.52,.76,.87,.95])
     if(!unobscured(projected(u,(row+f)/window.rows)))return false;
  }
  if(window.screen==='meter'&&window.first<=1&&window.first+window.count>1) {
   // The residual row has 41 native positions, not a hidden numeric reading.
   // Require every LED centre to be on-screen/unobstructed and well separated.
   const v=(1+.44)/window.rows;
   for(let d=0;d<=40;d++) {
    const p=projected(.065+d*.87/40,v);
    if(!unobscured(p))return false;
    if(d<40&&pixelDistance(p,projected(.065+(d+1)*.87/40,v))<8)return false;
   }
  }
  if(window.screen==='ratioCalibration') {
   // Every raw shaft/resistance calibration cell must actually be rendered.
   // Do not expose an unrendered table through the reference-only facade.
   for(let n=0;n<=10;n++)for(const v of [.255,.425])
    if(!unobscured(projected(.09+(n+.5)*.89/11,v)))return false;
  }
  return true;
 }
 function readWindow(id) {
  if(!visibleCache.has(id))visibleCache.set(id,nativeWindowVisible(id));
  if(!visibleCache.get(id))return null;
  return Object.freeze(Object.fromEntries(nativeWindows[id].keys.map(key=>[key,renderedReadout[key]])));
 }
 const readings=Object.freeze({source:()=>readWindow('source'),
  thermal:()=>readWindow('thermal'),meter:()=>readWindow('meter'),
  calibration:()=>readWindow('calibration'),rtdCalibration:()=>readWindow('rtdCalibration'),
  ratioCalibration:()=>readWindow('ratioCalibration')});

 const dial=texture(512,512,c=>{
  c.clearRect(0,0,512,512);c.strokeStyle='#273e43';
  for(let i=0;i<50;i++) {
   const a=2*Math.PI*i/50,major=i%5===0,r=major?183:200;
   c.lineWidth=major?4:2;c.beginPath();c.moveTo(256+r*Math.sin(a),256+r*Math.cos(a));
   c.lineTo(256+220*Math.sin(a),256+220*Math.cos(a));c.stroke();
  }
 });
 const knobs={};
 for(const id of ['temperature','current','reference','sensitivity','input']) {
  const p=L.controls[id],faceZ=p[2]-8+3;
  const d=panel(root,[65,65],[p[0],p[1],faceZ+.15],dial);
  if(d){d.material.transparent=true;d.castShadow=false;}
  buildPart(id+'-collar',m.metal);
  knobs[id]=buildPart(id,m.black);stage.register(id,knobs[id],['turn']);
  if(id==='current'&&state.variant==='module') {
   void 0;
   void 0;
  } else if(id==='current'||id==='temperature')void 0;
  else {
   const width=state.variant==='bench'?66:60;
   label(id==='reference'?'DIAL / ‰':id==='input'?'D1 · SHORT · STD':'FS / ‰',
    [width,7],[p[0],p[1]-34,faceZ+.2]);
   void 0;
  }
 }
 const P=L.controls.power;
 // The switch cap retracts into an actual annular bezel, not a solid disk.
 buildPart('power-bezel',m.metal);
 const power=buildPart('power',red);stage.register('power',power,['press']);
 void 0;
 const lamp=stage.mat('#31463b',.1,.4);
 cylinder(root,3,1.5,[P[0]+17,P[1],P[2]-3.8],lamp);
 void 0;

 // Open, physically hollow vessel; the liquid volume fixes its depth.
 const [wx,wy,wz]=L.well.center,R=L.well.radius,D=L.well.depth;
 const fill=liquidDepth(state.variant);
 buildPart('well-floor',m.metal);
 buildPart('well-wall',m.metal);
 buildPart('well-rim',copper);
 // Only the liquid/air interface is exposed; the opaque vessel encloses the sides.
 // A closed transparent cylinder would duplicate the metal floor surface.
 const liquid=stage.mesh(root,new THREE.CircleGeometry(R,96),water,[wx,wy,wz+2+fill]);
 liquid.castShadow=false;liquid.receiveShadow=false;water.depthWrite=false;
 label(`${L.thermal.volumeML} mL  /  ${L.thermal.heaterW} W`,[142,8],[wx,wy-R-18,wz+.3]);
 void 0;
 for(const name of ['diode','sensor'])buildPart('support-post-'+name,m.steel);
 buildPart('probe-crossbar',m.black);
 const sheaths=[];
 for(const [dx,color,name] of [[-14,red,'D1'],[14,blue,'Pt100']]) {
  buildPart('probe-clamp-'+(name==='D1'?'diode':'sensor'),m.black);
  sheaths.push(buildPart(name==='D1'?'diode-sheath':'sensor-sheath',m.steel));
  cylinder(root,6,17,[wx+dx,wy,wz+D+29],color);
  label(name,[26,7],[wx+dx,wy+18,wz+D+21.65],'#e8eeea');
 }
 const ntcGlass=stage.mat('#a85b32',.2,.32),ntcWire=stage.mat('#8b8b42',.1,.5);
 buildPart('ntc-body',ntcGlass);
 for(const suffix of ['left','right']) {
  buildPart('ntc-link-'+suffix,m.metal);buildPart('ntc-pin-'+suffix,m.metal);
 }
 // Tag every fixed RTD conductor for actual-mesh support/clamp checks.
 // Electrical endpoint joints are intentional; support intersections are not.
 const markLead=(id,o)=>{o.userData.mechanicalName=id;o.userData.mechanicalRole='rtd-lead';return o;};
 const rtdCable=(id,points,colour,radius)=>markLead(id,h.cable(root,points,colour,radius));
 const coilEnds={},bathWire=stage.mat('#287b85',.1,.5),C=M.rtdCoil;
 for(const [name,side] of [['bath',-1],['probe',1]]) {
  const cx=wx+side*C.offsetX,cy=wy+C.offsetY,phase=side>0?Math.PI:0;
  const colour=name==='probe'?blue:bathWire;
  buildPart('rtd-former-'+name,cream);
  buildPart('rtd-input-'+name,colour);buildPart('rtd-output-'+name,colour);
  class Helix extends THREE.Curve {
   getPoint(t,out=new THREE.Vector3()) {
    const angle=phase+2*Math.PI*C.turns*t;
    return out.set(C.radius*Math.cos(angle),C.radius*Math.sin(angle),C.rise*t);
   }
  }
  markLead('rtd-helix-'+name,stage.mesh(root,
   new THREE.TubeGeometry(new Helix(),C.turns*64,C.wireRadius,8,false),colour,[cx,cy,wz+C.bottom]));
  const startX=wx+side*(C.offsetX-C.radius),inX=wx+side*(C.offsetX-C.radius-C.inputOffset);
  const bottom=wz+C.bottom,endZ=bottom+C.rise,outY=cy+C.outputOffsetY,inY=cy+C.inputOffsetY;
  rtdCable('rtd-input-link-'+name,[[inX,inY,bottom],[(inX+startX)/2,(inY+cy)/2,bottom],
   [startX,cy,bottom]],colour,C.wireRadius);
  rtdCable('rtd-output-link-'+name,[[startX,cy,endZ],[startX,(cy+outY)/2,endZ],
   [startX,outY,endZ]],colour,C.wireRadius);
  coilEnds[name]={input:[inX,inY,wz+D+C.aboveRim],output:[startX,outY,wz+D+C.aboveRim]};
 }
 const stirrer=new THREE.Group();stirrer.position.set(...model.parts.stirrer.center);root.add(stirrer);
 buildPart('stirrer',m.white,stirrer,[0,0,0]);mechanicalMeshes.set('stirrer',stirrer);
 const junctionTop=[wx-14,wy,wz+D+37.5],sensorTop=[wx+14,wy,wz+D+37.5];
 // The probe and the controller's bath RTD both have an immersed lead extension.
 rtdCable('rtd-probe-input-pigtail',[sensorTop,[wx+14,wy+12,wz+D+40],coilEnds.probe.input],blue,.6);
 for(const [labelText,dy,end] of [['B RTD',40,coilEnds.bath.input],['B INPUT',20,coilEnds.bath.output]]) {
  const pos=[wx-L.well.radius-16,wy+dy,wz];
  const plug=h.terminal(root,pos,bathWire);
  label(labelText,[30,6],[pos[0],pos[1]-14,pos[2]+.35]);
  rtdCable('rtd-bath-'+labelText,[plug,[pos[0]-3,pos[1]+4,wz+D+35],end],bathWire,.6);
 }
 // Two real branch leads connect the immersed NTC to D1's force nodes.
 for(const sign of [-1,1]) {
  const N=M.bypass,start=[wx+sign*N.pinOffset,wy+N.offsetY,wz+D+N.pinAboveRim];
  h.cable(root,[start,[start[0],start[1]-4,start[2]+9],
   [junctionTop[0]+sign*3,wy-7,junctionTop[2]+3],
   [junctionTop[0]+sign*3,wy,junctionTop[2]]],ntcWire,.35);
 }
 function port(pos,color,text) {
  const p=h.terminal(root,pos,color);
  const rearSource=state.variant==='bench'&&pos[0]<400;
  label(text,[42,7],[pos[0]-(rearSource?32:0),pos[1]-(rearSource?0:16),pos[2]+.35]);return p;
 }
 if(state.variant==='bench') {
  const fp=port([215,137,101],red,'FORCE +'),fn=port([305,137,101],m.black,'FORCE −');
  h.cable(root,[fp,[213,190,119],[380,213,96],[414,202,170],[485,183,219],
   [junctionTop[0]-3,junctionTop[1],junctionTop[2]]],red,1.5);
  h.cable(root,[fn,[313,192,122],[392,224,109],[426,211,177],[501,197,228],
   [junctionTop[0]+3,junctionTop[1],junctionTop[2]]],m.rubber,1.5);
  // Rear connections leave the compensated display and both controls unobstructed.
  const sp=port([800,140,113],nicr,'NiCr +'),sn=port([860,140,113],cuni,'CuNi −');
  const pt=port([920,140,113],blue,'Pt100');
  h.cable(root,[sp,[800,174,139],[741,200,167],[665,200,218],
   [junctionTop[0]-1.5,junctionTop[1]-3,junctionTop[2]]],nicr,1.1);
  h.cable(root,[sn,[857,186,139],[746,216,178],[675,214,232],
   [junctionTop[0]+1.5,junctionTop[1]-3,junctionTop[2]]],cuni,1.1);
  rtdCable('rtd-meter-pigtail',[pt,[916,200,145],[770,235,173],[649,223,225],coilEnds.probe.output],blue,2.2);
 } else {
  const d=port([523,148,121],nicr,'D1 / 4W'),p=port([523,90,121],blue,'Pt100');
  h.cable(root,[junctionTop,[425,165,205],[482,180,183],d],nicr,2.4);
  rtdCable('rtd-meter-pigtail',[coilEnds.probe.output,[463,115,184],[492,105,161],p],blue,2.2);
  for(let i=0;i<10;i++)box(root,[24,182,3],[906,24,29+i*7],m.black);
  void 0;
 }
 // Permanent plate: operating point, resolutions and conductor specification.
 // No worked compensation, procedural instruction or target value is printed.
 box(root,[640,80,3],[570,-222,1.5],cream);
 for(const x of [262,878])stage.bolt(root,[x,-222,3.5],2.1);
 void 0;
 label('I* (D1) = 1.000 mA    T* (Pt100 ELEMENT) = 40.00 °C',[586,11],[570,-211,3.3]);
 void 0;
 label('FORCE: Cu/Cu    SENSE: NiCr(+)/CuNi(-)  [TYPE E]',[570,9],[570,-249,3.1]);
 function setPose(id,value) {
  const p=model.parts[id],o=mechanicalMeshes.get(id),motion=p.motion;
  if(motion.type==='translation')o.position.set(...p.center.map((v,i)=>v+motion.axis[i]*value));
  else {
   const angle=motion.angleOffset+motion.angleScale*value;
   if(id==='stirrer')o.rotation.z=angle;else h.spin(o,angle);
  }
 }
 function poseError(id,value) {
  const p=model.parts[id],o=mechanicalMeshes.get(id),motion=p.motion;
  o.updateWorldMatrix(true,true);
  const center=new THREE.Vector3(...p.center),q=new THREE.Quaternion();
  if(motion.type==='translation')center.addScaledVector(new THREE.Vector3(...motion.axis),value);
  else q.setFromAxisAngle(new THREE.Vector3(0,0,1),motion.angleOffset+motion.angleScale*value);
  const position=o.getWorldPosition(new THREE.Vector3()),rotation=o.getWorldQuaternion(new THREE.Quaternion());
  return position.distanceTo(center)+Math.hypot(p.sweepRadius,p.low,p.high)*rotation.angleTo(q);
 }
 let maxPenetration=0,stirrerClearance=Infinity,maxPoseError=0;
 function sync() {
  for(const id of ['temperature','current','reference','sensitivity','input']) {
   setPose(id,state.winding[id]);
   maxPoseError=Math.max(maxPoseError,poseError(id,state.winding[id]));
   const faceZ=L.controls[id][2]-5;
   const collarTop=faceZ+1.3;
   maxPenetration=Math.max(maxPenetration,collarTop-(knobs[id].position.z-3.5),0);
  }
  const stirPhase=(state.t*M.stirrer.angularSpeed)%(2*Math.PI),stroke=state.power?M.button.travel:0;
  setPose('stirrer',stirPhase);setPose('power',stroke);
  maxPoseError=Math.max(maxPoseError,poseError('stirrer',stirPhase),poseError('power',stroke));
  const tipZ=Math.min(...sheaths.map(p=>new THREE.Box3().setFromObject(p).min.z));
  stirrerClearance=tipZ-new THREE.Box3().setFromObject(stirrer).max.z;
  maxPenetration=Math.max(maxPenetration,-stirrerClearance,0);
  lamp.color.set(state.power?'#59c67d':'#31463b');lamp.emissive.set(state.power?'#154626':'#000000');
  const r={...read(),...G.bypass.calibration,...RTD_CAL,...DIVIDER_CAL},key=JSON.stringify(r);
  for(const d of displays)if(d.key!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.key=key;}
  paintedReadout=Object.freeze({...r});
 }
 function mechanicalEvidence() {
  root.updateWorldMatrix(true,true);
  const parts={},movingMeshes=new Set(),fixed=[],poseChecks=[];
  const known=new Map([...mechanicalMeshes].map(([id,o])=>[o,id]));
  let meshErrorMM=0,vertices=0;
  for(const [id,o] of mechanicalMeshes) {
   const p=model.parts[id],s=meshStats(o),base=o.getWorldPosition(new THREE.Vector3()).toArray();
   if(id==='power')base[2]+=state.power?M.button.travel:0;
   const r=p.kind==='box'?Math.hypot(p.size[0],p.size[1])/2:
    p.kind==='knob'?M.knob.radius+M.knob.ridgeRadial/2:p.kind==='ring'?p.outer:p.radius;
   const expected=p.kind==='box'?{min:p.size.map(v=>-v/2),max:p.size.map(v=>v/2)}:
    p.kind==='knob'?{min:[-r,-r,p.low],max:[r,r,p.high]}:
    p.axis==='x'?{min:[-p.height/2,-r,-r],max:[p.height/2,r,r]}:
    {min:[-r,-r,-p.height/2],max:[r,r,p.height/2]};
   meshErrorMM=Math.max(meshErrorMM,...[0,1,2].flatMap(i=>[
    Math.abs(s.min[i]-expected.min[i]),Math.abs(s.max[i]-expected.max[i]),Math.abs(base[i]-p.center[i])]));
   if(p.kind==='knob')meshErrorMM=Math.max(meshErrorMM,Math.abs(s.radiusZ-p.sweepRadius));
   if(p.kind==='ring')meshErrorMM=Math.max(meshErrorMM,Math.abs(s.radialMin-p.inner));
   const diagonal=p.kind==='box'?Math.hypot(...p.size)/2:Math.hypot(r,p.height/2);
   if(!p.motion)meshErrorMM=Math.max(meshErrorMM,diagonal*
    o.getWorldQuaternion(new THREE.Quaternion()).angleTo(new THREE.Quaternion()));
   parts[id]={...s,baseCenter:base};vertices+=s.vertices;
   if(p.motion) {
    o.traverse(c=>{if(c.isMesh)movingMeshes.add(c);});
    const position=o.position.clone(),quaternion=o.quaternion.clone(),range=p.motion.max-p.motion.min;
    const divisions=p.motion.type==='translation'?8:Math.ceil(range/(p.motion.unit==='turn'?.25:Math.PI/2));
    let error=0;
    for(let i=0;i<=divisions;i++) {
     const q=p.motion.min+range*i/divisions;
     setPose(id,q);error=Math.max(error,poseError(id,q));
    }
    poseChecks.push({part:id,poses:divisions+1,extremes:[p.motion.min,p.motion.max],max_error_mm:error});
    meshErrorMM=Math.max(meshErrorMM,error);
    o.position.copy(position);o.quaternion.copy(quaternion);o.updateWorldMatrix(true,true);
   }
  }
  root.updateWorldMatrix(true,true);
  root.traverse(o=>{
   if(!o.isMesh||movingMeshes.has(o)||o===liquid)return;
   for(let p=o;p;p=p.parent)if(p.userData.ignoreRay)return;
   const id=known.get(o),shape=id?model.parts[id]:null;
   const data={name:id??o.userData.mechanicalName??`${o.geometry.type}[${fixed.length}]`,
    role:shape?.role??o.userData.mechanicalRole,bounds:meshBounds(o)};
   if(shape?.kind==='ring')data.annulus={center:o.getWorldPosition(new THREE.Vector3()).toArray(),
    innerApothem:apertureApothem(parts[id]),outerRadius:parts[id].radiusZ};
   if(o.geometry.type==='TubeGeometry')data.triangles=triangleBounds(o);
   if(!id)vertices+=o.geometry.attributes.position.count;
   fixed.push(data);
  });
  return {parts,fixed,meshErrorMM,vertices,poseChecks};
 }
 const baseRender=stage.render;
 sync();
 const certificate=certifyMechanics(state.variant,mechanicalEvidence());
 function physicsReport() {
  const error=Math.max(certificate.max_mesh_geometry_error_mm,maxPoseError);
  return {...certificate,max_mesh_geometry_error_mm:error,
   release_pass:certificate.release_pass&&error<M.releaseMM};
 }
 return {...stage,readings,render(view){
  sync();baseRender(view);
  renderedView=structuredClone(view);renderedReadout=paintedReadout;visibleCache.clear();
 },physicsReport,audit(){return {
  physicsReport:physicsReport(),
  max_recorded_penetration:Math.max(maxPenetration,certificate.max_signed_overlap_magnitude_mm),
  clearance:controlClearance(state.variant),
  liquid_depth_mm:fill,vessel_depth_mm:D,stirrer_to_probe_mm:stirrerClearance,
  scope:'Full continuous control travel and stirrer rotation, with mesh dimension/pose checks and all fixed rigid meshes. See physicsReport.'
 };}};
}
