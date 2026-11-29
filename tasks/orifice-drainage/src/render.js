import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,MECH,layout,buttonCenters,receiverSolids} from './geometry.js';
import {makeApertureRenderer} from './aperture-render.js';
import {nativePresentation} from './native-readings.js';
import {nativePanels} from './native-visibility.js';

const pose=(target,zoom,vertical=70,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
const platePos=s=>s.variant==='bench'?[171,-132,1.2]:[337,-126,24.8];
export const meterView=s=>pose(layout(s.variant).screen,4.3,76);
export const controlView=s=>pose([layout(s.variant).console.center[0],-132,layout(s.variant).screen[2]],3.2,70);
export const calibrationView=s=>pose(platePos(s),4.3,76);
export const jetView=s=>pose([layout(s.variant).nozzle[0]+190,163,170],2,18,2);
export const levelView=s=>{const L=layout(s.variant);return pose([L.tank[0]-30,L.tank[1]-57,L.nozzle[2]+160],2.15,9);};

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}), h=hardware(stage);
 const {root,materials:m,box,cylinder,ring,mesh,panel:rawPanel,texture}=stage;
 const native=nativePanels(stage,()=>state.action_index,renderSize);
 let presented=nativePresentation(read());
 // Printed scales are thin decals, not shadow-casting structural sheets.
 const panel=(...args)=>{
  const face=rawPanel(...args);
  if(face){face.castShadow=false;face.receiveShadow=false;face.material.polygonOffset=true;face.material.polygonOffsetFactor=-2;face.material.polygonOffsetUnits=-2;}
  return face;
 };
 const L=layout(state.variant), C=G.collector, module=state.variant==='module';
 const diameterMm=state.aperture?.diameterMm??L.holeMm;
 const teal=stage.mat(module?'#146b70':'#26475d',.42,.36),cream=stage.mat('#efe9d8',.1,.62);
 const brass=stage.mat('#b7944e',.7,.3),red=stage.mat('#af493a',.2,.5);
 const glass=stage.mat('#d4eced',.05,.19);glass.transparent=true;glass.opacity=.16;glass.depthWrite=false;
 const water=stage.mat('#169cc7',.08,.22);water.transparent=true;water.opacity=.36;water.depthWrite=false;
 const surface=stage.mat('#50c6dd',.18,.18);surface.transparent=true;surface.opacity=.72;
 const jetMat=stage.mat('#1686bd',.12,.18);
 const label=(text,size,pos,color='#253e47',axis='z')=>h.print(root,text,size,pos,color,axis);
 box(root,[1230,655,18],[610,15,-34],m.bench);
 if(module)h.housing(root,L.base.size,L.base.center,teal,10);
 else {box(root,L.base.size,L.base.center,cream);for(const y of [-250,280])box(root,[1080,10,12],[580,y,-4],teal);}
 

 // Vented, constant-section reservoir. Water level is measured from the hole centre.
 const [tx,ty]=L.tank, floor=L.nozzle[2]-25, top=L.nozzle[2]+L.headMaxMm+18;
 const tw=module?86:108,td=module?86:108;
 if(module) {
  const pedestalTop=floor-10,bedTop=24;
  box(root,[112,126,pedestalTop-bedTop],[tx,ty,(pedestalTop+bedTop)/2],teal);
  label('CYLINDER  /  MODULE',[101,15],[tx,ty-63.8,150],'#e5eeee','y');
 } else for(const dx of [-43,43])for(const dy of [-43,43])cylinder(root,5,floor-10,[tx+dx,ty+dy,(floor-10)/2],m.metal);
 box(root,[tw+12,td+12,10],[tx,ty,floor-5],m.metal);
 if(module) {
  // A narrow gap at the hole is covered by the drilled flange, not by glass.
  const makeWall=(bottom,upper,cut=false)=>{
   if(upper<=bottom)return;
   const angle=Math.asin(L.holeMm/(2*43));
   const geo=new THREE.CylinderGeometry(43,43,upper-bottom,80,1,true,cut?Math.PI/2+angle:0,cut?2*Math.PI-2*angle:2*Math.PI);
   geo.rotateX(Math.PI/2);const wall=mesh(root,geo,glass,[tx,ty,(bottom+upper)/2]);wall.castShadow=false;
  };
  makeWall(floor,L.nozzle[2]-L.holeMm/2);makeWall(L.nozzle[2]+L.holeMm/2,top);
  makeWall(L.nozzle[2]-L.holeMm/2,L.nozzle[2]+L.holeMm/2,true);
  ring(root,40,46,5,[tx,ty,top],m.metal,'z');
  for(const y of [-44,44])cylinder(root,2.5,top-floor,[tx,ty+y,(top+floor)/2],m.metal);
 } else {
  for(const y of [-52,52]){const o=box(root,[108,4,top-floor],[tx,ty+y,(top+floor)/2],glass);o.castShadow=false;}
  box(root,[4,100,top-floor],[tx-52,ty,(top+floor)/2],glass);
  // Side wall is physically perforated at the outlet.
  const sh=new THREE.Shape();sh.moveTo(-50,floor);sh.lineTo(50,floor);sh.lineTo(50,top);sh.lineTo(-50,top);sh.closePath();
  const hole=new THREE.Path();hole.absarc(0,L.nozzle[2],diameterMm/2,0,2*Math.PI,true);sh.holes.push(hole);
  const geo=new THREE.ExtrudeGeometry(sh,{depth:4,bevelEnabled:false,curveSegments:32});geo.translate(0,0,-2);
  const wall=mesh(root,geo,glass,[tx+52,ty,0]);wall.rotation.set(Math.PI/2,Math.PI/2,0);wall.castShadow=false;
  for(const dx of [-54,54])for(const dy of [-54,54])box(root,[3,3,top-floor],[tx+dx,ty+dy,(top+floor)/2],m.metal);
  for(const y of [-53,53])box(root,[112,5,5],[tx,ty+y,top],m.metal);
  for(const x of [-53,53])box(root,[5,112,5],[tx+x,ty,top],m.metal);
 }
 const waterBody=module?cylinder(root,40,1,[tx,ty,floor],water):box(root,[100,100,1],[tx,ty,floor],water);
 waterBody.castShadow=false;
 const fluidFace=(parent,size,pos)=>MECH.surfaceThicknessMm>0?box(parent,[...size,MECH.surfaceThicknessMm],pos,surface):mesh(parent,new THREE.PlaneGeometry(...size),surface,pos);
 const waterTop=module?mesh(root,new THREE.CircleGeometry(40,80),surface,[tx,ty,0]):fluidFace(root,[100,100],[tx,ty,0]);
 waterTop.castShadow=false;
 const ruler=texture(160,2048,c=>{
  c.fillStyle='#f8f4e7';c.fillRect(0,0,160,2048);c.fillStyle='#233c48';c.strokeStyle='#233c48';
  c.textAlign='left';c.textBaseline='middle';c.font='48px sans-serif';
  for(let mm=0;mm<=L.headMaxMm;mm+=2) {
   const y=2048-mm/L.headMaxMm*2048,major=mm%20===0;
   c.lineWidth=major?4:2;c.beginPath();c.moveTo(major?75:110,y);c.lineTo(159,y);c.stroke();
   if(major&&mm>0&&mm<L.headMaxMm)c.fillText(String(mm),3,y);
  }
 });
 panel(root,[25,L.headMaxMm],[tx-29,ty-(module?44:56),L.nozzle[2]+L.headMaxMm/2],ruler,'y');
 label('h / mm',[39,11],[tx-29,ty-57,top+4],'#243b43','y');
 
 const apertureHardware=state.aperture?makeApertureRenderer(stage,state,native,presented.masterCertificate):null;
 if(!apertureHardware)ring(root,L.holeMm/2,12,10,[L.nozzle[0]-5,ty,L.nozzle[2]],brass,'x');
 const blade=box(root,[1.2,diameterMm+5,diameterMm+9],[L.nozzle[0]+(apertureHardware?-3:.7),ty,L.nozzle[2]],m.steel);
 h.cable(root,[[L.gate[0],L.gate[1]+4,L.gate[2]],[L.gate[0],ty+(apertureHardware?28:0),L.gate[2]],apertureHardware?[L.nozzle[0]-3,ty+16,L.nozzle[2]+13]:[L.nozzle[0]+5,ty,L.nozzle[2]+20]],m.metal,3);
 const gate=stage.knob(root,L.gate,MECH.knobRadius,'y');stage.register('gate',gate,['turn']);
 box(root,[108,2,24],[L.gate[0],L.gate[1]+1,L.gate[2]-32],cream);
 box(root,[6,6,35],[L.gate[0],L.gate[1]+MECH.gateSupportOffsetY,L.gate[2]-16],m.metal);
 
 
 box(root,[38,32,28],[tx-78,ty,70],teal);
 const pumpFoot=module?24:0;
 box(root,[30,25,56-pumpFoot],[tx-78,ty,(56+pumpFoot)/2],m.metal);
 h.cable(root,[[tx-78,ty,83],[tx-78,ty,top+10],[tx,ty,top+14],[tx,ty,top-8]],m.metal,3.2);
 box(root,[25,20,24],[tx-20,ty-42,floor-26],teal);
 h.cable(root,[[tx-20,ty-52,floor-26],[tx-35,-42,28],[L.console.center[0]-80,-32,28],[L.console.center[0]-80,-36,L.screen[2]-12]],m.rubber,1.8);

 // A real graduated backboard, behind (not in) the free jet.
 const boardCenter=[L.nozzle[0]+285,166,196];
 box(root,[612,6,236],boardCenter,teal);
 const grid=texture(1530,590,c=>{
  c.fillStyle=module?'#dae7df':'#e7e9e2';c.fillRect(0,0,1530,590);
  for(let mm=0;mm<=600;mm+=10){const x=(21+mm)*2.5;c.strokeStyle=mm%50?'#c5d1cc':'#9facaa';c.lineWidth=1;c.beginPath();c.moveTo(x,0);c.lineTo(x,590);c.stroke();if(mm%50===0){c.fillStyle='#475e62';c.font='24px sans-serif';c.fillText(String(mm),x+3,28);}}
  for(let z=100;z<=300;z+=10){const y=(314-z)*2.5;c.strokeStyle=z===C.rimZ?'#b45239':'#c5d1cc';c.beginPath();c.moveTo(0,y);c.lineTo(1530,y);c.stroke();}
  const y=(314-C.rimZ)*2.5;c.strokeStyle='#bd6049';c.lineWidth=3;c.beginPath();c.moveTo(0,y);c.lineTo(1530,y);c.stroke();
  c.fillStyle='#40575d';c.font='25px sans-serif';c.fillText('HORIZONTAL DISTANCE FROM ORIFICE / mm',330,57);
 });
 panel(root,[612,236],[boardCenter[0],162.8,196],grid,'y');
 for(const x of [L.nozzle[0]+10,L.nozzle[0]+560])box(root,[9,15,80],[x,170,40],m.metal);

 // Receiver and load cell travel together on a bounded, engraved carriage.
 const railZ=MECH.railZ[state.variant],railLength=G.railMaxMm-G.railMinMm+236;
 for(const y of [ty-54,ty+54])cylinder(root,MECH.railRadius,railLength,[L.nozzle[0]+385,y,railZ],m.steel,'x');
 for(const x of [L.nozzle[0]+60,L.nozzle[0]+710])box(root,[15,145,railZ],[x,ty,railZ/2],teal);
 const carriage=new THREE.Group();root.add(carriage);
 // All translating solid faces come directly from the audited geometry.
 for(const [id,part] of Object.entries(receiverSolids(state.variant,0))) {
  const mat=id==='platform'?teal:id==='floor'||id.startsWith('rim')||id.startsWith('support')?m.metal:glass;
  const body=box(carriage,part.size,[part.center[0]-L.nozzle[0],part.center[1],part.center[2]],mat);
  if(mat===glass)body.castShadow=false;
 }
 for(const x of [-65,65]) {
  cylinder(carriage,10,MECH.loadCellHeight,[x,ty,MECH.loadCellZ],m.metal);
  for(const y of [ty-54,ty+54]) {
   ring(carriage,MECH.bearingInnerRadius,MECH.bearingOuterRadius,MECH.bearingLength,[x,y,railZ],m.metal,'x');
  }
 }
 h.print(carriage,'RECEIVER  /  5 kg × 0.1 g',[174,13],[0,ty-76.2,81],'#254655','y');
 const catchWater=box(carriage,[210,145,1],[0,ty,C.floorZ],water);catchWater.castShadow=false;
 const catchTop=fluidFace(carriage,[210,145],[0,ty,C.floorZ]);catchTop.castShadow=false;
 const drive=stage.knob(root,L.rail,MECH.knobRadius,'y');stage.register('carriage',drive,['turn']);
 if(!module) {
  label('RECEIVER',[58,8],[L.rail[0],L.rail[1]-1,L.rail[2]-27],'#253e47','y');
  
 }
 const rulerTex=texture(1500,80,c=>{
  c.fillStyle='#e8e2c9';c.fillRect(0,0,1500,80);c.strokeStyle='#253e47';c.fillStyle='#253e47';c.font='25px sans-serif';
  for(let mm=170;mm<=600;mm+=5){const x=(mm-170)/430*1500;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%25===0?36:20);c.stroke();if(mm%50===0)c.fillText(String(mm),x+3,65);}
 });
 panel(root,[430,22],[L.nozzle[0]+385,-28,32],rulerTex);
 box(carriage,[2,15,2],[0,-25,35],red);
 h.cable(root,[[L.rail[0],L.rail[1]+6,L.rail[2]],[L.rail[0],module?-40:0,32],[L.nozzle[0]+580,module?-40:0,32]],brass,2.2);

 // Console hardware and display (all readings are the quantized world.read()).
 if(module)for(const dx of [-L.console.size[0]/2+12,L.console.size[0]/2-12])
  for(const dy of [-L.console.size[1]/2+12,L.console.size[1]/2-12])
   cylinder(root,8,32,[L.console.center[0]+dx,L.console.center[1]+dy,40],m.metal);
 h.housing(root,L.console.size,L.console.center,teal,8);
 const z=L.screen[2],cw=module?236:248;
 box(root,[L.console.size[0]-6,L.console.size[1]-6,1],[L.console.center[0],L.console.center[1],z-.8],cream);
 label(module?'DRAINAGE / WEIGHING MODULE':'HEAD • MASS • TIME',[module?265:240,10],[L.console.center[0],module?-43:-32,z+.1]);
 const buttons=buttonCenters(state.variant);
 ['pump','timer','reset','tare','empty'].forEach((id,i)=>{
  const [x,y]=buttons[i];
  if(MECH.bezelInnerRadius>0)ring(root,MECH.bezelInnerRadius,MECH.bezelOuterRadius,2,[x,y,z+1],m.metal,'z');
  else cylinder(root,MECH.bezelOuterRadius,2,[x,y,z+1],m.metal);
  const b=cylinder(root,MECH.buttonRadius,5,[x,y,z+4],i===0?teal:i===1?red:m.black);stage.register(id,b,['press']);
  label(['FILL','RUN / STOP','RESET','TARE','DUMP'][i],[45,8],[x,y-18,z+.2]);
 });
 box(root,[cw+8,110,3],[L.screen[0],L.screen[1],z+1],m.black);
 const lcd=texture(1024,430,()=>{});native.panel('hydraulic',root,[cw,104],[L.screen[0],L.screen[1],z+2.6],lcd);
 const plate=texture(1000,600,c=>{
  c.fillStyle='#e8dfc6';c.fillRect(0,0,1000,600);c.strokeStyle='#354951';c.lineWidth=5;c.strokeRect(10,10,980,580);
  c.fillStyle='#253c46';c.textAlign='left';c.font='bold 49px sans-serif';c.fillText('20 °C',35,73);
  c.font='43px monospace';
  const t=presented.calibration.text;
  const lines=[t.aperture?`d = —   ${t.aperture}`:`d = ${t.holeMm} mm    ±0.005 mm`,`A = ${t.areaCm2} cm²`,`ρ = ${t.rho} kg/m³   g = ${t.g} m/s²`,`HOLE → RIM: ${t.dropMm} mm   WIDTH: ${t.receiverWidthMm} mm`,`h: 0.1 mm    m: 0.1 g    t: 0.01 s`,`HEAD: 0–${L.headMaxMm} mm    LOAD: 5 kg`];
  lines.forEach((v,i)=>c.fillText(v,35,153+i*72,935));
 });
 native.panel('calibration',root,[220,132],platePos(state),plate);
 const stream=mesh(root,new THREE.BufferGeometry(),jetMat);
 let lastDisplay='',lastJet='';
 function update() {
  presented=nativePresentation(read());
  const r=presented.hydraulic.text, depth=25+state.headM*1000;
  waterBody.scale.z=depth;waterBody.position.z=floor+depth/2;waterTop.position.z=floor+depth;
  carriage.position.x=L.nozzle[0]+state.carriageMm;
  const ch=state.catchM3/(C.innerWidth*C.innerDepth*1e-9);
  catchWater.visible=catchTop.visible=ch>.02;catchWater.scale.z=Math.max(.001,ch);catchWater.position.z=C.floorZ+ch/2;catchTop.position.z=C.floorZ+ch;
  blade.position.z=L.nozzle[2]+4.5+state.gate*diameterMm;
  apertureHardware?.update(presented.metrology);
  h.spin(gate,-state.gate/G.gatePitch*2*Math.PI);h.spin(drive,-state.carriageMm/G.carriagePitchMm*2*Math.PI);
  const text=JSON.stringify(r);
  if(lcd&&text!==lastDisplay) {
   const c=lcd.canvas.getContext('2d');c.fillStyle='#d0e6d1';c.fillRect(0,0,1024,430);c.fillStyle='#193d37';c.textBaseline='middle';
   const rows=[['HEAD',r.headMm,'mm'],['NET MASS',r.massG,'g'],['TIME',r.elapsedS,'s']];
   rows.forEach(([name,value,unit],i)=>{const y=66+i*108;c.textAlign='left';c.font='31px sans-serif';c.fillText(name,28,y);c.font='bold 77px monospace';c.textAlign='right';c.fillText(value,860,y);c.font='38px sans-serif';c.fillText(unit,994,y);});
   c.font='26px monospace';c.textAlign='left';c.fillText(`GATE ${r.gatePercent}%  R ${r.carriageMm} mm`,26,370);
   c.font='25px sans-serif';c.fillText(`FILL ${r.pump}    TIMER ${r.timerRunning}`,26,410);
   lcd.texture.needsUpdate=true;lastDisplay=text;
  }
  const j=state.jet,key=[state.t,state.headM,state.gate,state.carriageMm].join('/');
  stream.visible=j.flowM3s>0&&state.flight.length>0;
  if(stream.visible&&key!==lastJet) {
   const surfaceZ=j.fraction>.999?C.floorZ+ch:L.base.center[2]+L.base.size[2]/2;
   let tf=Math.sqrt(2*Math.max(0,L.nozzle[2]-surfaceZ)/1000/G.g);
   if(j.fraction>.999)tf=Math.min(tf,(state.carriageMm+C.innerWidth/2)/1000/j.vx);
   const positions=[],indices=[],N=48,K=12;
   for(let i=0;i<=N;i++) {
    const t=tf*i/N, speed=Math.hypot(j.vx,G.g*t),rad=Math.sqrt(j.flowM3s/(Math.PI*speed))*1000;
    for(let k=0;k<K;k++) {const phi=2*Math.PI*k/K;positions.push(L.nozzle[0]+j.vx*t*1000+rad*Math.cos(phi)*G.g*t/speed,ty+rad*Math.sin(phi),L.nozzle[2]-.5*G.g*t*t*1000+rad*Math.cos(phi)*j.vx/speed);}
   }
   for(let i=0;i<N;i++)for(let k=0;k<K;k++){const a=i*K+k,b=i*K+(k+1)%K;indices.push(a,b,a+K,b,b+K,a+K);}
   const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));geo.setIndex(indices);geo.computeVertexNormals();stream.geometry.dispose();stream.geometry=geo;lastJet=key;
  }
 }
 return {render(view){update();stage.render(view);native.presented(view,presented);},readVisible:native.readVisible,
  hit:stage.hit,focus:stage.focus,controlPoint:stage.controlPoint,
  audit:()=>({units:'mm',variant:state.variant,orificeDiameterMm:diameterMm,reservoirAreaCm2:L.areaM2*1e4,freeSurfaceZ:L.nozzle[2]+state.headM*1000,jetLandingMm:state.jet.rangeM*1000,receiverClearanceMm:state.jet.clearanceMm,collectionFraction:state.jet.fraction,railTravelMm:[170,600],buttonRimClearanceMm:MECH.bezelInnerRadius-MECH.buttonRadius,
   max_recorded_penetration:Math.max(state.clearanceReport.max_recorded_penetration,state.apertureReport?.max_recorded_penetration??0),penetration_units:'mm',
   ...(state.apertureReport?{aperture:{max_recorded_penetration:state.apertureReport.max_recorded_penetration,
    worst_penetration:structuredClone(state.apertureReport.worst_penetration),
    minimum_tip_wall_mm:state.apertureReport.minimum_recorded_clearance_mm['gauge/tipBore'],
    fixture_pairs:Object.keys(state.apertureReport.current_clearance_mm).filter(k=>k.startsWith('fixture/')).length,
    motion_sweeps:state.apertureReport.motion_sweeps}}:{}),
   current_max_penetration:Math.max(0,...Object.values(state.clearanceReport.current_clearance_mm).map(x=>-x)),
   worst_penetration:structuredClone(state.clearanceReport.worst_penetration),
   geometry_tracking:{motion_sweeps:state.clearanceReport.motion_sweeps,level_samples:state.clearanceReport.level_samples,
    minimum_clearance_mm:Object.fromEntries(['platform/rail-1','platform/bed','bearing/railBore','bearing-65/-1/bed','blade/flange','gateWheel/fixedBracket','carriageWheel/console','pump/bezel','pump/panel','sourceLevel/rimUnderside','receiverLevel/rim'].map(k=>[k,state.clearanceReport.minimum_recorded_clearance_mm[k]]))}}),destroy:stage.destroy};
}
