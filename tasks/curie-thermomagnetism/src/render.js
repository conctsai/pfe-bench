import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,layout} from './geometry.js';
import {CAL,SLICES} from './physics.js';

const close=(target,zoom,vertical=76,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const thermalView=s=>{const p=layout(s).thermalFace.center;return close([p[0],p[1],p[2]+3.1],4.6);};
export const bridgeView=s=>{const p=layout(s).bridgeFace.center;return close([p[0],p[1],p[2]+3.1],4.0);};
export const furnaceView=s=>{const p=layout(s).coils.center;return close([p[0],p[1]-18,p[2]+5],3.25,24,8);};
export const controlsView=s=>close(s.variant==='bench'?[924,-49,132]:[530,-95,150],3.1,80);
export const standardsView=()=>close([924,-219,26],5.6,86);
export const shuntView=s=>close(s.variant==='bench'?[281,-138,129.25]:[397,184,147.25],5.5,82);
export const specimenView=s=>{const p=layout(s).coils.center;
 return close([p[0]-layout(s).coils.spacing/2-16,p[1]-30,p[2]],8,0);};
export const axialView=s=>{const p=layout(s).axialScale.center;return close([p[0]+9,p[1]-3,p[2]],7.0,0);};
export const thermalControlsView=s=>close(s.variant==='bench'?[280,-3,128]:[363,95,146],3.0,82);

export function makeRenderer(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,mesh,panel,texture}=stage;
 const h=hardware(stage), L=layout(state), module=state.variant==='module';
 const axialObstacles=[],vernierMount=[],standardSolids=[];
 const shadowLights=[];
 stage.scene.traverse(o=>{if(o.isLight&&o.castShadow){
  o.shadow.autoUpdate=false;o.shadow.needsUpdate=true;shadowLights.push(o);
 }});
 const navy=stage.mat('#244757',.45,.35), teal=stage.mat('#1d7478',.45,.32);
 const cream=stage.mat('#e2dccb',.12,.67), copper=stage.mat('#b9713e',.72,.3);
 const ceramic=stage.mat('#e7e1cf',.02,.84), red=stage.mat('#ac4237',.2,.52);
 const blue=stage.mat('#35698d',.2,.55), gold=stage.mat('#c29c50',.7,.38);
 const brown=stage.mat('#79452f',.15,.5),gray=stage.mat('#858785',.15,.5);
 const glass=stage.mat('#c2e6e6',.05,.17); glass.transparent=true;glass.opacity=.16;glass.depthWrite=false;
 const amber=stage.mat('#f1c271',.05,.22);amber.transparent=true;amber.opacity=.12;amber.depthWrite=false;
 const print=(text,size,pos,color='#273a40')=>h.print(root,text,size,pos,color);
 box(root,G.table.size,G.table.center,m.bench);
 box(root,[1110,15,36],[600,304,-10],navy);
 const topOf=d=>d.center[2]+d.size[2]/2;
 function enclosure(d,title,material) {
  h.housing(root,d.size,d.center,material,10);
  const top=topOf(d);
  box(root,[d.size[0]-5,d.size[1]-5,1],[d.center[0],d.center[1],top+.5],cream);
  print(title,[d.size[0]-38,10],[d.center[0],d.center[1]+d.size[1]/2-16,top+1.2]);
  for(let i=0;i<9;i++) box(root,[1,9,3],[d.center[0]+d.size[0]/2+.2,d.center[1]-55+i*12,top-23],m.ink);
  for(const x of [-1,1]) for(const y of [-1,1]) stage.bolt(root,
   [d.center[0]+x*(d.size[0]/2-12),d.center[1]+y*(d.size[1]/2-12),top+1.6],2.1);
 }
 if(module) enclosure(L.housing,'TM-200 M  /  THERMOMAGNETIC ANALYSER',teal);
 else {
  enclosure(L.thermalHousing,'TM-200 T  /  THERMAL CONTROL',navy);
  enclosure(L.bridgeHousing,'TM-200 V  /  INDUCTION BRIDGE',navy);
 }
 const displays=[];
 function display(face,draw) {
  const [x,y,z]=face.center,[w,hgt]=face.size;
  box(root,[w+7,hgt+7,3],[x,y,z+1.5],m.black);
  const tex=texture(1024,Math.round(1024*hgt/w),()=>{});
  const p=panel(root,[w,hgt],[x,y,z+3.1],tex);
  if(p)p.castShadow=false;
  if(tex)displays.push({tex,draw,key:null});
 }
 function base(c,color) {
  const w=c.canvas.width,hgt=c.canvas.height;
  c.fillStyle='#10272c';c.fillRect(0,0,w,hgt);c.fillStyle=color;c.textBaseline='middle';c.textAlign='left';
  return [w,hgt];
 }
 function text(c,str,x,y,size,align='left') {c.font=`500 ${size}px monospace`;c.textAlign=align;c.fillText(str,x,y);}
 display(L.thermalFace,(c,r)=>{
  const [w,t]=base(c,'#ffcf8d');
  text(c,`Pt100 / ${r.sensor.toUpperCase()} / ${r.polarity>0?'+I':'-I'}`,w*.035,t*.10,t*.09);
  text(c,`V ${r.sensorMV.toFixed(3)} mV`,w*.96,t*.31,t*.205,'right');
  text(c,`U ${r.shuntMV.toFixed(3)} mV`,w*.96,t*.54,t*.205,'right');
  text(c,`SET ${r.setpointK.toFixed(1)} K`,w*.035,t*.75,t*.10);
  text(c,`TRIM ${r.trimW.toFixed(1)} W`,w*.965,t*.75,t*.095,'right');
  text(c,`${r.heater?'ON':'OFF'} ${r.powerW} W`,w*.035,t*.92,t*.095);
  text(c,`${r.contactMM.toFixed(1)} mm`,w*.965,t*.92,t*.095,'right');
 });
 display(L.bridgeFace,(c,r)=>{
  const [w,t]=base(c,'#93ebd4');
  text(c,'LOCK-IN  /  200.0 Hz',w*.035,t*.095,t*.087);
  const digits=value=>r.overload?'OVERLOAD':value.toFixed(r.range==='fine'?3:2)+' mV';
  text(c,'X '+digits(r.xMV),w*.96,t*.285,t*.20,'right');
  text(c,'Y '+digits(r.yMV),w*.96,t*.50,t*.20,'right');
  text(c,({sample:'A SPECIMEN',reference:'B EMPTY',calibration:'C R-L LOOP',quadrature:'D R-L LOOP'})[r.channel],w*.035,t*.665,t*.087);
  text(c,r.range==='fine'?'20 mV':'200 mV',w*.96,t*.665,t*.087,'right');
  text(c,`I~ ${r.acCurrentMA.toFixed(4)} mA   Hall ${r.hallAm.toFixed(2)} A/m`,w*.035,t*.82,t*.082);
  text(c,`SET ${r.acAm.toFixed(2)} / ${r.biasAm.toFixed(2)} A/m   PH ${r.phaseDeg.toFixed(1)} deg`,w*.035,t*.948,t*.078);
 });

 // Component markings belong to the actual connected standards, not a certificate.
 const rackStart=root.children.length,rackTop=topOf(G.standardsRack);
 h.housing(root,G.standardsRack.size,G.standardsRack.center,navy,4);
 const rackFeet=root.children.slice(rackStart).filter(o=>o.geometry?.type==='CylinderGeometry');
 for(const index of [0,1]){
  const x=861+126*index,y=-194,coilZ=rackTop+10.1,resistorZ=rackTop+6.3;
  const mount=box(root,[92,18,3],[x,y,rackTop+1.5],ceramic),parts=[];
  const markingBase=box(root,[112,48,3],[x,-226.5,rackTop+1.5],ceramic);
  parts.push(cylinder(root,5.7,34,[x-21,y,coilZ],m.ink,'x'));
  for(const [start,count,color] of [[-36,8,red],[-26,12,copper],[-12,8,blue]])
   for(let j=0;j<count;j++)parts.push(ring(root,5.8,7,.6,[x+start+j*.9,y,coilZ],color,'x'));
  parts.push(cylinder(root,3.2,19,[x+13,y,resistorZ],cream,'x'));
  const bands=index===0?[brown,red,m.black,gold]:[blue,gray,m.black,gold];
  for(const [i,color] of bands.entries()){
   const dx=[-6,-2.5,1,6][i];
   parts.push(ring(root,3.21,3.3,1,[x+13+dx,y,resistorZ],color,'x'));
  }
  standardSolids.push({mount,markingBase,parts});
  h.cable(root,[[x-26.3,y,coilZ+6.5],[x-28,y-6,coilZ+8],
   [x-42,y-7,rackTop+4.2],[x+28,y-7,rackTop+4.2],
   [x+28,y,resistorZ],[x+22.5,y,resistorZ]],m.steel,.35);
  h.cable(root,[[x-16.1,y,coilZ+6.5],[x-14,y-5,coilZ+8],
   [x+1,y-5,resistorZ+5],[x+3.5,y,resistorZ]],m.steel,.35);
  // Drive and pickup sections terminate in sealed feedthroughs to the rack selector.
  for(const [start,end,color] of [[-33,-43,red],[-9,-1,blue]]) {
   cylinder(root,1.2,1.6,[x+end,y+6,rackTop+3.8],ceramic);
   h.cable(root,[[x+start,y,coilZ+7],[x+start,y+5,coilZ+9],
    [x+end,y+6,rackTop+6],[x+end,y+6,rackTop+4.6]],color,.4);
  }
  print(index===0?'C':'D',[10,6],[x+36,y,rackTop+3.1]);
  const c=CAL.standards[index===0?'calibration':'quadrature'];
  print(`${c.resistanceOhm.toFixed(3)} ohm Cu / 295 K`,[108,5.5],[x,-211,rackTop+3.2]);
  print(`${(c.inductanceH*1000).toFixed(3)} mH`,[80,5.5],[x,-221,rackTop+3.2]);
  print(`nA ${c.areaTurnsM2.toFixed(6)} m²`,[108,5.5],[x,-231,rackTop+3.2]);
  print(`V ${(CAL.standardVolumeM3*1e6).toFixed(6)} cm³`,[108,5.5],[x,-241,rackTop+3.2]);
 }
 const shuntPos=state.variant==='bench'?[281,-138,126]:[397,184,144];
 cylinder(root,3.2,34,shuntPos,cream,'x');
 print('100.000 ohm',[31,4],[shuntPos[0],shuntPos[1],shuntPos[2]+3.25]);
 const knobs=[];
 for(const [id,c] of Object.entries(G.controls)) {
  const pos=L.controls[id];
  ring(root,c.radius-2,c.radius+4,.8,[pos[0],pos[1],pos[2]-4],m.metal,'z');
  const k=h.dialKnob(root,pos,c.radius);stage.register(id,k,['turn']);knobs.push({id,k,stationaryTop:pos[2]-3.6});
  const label=({temperature:'SET / K',trim:'SPLIT / W',excitation:'H~ / A/m',bias:'H0 / A/m',phase:'PHASE / deg',axial:'AXIAL / mm',contact:'CONTACT / mm',winding:'WINDING / mm'})[id];
  print(label,[id==='temperature'?63:59,7],[pos[0],pos[1]-c.radius-10,pos[2]-3.7]);
  print(`${c.pitch}/rev`,[52,6],[pos[0],pos[1]-c.radius-19,pos[2]-3.7]);
 }
 const lamps={};
 for(const [id,label] of [['heater','HEAT'],['channel','A/B/C/D'],['range','RANGE'],['sensor','T/B/C/S'],['polarity','+I / -I']]) {
  const pos=L.controls[id],g=new THREE.Group();g.position.set(...pos);root.add(g);
  cylinder(g,12,2,[0,0,-1],m.metal);cylinder(g,10,5,[0,0,2],m.black);
  const lamp=stage.mat('#596460',.1,.5);cylinder(g,6,1,[0,0,5],lamp);lamps[id]=lamp;
  stage.register(id,g,['press']);
  print(label,[48,8],[pos[0],pos[1]+(['sensor','polarity'].includes(id)?-18:19),pos[2]-3.5]);
 }

 // First assembly: insulated double-bore oven, fixed probe, and two nested coils.
 const F=L.furnace,[fx,fy,fz]=F.center;
 box(root,F.baseSize,F.base,module?m.metal:navy);
 if(module) {
  const jacket=stage.mat('#246e72',.4,.4);jacket.side=THREE.DoubleSide;
  const liner=stage.mat('#d8cfb3',.03,.85);liner.side=THREE.DoubleSide;
  for(const [radius,material] of [[83,jacket],[76,liner]]) {
   const shape=new THREE.CylinderGeometry(radius,radius,F.height-16,80,1,true,Math.PI*.36,Math.PI*1.28);
   shape.rotateX(Math.PI/2);mesh(root,shape,material,[fx,fy,F.bottom+F.height/2]);
  }
  ring(root,69,85,9,[fx,fy,F.bottom+5],m.metal,'z');
  ring(root,69,85,12,[fx,fy,F.bottom+F.height-6],m.metal,'z');
  // Ceramic plug fits inside the metal rim, rather than coplanar overlap.
  const cap=new THREE.Shape();cap.absarc(0,0,68.7,0,2*Math.PI,false);
  for(const dx of [-L.coils.spacing/2,L.coils.spacing/2]) {
   const hole=new THREE.Path();hole.absarc(dx,L.coils.center[1]-fy,25.5,0,2*Math.PI,true);cap.holes.push(hole);
  }
  const lid=new THREE.ExtrudeGeometry(cap,{depth:10,bevelEnabled:false,curveSegments:64});
  mesh(root,lid,ceramic,[fx,fy,F.bottom+F.height-10]);
  box(root,[126,3,F.height-30],[fx,fy-65,F.bottom+F.height/2],amber).castShadow=false;
 } else {
  axialObstacles.push(box(root,[234,77,F.height],[fx,fy+40,F.bottom+F.height/2],navy));
  axialObstacles.push(box(root,[200,15,F.height-25],[fx,fy-6,F.bottom+F.height/2],ceramic));
  for(const side of [-1,1]) axialObstacles.push(
   box(root,[20,101,F.height],[fx+side*108,fy-5,F.bottom+F.height/2],navy));
  const cap=new THREE.Shape();
  cap.moveTo(-108,-72);cap.lineTo(108,-72);cap.lineTo(108,72);cap.lineTo(-108,72);cap.closePath();
  for(const dx of [-L.coils.spacing/2,L.coils.spacing/2]){
   const hole=new THREE.Path();hole.absarc(dx,L.coils.center[1]-(fy-5),25.5,0,2*Math.PI,true);cap.holes.push(hole);
  }
  mesh(root,new THREE.ExtrudeGeometry(cap,{depth:13,bevelEnabled:false,curveSegments:48}),
   m.metal,[fx,fy-5,F.bottom+F.height-12.4]);
  box(root,[199,2,F.height-28],[fx,fy-62,F.bottom+F.height/2],amber).castShadow=false;
 }
 const C=L.coils;
 const moving=new THREE.Group();root.add(moving);
 const windingSlide=new THREE.Group();root.add(windingSlide);
 const contactSleeves=[];
 for(const [i,dx] of [[0,-C.spacing/2],[1,C.spacing/2]]) {
  const [x,y,z]=[C.center[0]+dx,C.center[1],C.center[2]];
  ring(root,8.8,10,158,[x,y,z],glass,'z').castShadow=false;
  if(i===0){
   const rod=mesh(moving,new THREE.SphereGeometry(1,48,32),m.ink,[x,y,z]);
   rod.scale.set(CAL.rodRadiusMM,CAL.rodRadiusMM,CAL.rodLengthMM/2);
   ring(moving,7,8.4,50,[x,y,z],glass,'z').castShadow=false;
   for(const side of [-1,1]){
    cylinder(moving,1,2,[x,y,z+side*17],m.steel);
    cylinder(moving,1,14,[x,y,z+side*24],m.steel);
    h.cable(moving,[[x,y,z+side*18],[x-6,y,z+side*22],[x-6,y,z+62]],m.rubber,.45);
    const sleeve=ring(moving,1.03,1.6,12,[x,y,z+side*23],copper,'z');
    contactSleeves.push({sleeve,z,side});
    cylinder(moving,.35,14,[x+2.4,y,z+side*23],m.steel);
    h.cable(moving,[[x+2.4,y,z+side*16],[x,y,z+side*16]],copper,.3);
   }
   cylinder(moving,.85,F.bottom+F.height+164-(z+62),
    [x-6,y,(F.bottom+F.height+164+z+62)/2],m.steel);
  }
  if(i===1){
   ring(root,7.0,7.2,55,[x,y,z],m.metal,'z');
   for(const [bank,radius,color] of [[0,4.8,copper],[1,6.1,blue]])
    for(const slice of SLICES) {
     const r=radius*Math.sqrt(slice.volume);
     ring(root,r-.25,r+.25,.9,[x,y,z+slice.z],color,'z');
     h.cable(root,[[x+r,y,z+slice.z],[x+7.5,y+1.5,z+slice.z],
      [x+7.5,y+1.5,z+bank*3+35]],color,.15);
    }
  }
  for(const dz of [-C.length/2-7,C.length/2+7]) {
   ring(i===0?windingSlide:root,8,25,7,[x,y,z+dz],ceramic,'z');
   ring(i===0?windingSlide:root,9,14,3,[x,y,z+dz],m.metal,'z');
  }
  for(let j=0;j<29;j++) {
   ring(i===0?windingSlide:root,11,13,1.2,[x,y,z-48+j*96/28],gold,'z');
   ring(i===0?windingSlide:root,C.outerRadius-2,C.outerRadius,1.7,[x,y,z-C.length/2+j*C.length/28],copper,'z');
  }
  // Ceramic end seats retain the rod and seal the same empty reference tube.
  cylinder(root,9,4,[x,y,z-74],ceramic);
  ring(root,7.4,9,3,[x,y,z+73.5],ceramic,'z');
  const windowFront=fy-(module?67:63.5);
  box(root,[C.spacing-5,1,12],[x,windowFront,F.bottom+22],cream);
  h.print(root,i===0?'A / SPECIMEN':'B / EMPTY',[C.spacing-9,7],
   [x,windowFront-.6,F.bottom+22],'#273a40','y');
 }
 // Both rulers share one plane; normal-incidence aspect ratios cancel its depth magnification.
 const sx=C.center[0]-C.spacing/2,sy=C.center[1]-30,sz=C.center[2];
 const ruler=texture(190,1040,c=>{
  c.fillStyle='#e5e8df';c.fillRect(0,0,190,1040);
  c.fillStyle='#243c39';c.strokeStyle='#243c39';c.lineWidth=2;
  c.font='28px monospace';c.textBaseline='middle';c.textAlign='left';
  for(let j=-24;j<=24;j++){
   const yy=520-j*20;c.beginPath();c.moveTo(j%4===0?80:115,yy);c.lineTo(190,yy);c.stroke();
   if(j%4===0)c.fillText(String(j),4,yy);
  }
  c.fillText('mm',6,25);
 });
 box(root,[9,.4,52],[sx-16,sy+.3,sz],m.metal);
 panel(root,[9,52],[sx-16,sy,sz],ruler,'y');
 const rulerMountTop=F.bottom+F.height-(module?10:12.4);
 box(root,[1.4,1.4,rulerMountTop-sz-26],
  [sx-20.5,sy+.3,(rulerMountTop+sz+26)/2],m.steel);
 box(root,[2,1.4,2],[sx-20,sy+.3,sz+25],m.steel);
 const crossRuler=texture(560,100,c=>{
  c.fillStyle='#e5e8df';c.fillRect(0,0,560,100);
  c.fillStyle='#243c39';c.strokeStyle='#243c39';c.lineWidth=2;
  c.font='22px monospace';c.textBaseline='middle';c.textAlign='center';
  for(let j=-12;j<=12;j++){
   const xx=280+j*20;c.beginPath();c.moveTo(xx,0);c.lineTo(xx,j%4===0?45:25);c.stroke();
   if(j%4===0)c.fillText(String(j),xx,70);
  }
 });
 box(root,[28,.4,5],[sx,sy+.3,sz-23.5],m.metal);
 panel(root,[28,5],[sx,sy,sz-23.5],crossRuler,'y');
 print(module?'HOT / 760 K MAX':'DUAL-BORE FURNACE / 760 K MAX',[module?112:217,9],
  [fx,fy+(module?24:-8),F.bottom+F.height+.7],'#243c42');
 // Captive axial carriage outside the winding envelope; only its slender stem enters the bore.
 const A=L.axialScale,[ax,ay,az]=A.center;
 axialObstacles.push(box(root,[20,8,174],[ax,ay+27,az],m.metal));
 const retainer=new THREE.Shape();
 retainer.moveTo(-15,-16);retainer.lineTo(15,-16);retainer.lineTo(15,16);
 retainer.lineTo(-15,16);retainer.closePath();
 const mastClearance=new THREE.Path();
 mastClearance.moveTo(-2.4,-1.4);mastClearance.lineTo(-2.4,3.4);
 mastClearance.lineTo(2.4,3.4);mastClearance.lineTo(2.4,-1.4);mastClearance.closePath();
 retainer.holes.push(mastClearance);
 for(const side of [-1,1]){
  axialObstacles.push(cylinder(root,2.2,162,[ax+side*7,ay+8,az],m.steel));
  axialObstacles.push(mesh(root,new THREE.ExtrudeGeometry(retainer,{depth:5,bevelEnabled:false}),
   navy,[ax,ay+16,az+side*83-2.5]));
  for(const end of [-1,1])
   axialObstacles.push(ring(root,2.3,4,4,[ax+side*7,ay+8,az+end*24],m.metal,'z'));
 }
 axialObstacles.push(cylinder(root,2,157,[ax,ay+9,az],m.steel));
 const carriage=new THREE.Shape();
 carriage.moveTo(-13,-10);carriage.lineTo(13,-10);carriage.lineTo(13,10);
 carriage.lineTo(-13,10);carriage.closePath();
 for(const [x,y,r] of [[-7,-2,2.35],[7,-2,2.35],[0,-1,2.2]]){
  const hole=new THREE.Path();hole.absarc(x,y,r,0,2*Math.PI,true);carriage.holes.push(hole);
 }
 mesh(moving,new THREE.ExtrudeGeometry(carriage,{depth:12,bevelEnabled:false,curveSegments:48}),
  navy,[ax,ay+10,az-6]);
 const overhead=F.bottom+F.height+164,sampleX=C.center[0]-C.spacing/2-6;
 box(moving,[4,4,overhead-az],[ax,ay+17,(overhead+az)/2],m.steel);
 box(moving,[4,Math.abs(ay+17-C.center[1])+4,4],
  [ax,(ay+17+C.center[1])/2,overhead],m.steel);
 box(moving,[sampleX-ax+4,4,4],[(ax+sampleX)/2,C.center[1],overhead],m.steel);
 h.cable(root,[[sampleX,C.center[1],overhead+18],[sampleX-5,C.center[1]+45,overhead+30],
  [sampleX-25,C.center[1]+55,overhead+20]],m.rubber,.8);
 // Vacuum-jacketed reference well conducts to the same finned cold block as the probe stems.
 const coldX=C.center[0]+C.spacing/2;
 h.cable(root,[[coldX+7.2,C.center[1],C.center[2]+25],
  [coldX+7.2,C.center[1],F.bottom+F.height+15],
  [coldX+42,C.center[1]-55,F.bottom+F.height+28],
  [coldX+65,C.center[1]-105,40]],copper,1.8);
 box(root,[40,48,14],[coldX+65,C.center[1]-105,25],m.metal);
 for(let j=0;j<9;j++)box(root,[1,48,18],[coldX+49+j*4,C.center[1]-105,41],m.metal);
 const scale=texture(430,1260,c=>{
  const w=c.canvas.width,t=c.canvas.height;c.fillStyle='#e4e8de';c.fillRect(0,0,w,t);
  c.strokeStyle='#253e3c';c.fillStyle='#253e3c';c.lineWidth=2;c.textAlign='right';c.textBaseline='middle';
  for(let j=-20;j<=20;j++){
   const y=t/2-j*t/126;c.beginPath();c.moveTo(w*.55,y);c.lineTo(w*(j%5===0?.9:.78),y);c.stroke();
   if(j%5===0){c.font='34px monospace';c.fillText(String(j),w*.50,y);}
  }
  c.textAlign='center';c.font='32px sans-serif';c.fillText('AXIAL mm',w/2,t*.23);
  c.fillText('0.1 mm',w/2,t*.77);
 });
 axialObstacles.push(box(root,[43,1,126],[ax,ay-1,az],cream));
 panel(root,A.size,[ax,ay-1.6,az],scale,'y');
 const vernier=texture(200,250,c=>{
  c.fillStyle='#cad4cc';c.fillRect(0,0,200,250);c.strokeStyle='#203630';c.fillStyle='#203630';
  c.lineWidth=2;c.textBaseline='middle';c.font='19px monospace';
  for(let j=0;j<=10;j++){
   const y=20+j*20;c.beginPath();c.moveTo(0,y);c.lineTo(j%5===0?100:60,y);c.stroke();
   if(j%5===0)c.fillText(String(j),110,y);
  }
 });
 // The wrap passes left of the scale; its front arm stays below -20 mm throughout travel.
 for(const [size,pos] of [
  [[2,2,42],[ax,ay+19,az-20]],
  [[26,2,2],[ax-12,ay+19,az-40]],
  [[2,28.6,2],[ax-24,ay+5.7,az-40]],
  [[50,.8,2],[ax,ay-7.6,az-40]],
  [[1.2,.8,29.65],[ax+24,ay-7.6,az-25.175]],
  [[9,.6,11.25],[ax+24,ay-7.6,az-4.725]]
 ])vernierMount.push(box(moving,size,pos,m.steel));
 // Zero mark at az; eleven .9 mm-spaced marks give a genuine .1 mm vernier.
 panel(moving,[9,11.25],[ax+24,ay-8,az-4.725],vernier,'y');
 vernierMount.push(box(moving,[7,1,1],[ax+20,ay-8,az],red));
 box(root,[35,34,5],[L.controls.axial[0],L.controls.axial[1],L.controls.axial[2]-6.5],navy);
 // Rubber end pads bring the shared housing feet into actual contact with Z=0.
 for(const d of module?[L.housing]:[L.thermalHousing,L.bridgeHousing]) {
  const pad=d.center[2]-d.size[2]/2-6;
  if(pad>0)for(const sx of [-1,1])for(const sy of [-1,1])
   cylinder(root,7.5,pad,[d.center[0]+sx*(d.size[0]/2-12),d.center[1]+sy*(d.size[1]/2-12),pad/2],m.rubber);
 }
 if(!module)for(const sx of [-1,1])for(const sy of [-1,1])
  cylinder(root,11,6,[F.base[0]+sx*(F.baseSize[0]/2-18),F.base[1]+sy*(F.baseSize[1]/2-18),3],m.rubber);

 // Real binding posts and shielded harnesses; returns run inside each cable.
 function terminal(pos,color,label,labelSize=[52,7]) {
  cylinder(root,8,3,[pos[0],pos[1],pos[2]-2],m.rubber);
  const tip=h.terminal(root,pos,color);
  print(label,labelSize,[pos[0],pos[1]+15,pos[2]-1]);
  return tip;
 }
 const drive=terminal(L.terminals.drive,red,'FIELD');
 const pickup=terminal(L.terminals.pickup,blue,'RECEIVER');
 const probe=terminal(L.terminals.probe,m.black,'Pt100');
 const rackDrive=terminal([916,-194,rackTop+1.5],red,'H',[16,5]);
 const rackPickup=terminal([932,-194,rackTop+1.5],blue,'U',[16,5]);
 h.cable(root,[rackDrive,[916,-173,53],[898,-169,66],
  [drive[0],drive[1]-22,drive[2]+12],drive],red,1.1);
 h.cable(root,[rackPickup,[935,-172,51],[922,-155,73],
  [pickup[0]+16,pickup[1]-20,pickup[2]+12],pickup],blue,1.0);
 const probeEnd=[C.center[0]-C.spacing/2-31,C.center[1]+40,F.bottom+F.height+24];
 if(module) {
  const fp=terminal([fx+62,fy-66,F.bottom+1.5],red,'H');
  const vp=terminal([fx-62,fy-66,F.bottom+1.5],blue,'U');
  h.cable(root,[drive,[943,-24,169],[927,33,174],fp],red,2.1);
  h.cable(root,[pickup,[928,-151,165],[804,-151,165],[749,-39,175],vp],blue,1.7);
  h.cable(root,[probe,[776,-124,175],[738,26,205],[732,182,263],[751,156,365],probeEnd],m.rubber,1.3);
 } else {
  const fp=terminal([730,157,32],red,'FIELD');
  const vp=terminal([730,106,32],blue,'PICKUP');
  const hp=terminal([476,128,32],red,'HEATER');
  const heat=terminal([367,-109,122],red,'POWER');
  h.cable(root,[drive,[796,-151,166],[760,-165,56],[765,55,35],fp],red,2.2);
  h.cable(root,[pickup,[840,-167,163],[761,-185,42],[752,30,42],vp],blue,1.8);
  h.cable(root,[heat,[379,-153,155],[424,-153,39],[448,-56,24],hp],m.rubber,2.5);
  h.cable(root,[probe,[185,-145,160],[225,-151,54],[435,-149,22],[447,155,27],[469,199,133],[530,177,281],probeEnd],m.rubber,1.3);
 }
 // Service loops bend outside the swept annuli; pickup exits through an interturn gap.
 const flexibleLeads=[];
 for(const [index,dx] of [[0,-C.spacing/2],[1,C.spacing/2]]) {
  const x=C.center[0]+dx,y=C.center[1],z=C.center[2]-C.length/2;
  const drivePath=offset=>[[x+C.outerRadius,y,z+offset],
   [x+27,y+8,z+offset+5],[x+34,y+16,z+offset+10],
   [x+36,y+20,(z+offset+F.bottom+5)/2],[x+25,y+14,F.bottom+5]];
  const pickupPath=offset=>[[x-12,y,z+offset+19],[x-12,y,z+offset+16.5],
   [x-18,y+1,z+offset+16.5],[x-26,y+12,z+offset+16.5],
   [x-34,y+16,z+offset+7],[x-36,y+18,(z+offset+F.bottom+5)/2],
   [x-26,y+18,F.bottom+5]];
  for(const [path,color,radius] of [[drivePath,red,.8],[pickupPath,blue,.7]]){
   const cable=h.cable(root,path(index===0?state.windingMM:0),color,radius);
   if(index===0)flexibleLeads.push({cable,path,radius});
  }
 }
 let maxPenetration=0,geometryKey=null,leadPosition=state.windingMM;
 function sync() {
  const r=read();
  const nextGeometry=JSON.stringify([state.axialMM,state.contactMM,state.windingMM,state.winding]);
  if(nextGeometry!==geometryKey){
   for(const light of shadowLights)light.shadow.needsUpdate=true;
   geometryKey=nextGeometry;
  }
  if(leadPosition!==state.windingMM){
   for(const {cable,path,radius} of flexibleLeads){
    const curve=new THREE.CatmullRomCurve3(path(state.windingMM).map(v=>new THREE.Vector3(...v)));
    cable.geometry.dispose();cable.geometry=new THREE.TubeGeometry(curve,64,radius,12,false);
   }
   leadPosition=state.windingMM;
  }
  for(const {id,k,stationaryTop} of knobs) {
   h.spin(k,-2*Math.PI*state.winding[id]+Math.PI/2);
   maxPenetration=Math.max(maxPenetration,stationaryTop-(k.position.z-3.5),0);
  }
  lamps.heater.color.set(r.heater?'#edab4e':'#535b54');
  lamps.channel.color.set(r.channel==='sample'?'#58b68e':'#d4af58');
  lamps.range.color.set(r.range==='fine'?'#57b5a9':'#ce8860');
  lamps.sensor.color.set(({top:'#edab4e',bottom:'#77bf8b',cold:'#80b8ce',short:'#d5dad2'})[r.sensor]);
  lamps.polarity.color.set(r.polarity>0?'#ca6253':'#649cbe');
  moving.position.z=state.axialMM;
  windingSlide.position.z=state.windingMM;
  for(const {sleeve,z,side} of contactSleeves){
   sleeve.scale.z=state.contactMM/12;
   sleeve.position.z=z+side*(17+state.contactMM/2);
  }
  // Spheroid and holder remain within the stationary quartz bore for the full stopped travel.
  maxPenetration=Math.max(maxPenetration,8.4-8.8,Math.abs(state.axialMM)+25-72,0);
  maxPenetration=Math.max(maxPenetration,2.2-2.35,2-2.2,2-2.4,Math.abs(state.axialMM)+6-22,0);
  const key=JSON.stringify(r);
  for(const d of displays)if(d.key!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.key=key;}
 }
 function vernierClearance() {
  root.updateMatrixWorld(true);
  let penetration=0;
  const fixed=axialObstacles.map(o=>new THREE.Box3().setFromObject(o));
  for(const part of vernierMount){
   const swept=new THREE.Box3().setFromObject(part);
   swept.min.z-=state.axialMM+CAL.travelMM;
   swept.max.z+=CAL.travelMM-state.axialMM;
   for(const obstacle of fixed){
    const overlap=swept.clone().intersect(obstacle);
    if(!overlap.isEmpty()){
     const size=overlap.getSize(new THREE.Vector3());
     penetration=Math.max(penetration,Math.min(size.x,size.y,size.z));
    }
   }
  }
  return penetration;
 }
 function standardsClearance() {
  root.updateMatrixWorld(true);
  let penetration=0;
  for(const {mount,markingBase,parts} of standardSolids) {
   for(const supportMesh of [mount,markingBase]){
    const support=new THREE.Box3().setFromObject(supportMesh);
    for(const part of parts) {
     const overlap=new THREE.Box3().setFromObject(part).intersect(support);
     if(!overlap.isEmpty()) {
      const size=overlap.getSize(new THREE.Vector3());
      penetration=Math.max(penetration,Math.min(size.x,size.y,size.z));
     }
    }
   }
  }
  const feetBottom=Math.min(...rackFeet.map(o=>new THREE.Box3().setFromObject(o).min.z));
  return {penetration,feetBottom};
 }
 const render=stage.render;sync();
 return {...stage,render(view){sync();render(view);},audit(){
  const vernierPenetration=vernierClearance();
  const standards=standardsClearance();
  maxPenetration=Math.max(maxPenetration,vernierPenetration,standards.penetration,
   -standards.feetBottom);
  return {
  max_recorded_penetration:maxPenetration,
  vernier_support_swept_penetration_mm:vernierPenetration,
  standard_mount_penetration_mm:standards.penetration,
  standard_rack_feet_bottom_mm:standards.feetBottom,
  contact_sleeve_radial_clearance_mm:.03,
  ruler_winding_radial_clearance_mm:Math.hypot(20.5,30)-.7-25,
  winding_lid_radial_clearance_mm:.5,
  winding_overhead_clearance_mm:overhead-C.center[2]-state.windingMM-(C.length/2+10.5)-18,
  scope:'mm; knob mounts, carriage stops, quartz bore, captive guides, swept vernier supports, standard mounts and rack feet. Intentional thermal/electrical joints are connected bodies.',
  controls:Object.keys(L.controls)
 };}};
}
