import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layoutFor,tubeFor} from './geometry.js';
import {displayReading} from './physics.js';

const TAU=2*Math.PI;
const close=(target,zoom,vertical=76,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const pressureView=s=>close(layoutFor(s).pressureScreen,3.8);
export const collectorView=s=>close(layoutFor(s).collectScreen,3.8);
export const calibrationView=s=>close(layoutFor(s).plate,3.2);
export const sourceView=s=>{
 const l=layoutFor(s),[tx,ty,tz]=l.tubeStart;
 const floor=s.variant==='bench'?0:l.housing.faceZ;
 return close([tx-44,ty-5,Math.max(floor+22,tz-29)+26],5.8,28,12);
};
export const regulatorView=s=>{
 const p=layoutFor(s).pressureScreen;
 return close([p[0],p[1]-40,p[2]],2.75,78);
};
export const collectionControlsView=s=>{
 const p=layoutFor(s).collectScreen;
 return close([p[0],p[1]-34,p[2]],2.9,78);
};
export const receiverView=s=>{
 const p=layoutFor(s).cylinder;
 const height=G.capacityML*1000/(Math.PI*G.receiver.innerRadiusMM**2);
 return close([p[0]+13,p[1],p[2]+G.receiver.baseMM+height/2],3.25,8,0);
};
export const tubeView=s=>{
 const l=layoutFor(s),t=tubeFor(s);
 return close([l.tubeStart[0]+t.entranceMM+t.lengthM*500,l.tubeStart[1],l.tubeStart[2]],s.variant==='bench'?1.8:2.5,50,8);
};

export function makeRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const h=hardware(stage),L=layoutFor(state),tube=tubeFor(state);
 const read=readDisplay??(()=>displayReading(state));
 const teal=stage.mat('#22515d',.5,.35), ochre=stage.mat('#b86a32',.35,.4);
 const cream=stage.mat('#e7e4d8',.08,.65),green=stage.mat('#36856b',.2,.4);
 const orange=stage.mat('#ce943c',.2,.4),blue=stage.mat('#326caa',.2,.42);
 const chassis=state.variant==='bench'?teal:ochre;
 const displays=[];
 box(root,G.table.size,G.table.center,m.bench);
 box(root,[1060,12,28],[570,315,-9],m.black);
 function label(text,size,pos,color='#243b43') {return h.print(root,text,size,pos,color);}
 function enclosure(spec,title) {
  h.housing(root,spec.size,spec.center,chassis,9);
  // The shared housing has six-mm feet; two-mm isolators meet the bench.
  for(const dx of [-spec.size[0]/2+12,spec.size[0]/2-12])
   for(const dy of [-spec.size[1]/2+12,spec.size[1]/2-12])
    cylinder(root,7,2,[spec.center[0]+dx,spec.center[1]+dy,1],m.rubber);
  box(root,[spec.size[0]-8,spec.size[1]-8,1.5],[spec.center[0],spec.center[1],spec.faceZ-.25],cream);
  label(title,[spec.size[0]-30,11],[spec.center[0],spec.center[1]+spec.size[1]/2-17,spec.faceZ+.6]);
  for(let i=0;i<7;i++)box(root,[1,12,3],[spec.center[0]-spec.size[0]/2-.2,spec.center[1]-65+20*i,spec.center[2]],m.ink);
 }
 if(state.variant==='bench') {
  enclosure(L.source,'P-400  /  DIFFERENTIAL PRESSURE');
  enclosure(L.collector,'TIMED VOLUMETER  /  100 mL');
 } else {
  enclosure(L.housing,'PF-240   /   COMPACT CAPILLARY FLOW MODULE');
  for(const x of [180,960]) {
   box(root,[10,260,16],[x,0,78],m.black);
   for(const y of [-120,120])box(root,[28,15,14],[x+(x<570?11:-11),y,78],m.metal);
  }
 }
 function display(pos,w,ht,draw) {
  box(root,[w+9,ht+9,4],[pos[0],pos[1],pos[2]-2.4],m.black);
  box(root,[w+3,ht+3,1],[pos[0],pos[1],pos[2]-.3],m.metal);
  const tex=texture(1024,Math.round(1024*ht/w),()=>{});
  const face=panel(root,[w,ht],[pos[0],pos[1],pos[2]+.3],tex);
  if(face) {
   face.castShadow=false;
   // Thin LCD glass over a metal bezel: depth bias prevents far-view z-fighting.
   face.material.polygonOffset=true;
   face.material.polygonOffsetFactor=-1;
   face.material.polygonOffsetUnits=-2;
  }
  if(tex)displays.push({tex,draw,last:''});
 }
 function screen(c) {
  const w=c.canvas.width,ht=c.canvas.height;
  c.fillStyle='#cfe2d3';c.fillRect(0,0,w,ht);
  c.fillStyle='#193b35';c.textBaseline='middle';c.textAlign='left';
  return {w,ht};
 }
 display(L.pressureScreen,182,64,(c,r)=>{
  const {w,ht}=screen(c);
  c.font=`600 ${ht*.145}px sans-serif`;c.fillText('Δp   /   Pa',w*.04,ht*.14);
  c.textAlign='right';c.font=`${ht*.105}px sans-serif`;
  c.fillText('1 Pa / digit',w*.96,ht*.14);
  c.font=`600 ${ht*.48}px monospace`;c.fillText(r.pressurePa.toFixed(0),w*.95,ht*.50);
  c.font=`${ht*.115}px monospace`;c.textAlign='left';c.fillText(`SET ${r.setpointPa.toFixed(0)} Pa`,w*.04,ht*.84);
  c.textAlign='right';c.fillText(r.stable?'QUIET':'VARYING',w*.96,ht*.84);
 });
 display(L.collectScreen,188,88,(c,r)=>{
  const {w,ht}=screen(c);
  c.font=`600 ${ht*.10}px sans-serif`;c.fillText('TIMED COLLECTION',w*.04,ht*.10);
  c.font=`${ht*.10}px sans-serif`;c.fillText('V',w*.04,ht*.33);c.fillText('t',w*.04,ht*.63);
  c.textAlign='right';c.font=`600 ${ht*.24}px monospace`;
  c.fillText(r.volumeML.toFixed(2),w*.73,ht*.33);c.fillText(r.elapsedS.toFixed(1),w*.73,ht*.63);
  c.font=`${ht*.12}px sans-serif`;c.fillText('mL',w*.96,ht*.33);c.fillText('s',w*.96,ht*.63);
  c.font=`600 ${ht*.085}px sans-serif`;c.textAlign='center';
  c.fillText(r.full?'FULL · DRAIN':r.timerOver?'TIMER LIMIT':r.draining?'RETURN PUMP':r.collecting?'COLLECTING':'BYPASS · HOLD',w/2,ht*.88);
 });
 const [kx,ky,kz]=L.controls.pressure;
 const faceZ=kz-G.knob.centerAboveFace;
 const dial=texture(768,768,c=>{
  c.clearRect(0,0,768,768);c.strokeStyle='#24404b';c.fillStyle='#24404b';
  for(let i=0;i<50;i++) {
   const a=i/50*TAU-Math.PI/2,major=i%5===0;
   c.lineWidth=major?4:2;c.beginPath();
   c.moveTo(384+(major?250:272)*Math.cos(a),384+(major?250:272)*Math.sin(a));
   c.lineTo(384+301*Math.cos(a),384+301*Math.sin(a));c.stroke();
   if(major){c.font='34px sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(String(i/5),384+338*Math.cos(a),384+338*Math.sin(a));}
  }
 });
 const dialFace=panel(root,[80,80],[kx,ky,faceZ+.7],dial);
 if(dialFace){dialFace.material.transparent=true;dialFace.castShadow=false;}
 ring(root,24,27,2,[kx,ky,faceZ+4],m.metal,'z');
 const pressure=h.dialKnob(root,[kx,ky,kz],G.knob.radius);
 stage.register('pressure',pressure,['turn']);
 label('500 Pa / rev  ↻',[128,8],[kx,ky-43,faceZ+.8]);
 label('0 — 6000 Pa  ·  12 turns',[144,7],[kx,ky-55,faceZ+.8]);
 const caps={};
 for(const [id,text,color] of [['collect','COLLECT / STOP',green],['reset','RESET t',blue],['drain','DRAIN',orange]]) {
  const p=L.controls[id];
  cylinder(root,13,3,[p[0],p[1],p[2]-4],m.metal);
  caps[id]=cylinder(root,G.button.radius,G.button.height,p,color);
  stage.register(id,caps[id],['press']);
  label(text,[51,7],[p[0],p[1]-22,p[2]-6.8]);
 }
 const cp=L.controls.collect;
 const lampMat=stage.mat('#193e30',.1,.4);
 cylinder(root,2.7,1.5,[cp[0]+17,cp[1],cp[2]-3.5],lampMat);
 const plateWidth=state.variant==='bench'?266:220;
 const [px,py,pz]=L.plate;
 if(state.variant==='bench')box(root,[225,85,pz-4],[px,py,(pz-4)/2],m.black);
 box(root,[plateWidth+6,110,3],[px,py,pz-1.6],m.metal);
 const certificate=texture(1320,620,c=>{
  c.fillStyle='#e8e4d5';c.fillRect(0,0,1320,620);c.fillStyle='#263a40';
  c.textAlign='left';c.textBaseline='middle';
  const rows=[
   ['CALIBRATED CAPILLARY  /  20.0 °C',46],
   [`BORE radius  r = ${(tube.radiusM*1000).toFixed(3)} mm`,56],
   [`TAP spacing  L = ${(tube.lengthM*1000).toFixed(1)} mm`,56],
   ['r ±0.002 mm    L ±0.2 mm    ρ = 998 kg/m³',37],
   ['Δp SENSOR: −20 … +20 kPa  /  1 Pa',42],
   ['COMMAND: 0 … 6000 Pa  /  500 Pa per rev',38],
   ['V: 100 mL / 0.01 mL    t: 999.9 s / 0.1 s',38]
  ];
  rows.forEach(([text,size],i)=>{c.font=`${i<3?'600 ':''}${size}px sans-serif`;c.fillText(text,36,47+i*85,1250);});
 });
 panel(root,[plateWidth,104],[px,py,pz+.1],certificate);

 // Straight, fully primed bore: the two taps are separated by exactly L.
 const glass=stage.mat('#b1d8dc',.03,.16);
 glass.transparent=true;glass.opacity=.30;glass.depthWrite=false;
 const liquidMat=stage.mat('#299db1',.08,.27);
 liquidMat.transparent=true;liquidMat.opacity=.78;
 const hoseMat=stage.mat('#327c89',.2,.38);
 const tapRed=stage.mat('#b74e43',.15,.45),tapBlue=stage.mat('#427fa4',.15,.45);
 const [tx,ty,tz]=L.tubeStart;
 const tubeLength=tube.entranceMM+tube.lengthM*1000+tube.outletMM;
 const endX=tx+tubeLength;
 const railTop=state.variant==='bench'?36:L.housing.faceZ+16;
 box(root,[tubeLength+28,52,16],[(tx+endX)/2,ty,railTop-8],m.black);
 for(const x of [tx+20,(tx+endX)/2,endX-20]) {
  cylinder(root,9,4,[x,ty,railTop+2],m.metal);
  cylinder(root,4.5,tz-8-(railTop+4),[x,ty,(tz-8+railTop+4)/2],m.steel);
  ring(root,tube.outerRadiusMM+.15,8,10,[x,ty,tz],m.metal,'x');
 }
 ring(root,tube.radiusM*1000,tube.outerRadiusMM,tubeLength,[(tx+endX)/2,ty,tz],glass,'x');
 cylinder(root,tube.radiusM*1000,tubeLength,[(tx+endX)/2,ty,tz],liquidMat,'x');
 for(const x of [tx,endX])ring(root,tube.outerRadiusMM+.05,8,12,[x,ty,tz],m.metal,'x');
 const taps=[tx+tube.entranceMM,tx+tube.entranceMM+tube.lengthM*1000];
 const sensorPorts=state.variant==='bench'?[[185,80,100],[218,80,100]]:[[240,-3,124],[274,-3,124]];
 for(const [i,x] of taps.entries()) {
  ring(root,tube.outerRadiusMM+.05,7,12,[x,ty,tz],m.steel,'x');
  cylinder(root,2.8,17,[x,ty,tz+10],m.metal);
  const port=h.terminal(root,sensorPorts[i],i?tapBlue:tapRed);
  label(i?'P−':'P+',[22,7],[sensorPorts[i][0],sensorPorts[i][1]+11,sensorPorts[i][2]+.2]);
  const p=[x,ty,tz+19];
  const points=state.variant==='bench'
   ?[p,[x,ty+42+i*17,tz+29],[port[0]+25,ty+53+i*17,132],[port[0],135,130],port]
   :[p,[x,ty-40-i*20,tz+21],[360+i*23,45-i*15,150],[port[0],20,143],port];
  h.cable(root,points,i?tapBlue:tapRed,1.7);
  label(i?'P−':'P+',[25,9],[x,ty-18,railTop+.25]);
 }
 label('IN',[28,8],[tx+18,ty-18,railTop+.25]);
 label('OUT',[28,8],[endX-18,ty-18,railTop+.25]);
 const gauge=texture(1200,100,c=>{
  c.fillStyle='#dbe0df';c.fillRect(0,0,1200,100);c.strokeStyle='#253c47';c.fillStyle='#253c47';
  for(let mm=0;mm<=tube.lengthM*1000;mm+=10){const x=mm/(tube.lengthM*1000)*1196+2;c.beginPath();c.moveTo(x,100);c.lineTo(x,mm%50===0?40:65);c.stroke();}
  c.font='34px sans-serif';c.textAlign='center';c.fillText(`P+  ←  L = ${(tube.lengthM*1000).toFixed(1)} mm  →  P−`,600,34);
 });
 panel(root,[tube.lengthM*1000,15],[(taps[0]+taps[1])/2,ty+16,railTop+.4],gauge);

 // Real volumetric geometry: 100 mL occupies 100000/(π·15²) mm of height.
 const floor=state.variant==='bench'?0:L.housing.faceZ;
 function vessel(pos,r,wall,height,closed) {
  const [x,y,z]=pos,bottom=z+G.receiver.baseMM;
  box(root,[78,78,8],[x,y,floor+4],chassis);
  for(const dx of [-27,27])for(const dy of [-26,26])
   cylinder(root,3,z-floor-8,[x+dx,y+dy,(z+floor+8)/2],m.steel);
  box(root,[76,78,3],[x,y,z-1.5],m.metal);
  cylinder(root,r+5,G.receiver.baseMM,[x,y,z+G.receiver.baseMM/2],m.black);
  const wallMesh=ring(root,r,r+wall,height,[x,y,bottom+height/2],glass,'z');
  wallMesh.castShadow=false;
  ring(root,r,r+wall+1,3,[x,y,bottom+height],m.metal,'z');
  const fluid=cylinder(root,r,1,[x,y,bottom+.5],liquidMat);
  fluid.castShadow=false;
  if(closed) {
   cylinder(root,r+5,7,[x,y,bottom+height+3.5],m.metal);
   cylinder(root,3,16,[x+12,y,bottom+height+15],m.steel);
   cylinder(root,5,3,[x+12,y,bottom+height+24],m.black);
  }
  return {pos,r,bottom,top:bottom+height,height,fluid};
 }
 const fillHeight=G.capacityML*1000/(Math.PI*G.receiver.innerRadiusMM**2);
 const receiver=vessel(L.cylinder,G.receiver.innerRadiusMM,G.receiver.wallMM,fillHeight+G.receiver.headspaceMM,false);
 const reservoir=vessel(L.reservoir,G.reservoir.innerRadiusMM,G.reservoir.wallMM,G.reservoir.heightMM,true);
 const [rx,ry,rz]=L.cylinder;
 const rulerHeight=fillHeight+16;
 // Scale face is at the cylinder's axial plane, avoiding a false level offset.
 box(root,[31,2,rulerHeight],[rx+33,ry+1.1,receiver.bottom+fillHeight/2],cream);
 const ruler=texture(256,1200,c=>{
  c.fillStyle='#eee9da';c.fillRect(0,0,256,1200);c.fillStyle='#213b46';c.strokeStyle='#213b46';
  c.textAlign='right';c.textBaseline='middle';c.font='43px sans-serif';
  for(let v=0;v<=G.capacityML;v+=2) {
   const y=1200*(8+fillHeight-v*1000/(Math.PI*receiver.r**2))/rulerHeight;
   const major=v%10===0;c.lineWidth=major?3:1.5;
   c.beginPath();c.moveTo(0,y);c.lineTo(major?90:52,y);c.stroke();
   if(major)c.fillText(String(v),248,y);
  }
 });
 panel(root,[31,rulerHeight],[rx+33,ry,receiver.bottom+fillHeight/2],ruler,'y');
 h.print(root,'mL',[20,7],[rx+35,ry-.1,receiver.bottom+fillHeight+13],'#213b46','y');
 // External optical line sensor does not displace any of the calibrated liquid.
 box(root,[6,8,fillHeight+12],[rx-21,ry+8,receiver.bottom+fillHeight/2],m.black);
 for(const z of [receiver.bottom+7,receiver.bottom+fillHeight-7])
  ring(root,receiver.r+G.receiver.wallMM,receiver.r+G.receiver.wallMM+2,2,[rx,ry,z],m.metal,'z');
 label('OPTICAL  /  0.01 mL',[68,6],[rx,ry-34,rz+.25]);
 label('300 mL  /  20.0 °C',[70,6],[L.reservoir[0],L.reservoir[1]-34,L.reservoir[2]+.25]);
 for(const v of [100,200,300])h.print(root,`${v} —`,[23,6],
  [L.reservoir[0],L.reservoir[1]-G.reservoir.innerRadiusMM-G.reservoir.wallMM-.1,
   reservoir.bottom+v*1000/(Math.PI*reservoir.r**2)],'#1b454d','y');
 function updateVessels() {
  for(const [v,ml] of [[receiver,state.volumeML],[reservoir,G.reservoir.chargeML-state.volumeML]]) {
   const height=ml*1000/(Math.PI*v.r**2);
   v.fluid.visible=height>1e-6;v.fluid.scale.z=Math.max(height,1e-6);
   v.fluid.position.z=v.bottom+height/2;
  }
 }
 // Regulated supply pump, downstream diverter and a separate drain-return loop.
 const pumpPos=[tx-44,ty,Math.max(floor+22,tz-29)];
 if(state.variant==='bench')box(root,[50,40,pumpPos[2]-22],[pumpPos[0],ty,(pumpPos[2]-22)/2],m.black);
 h.housing(root,[46,40,28],pumpPos,teal,4);
 for(const dx of [-11,11])for(const dy of [-8,8])
  cylinder(root,7,2,[pumpPos[0]+dx,ty+dy,pumpPos[2]-21],m.rubber);
 cylinder(root,10,9,[pumpPos[0]+26,ty,pumpPos[2]],m.metal,'x');
 const reciprocating=typeof state.pumpStrokeMM==='number';
 if(reciprocating)h.print(root,'RECIP. DRIVE',[38,6],[pumpPos[0],ty-21.15,pumpPos[2]+8],'#e1efea','y');
 else label('SERVO PUMP',[38,6],[pumpPos[0],ty,pumpPos[2]+14.3]);
 let pumpPlunger,pumpRod,pumpHead;
 if(reciprocating) {
  const [x,,z]=pumpPos,y=ty-9;
  // A dry reciprocating actuator modulates the servo source upstream of the
  // 0.8 s regulator; it is NOT a calibrated liquid-displacement syringe. Its
  // unloaded drive continues at SET=0. The rod clears its guide and both stops.
  ring(root,3.2,5,22,[x,y,z+26],glass,'z');
  ring(root,1.6,5,2,[x,y,z+38],m.metal,'z');
  cylinder(root,5,1,[x,y,z+14.5],m.metal);
  pumpPlunger=cylinder(root,2.9,5,[x,y,z+18],m.rubber);
  pumpRod=cylinder(root,1.2,19,[x,y,z+30],m.steel);
  pumpHead=box(root,[10,5,2],[x,y,z+40.5],m.metal);
  for(const dx of [-6,6])cylinder(root,.8,41,[x+dx,y,z+35.5],m.steel);
  box(root,[17,8,3],[x,y,z+57.5],teal);
 }
 const [sx,sy,sz]=L.reservoir;
 h.cable(root,[[sx+reservoir.r+2,sy,sz+14],[pumpPos[0]-27,sy,sz+14],[pumpPos[0]-23,ty,pumpPos[2]]],hoseMat,3);
 h.cable(root,[[pumpPos[0]+30,ty,pumpPos[2]],[tx-9,ty,tz-3],[tx,ty,tz]],hoseMat,3);
 const gatePos=[rx-43,ry+12,receiver.top+16];
 const [gx,gy,gz]=gatePos;
 // A rigid stanchion carries the automatic valve, not the flexible tube.
 cylinder(root,3,gz-floor-10,[gx,gy+9,(gz+floor+10)/2],m.metal);
 box(root,[28,26,8],[gx,gy+9,floor+4],chassis);
 box(root,[20,16,14],gatePos,m.metal);
 cylinder(root,10,4,[gx,gy,gz+9],m.black);
 const diverter=h.dialKnob(root,[gx,gy,gz+16],8);
 h.cable(root,[[endX,ty,tz],[endX+9,ty+18,tz+18],[gx-17,gy,gz-12],[gx-10,gy,gz]],hoseMat,3);
 const nozzle=[rx-5,ry,receiver.top+9];
 h.cable(root,[[gx+10,gy,gz],[rx-16,ry,receiver.top+17],[nozzle[0],nozzle[1],receiver.top+16]],m.metal,2.5);
 cylinder(root,2.5,14,nozzle,m.metal);
 const jet=cylinder(root,.55,1,[rx-5,ry,receiver.top],liquidMat);
 jet.castShadow=false;
 h.cable(root,[[gx,gy+8,gz],[gx,ty+67,gz-15],
  [sx+70,ty+80,reservoir.bottom+27],[sx-38,sy+45,reservoir.bottom+24],
  [sx-reservoir.r-2,sy,reservoir.bottom+22]],m.rubber,2.7);
 const drainPos=[rx+65,ry+24,floor+18];
 box(root,[40,28,6],[drainPos[0],drainPos[1],floor+3],chassis);
 cylinder(root,11,30,drainPos,teal,'x');
 cylinder(root,8,7,[drainPos[0]-18,drainPos[1],drainPos[2]],m.metal,'x');
 const drainLamp=stage.mat('#494025',.1,.4);
 cylinder(root,2.5,1.5,[drainPos[0],drainPos[1],drainPos[2]+11.5],drainLamp);
 h.cable(root,[[rx,ry+17,receiver.bottom+2],[rx+24,ry+32,rz-8],
  [drainPos[0]-22,drainPos[1],drainPos[2]]],hoseMat,2.8);
 h.cable(root,[[drainPos[0]+16,drainPos[1],drainPos[2]],
  [rx+66,ty+94,floor+23],[sx-53,ty+94,floor+24],
  [sx-38,sy+18,reservoir.bottom+8],[sx-reservoir.r-2,sy,reservoir.bottom+10]],hoseMat,2.8);
 // Signal leads are routed away from the display windows and pressure ports.
 h.cable(root,[[rx-21,ry+8,receiver.bottom],[rx-28,ry-27,rz-14],
  [L.collectScreen[0]+85,L.collectScreen[1]+58,L.collectScreen[2]-13]],m.rubber,1.3);
 h.cable(root,[[gx,gy,gz+10],[gx-6,gy+12,gz-18],[gx-6,gy+12,floor+13],
  [L.controls.collect[0],L.collectScreen[1]+54,L.collectScreen[2]-12]],m.rubber,1.3);
 label(state.variant==='bench'?'POISEUILLE  /  OPEN BENCH':'PF SERIES  /  VOLUMETRIC METHOD',
  [330,13],[570,state.variant==='bench'?-188:-179,state.variant==='bench'?.2:L.housing.faceZ+.7]);

 let maxPenetration=0;
 function sync() {
  updateVessels();
  if(reciprocating) {
   const z=pumpPos[2],stroke=state.pumpStrokeMM;
   pumpPlunger.position.z=z+18+stroke;pumpRod.position.z=z+30+stroke;pumpHead.position.z=z+40.5+stroke;
   maxPenetration=Math.max(maxPenetration,z+15-(pumpPlunger.position.z-2.5),
    pumpPlunger.position.z+2.5-(z+37),z+39-(pumpHead.position.z-1),pumpHead.position.z+1-(z+56),0);
  }
  h.spin(diverter,state.collecting?-Math.PI/2:0);
  drainLamp.color.set(state.draining?'#f2b84b':'#494025');
  jet.visible=state.collecting&&state.pressurePa>.5;
  const jetBottom=receiver.bottom+state.volumeML*1000/(Math.PI*receiver.r**2);
  const jetTop=receiver.top+2;
  jet.scale.z=jetTop-jetBottom;jet.position.z=(jetTop+jetBottom)/2;
  h.spin(pressure,-TAU*state.winding.pressure+Math.PI/2);
  lampMat.color.set(state.collecting?'#64d69b':'#193e30');
  lampMat.emissive.set(state.collecting?'#17462b':'#000000');
  const r=read(),key=JSON.stringify(r);
  for(const d of displays)if(d.last!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;}
  // Full rotational sweeps: the only moving solid parts clear their stators.
  maxPenetration=Math.max(maxPenetration,faceZ+5-(pressure.position.z-3.5),
   gz+11-(diverter.position.z-3.5),0);
  for(const v of [receiver,reservoir])if(v.fluid.visible) {
   const bottom=v.fluid.position.z-v.fluid.scale.z/2;
   const top=v.fluid.position.z+v.fluid.scale.z/2;
   maxPenetration=Math.max(maxPenetration,v.bottom-bottom,top-v.top,0);
  }
 }
 const baseRender=stage.render;sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  pressure_travel_turns:state.winding.pressure,
  pressure_stop_violation_turns:Math.max(0,-state.winding.pressure,state.winding.pressure-G.pressureMaxPa/G.pressurePerTurnPa),
  tap_spacing_mm:taps[1]-taps[0],
  gauge_length_error_mm:Math.abs(taps[1]-taps[0]-tube.lengthM*1000),
  receiver_height_per_mL_mm:1000/(Math.PI*receiver.r**2),
  receiver_level_above_zero_mm:state.volumeML*1000/(Math.PI*receiver.r**2),
  scope:'mm: regulator/diverter sweeps and dry reciprocating source head versus guides/stops; liquid columns versus floors and rims. Static fasteners, clamps and intentional plumbing joints excluded; no general flexible-hose collision solver.'
 };}};
}
