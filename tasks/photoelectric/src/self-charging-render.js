import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,LINES,COLORS,STOP_ANGLES,rad,lineAngle,position,mechanicalAudit} from './self-charging-geometry.js';
import {meterReading,erf} from './self-charging-physics.js';
export {FRONT,meterView,opticsView,headView,chartView} from './self-charging-geometry.js';

export function makeSelfChargingRenderer(canvas,s,renderSize=[2560,1440]) {
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,mesh,texture,panel,register}=stage;
 const h=hardware(stage),cream=stage.mat('#e8e4d7'),navy=stage.mat('#254c63',.45),red=stage.mat('#a7352e'),gold=stage.mat('#bb9946',.7);
 const glass=stage.mat('#b9d8df',.1,.15);Object.assign(glass,{transparent:true,opacity:.22,depthWrite:false});
 const film=stage.mat('#77adba',.35,.19);Object.assign(film,{transparent:true,opacity:.35,depthWrite:false});
 box(root,[1040,650,24],[435,-45,-21],m.bench);
 box(root,[1020,12,25],[435,274,-13],m.black);
 function post(x,y,height,width=36){cylinder(root,7,height+1,[x,y,(height-1)/2],m.steel);box(root,[width,54,8],[x,y,-5],m.black);for(const dx of [-width/2+8,width/2-8])stage.bolt(root,[x+dx,y,-.5],2.3);}
 // Prewarmed line lamp, collimator, translating shutter and real slit jaws.
 post(142,G.axisY,144,80);box(root,[136,74,82],[136,G.axisY,G.axisZ],navy);
 for(let x=80;x<186;x+=8)box(root,[2,75,55],[x,G.axisY,G.axisZ],m.metal);
 h.print(root,'Hg  LINE LAMP',[104,10],[137,62,205],'#edf2ec','y');
 cylinder(root,21,46,[226,G.axisY,G.axisZ],m.black,'x');ring(root,15,22,5,[250,G.axisY,G.axisZ],m.metal,'x');
 const lampWindow=cylinder(root,15,1,[250.5,G.axisY,G.axisZ],glass,'x');
 post(283,G.axisY,165);box(root,[8,65,6],[283,118,168],m.metal);
 const shutter=box(root,[2,30,26],[283,G.axisY,G.axisZ],m.black);
 post(326,G.axisY,168.5);
 for(const z of [171,199])box(root,[8,48,5],[326,G.axisY,z],m.black);
 for(const y of [77,123])box(root,[8,5,28],[326,y,G.axisZ],m.black);
 const jawL=box(root,[4,14,23],[326,89,G.axisZ],m.metal),jawR=box(root,[4,14,23],[326,111,G.axisZ],m.metal);
 h.print(root,'SLIT',[35,6],[326,75,150],'#253444','y');
 post(G.gratingX,G.axisY,160,78);
 // A transmissive grating in a rectangular frame, perpendicular to the lamp.
 for(const y of [77,123])box(root,[5,5,45],[G.gratingX,y,G.axisZ],m.black);
 for(const z of [162.5,207.5])box(root,[5,50,5],[G.gratingX,G.axisY,z],m.black);
 box(root,[.6,42,40],[G.gratingX,G.axisY,G.axisZ],glass);
 // The 0.833-µm groove pitch is below mesh/pixel resolution; do not draw
 // millimetre-sized opaque bars in the optical aperture as fake grooves.
 const gratingSurface=texture(256,256,c=>{c.fillStyle='#a2bac5';c.fillRect(0,0,256,256);for(let i=0;i<256;i+=2){c.fillStyle=i%4?'#9bb8c9':'#becad0';c.fillRect(i,0,1,256);}});
 const coating=panel(root,[40,38],[G.gratingX-.32,G.axisY,G.axisZ],gratingSurface,'x');
 if(coating){coating.material.transparent=true;coating.material.opacity=.25;coating.userData.ignoreRay=true;}
 h.print(root,'1200 lines / mm',[104,8],[G.gratingX,72,149],'#293d4c','y');
 cylinder(root,48,13,[G.gratingX,G.axisY,13],navy);
 ring(root,10.1,42,3,[G.gratingX,G.axisY,22],m.metal,'z');
 cylinder(root,10,21,[G.gratingX,G.axisY,21],m.steel);
 // Circular carriage rail: the stop cylinders touch the circular foot at the
 // mechanical limits, never the optical barrel or the lower radial arm.
 const arc=new THREE.Shape(),amin=rad(-STOP_ANGLES[1]-3),amax=rad(-STOP_ANGLES[0]+3);
 arc.absarc(0,0,G.radius+19,amin,amax,false);arc.absarc(0,0,G.radius-19,amax,amin,true);arc.closePath();
 const arcGeometry=new THREE.ExtrudeGeometry(arc,{depth:5,bevelEnabled:false,curveSegments:120});
 mesh(root,arcGeometry,m.black,[G.gratingX,G.axisY,24]);
 for(const a of STOP_ANGLES)cylinder(root,G.stopRadius,12,position(a,G.radius,G.railZ),gold);
 for(let a=21;a<=49;a+=.5){
  const g=new THREE.Group();root.add(g);g.position.set(G.gratingX,G.axisY,30);g.rotation.z=-rad(a);
  const major=Number.isInteger(a);box(g,[major?12:6,.45,.3],[G.radius+10,0,0],cream);
  if(a%2===0)h.print(g,String(a),[14,7],[G.radius+35,0,0.5],'#263d4a');
 }
 const arm=new THREE.Group();root.add(arm);arm.position.set(G.gratingX,G.axisY,0);
 box(arm,[G.radius,13,7],[G.radius/2,0,25],navy);
 cylinder(arm,G.footRadius,8,[G.radius,0,G.railZ],m.metal);
 cylinder(arm,12,3,[G.radius,0,30.5],gold); // sliding bearing pad on rail
 cylinder(arm,7,115,[G.radius,0,97.5],m.steel);
 box(arm,[71,40,7],[G.radius+22,0,157],m.black);
 for(const x of [G.radius+12,G.radius+50])box(arm,[8,20,9.5],[x,0,165.25],m.black);
 // Front and rear faces of a 10-mm bored throat, then an evacuated collector /
 // cathode pair. Emitting surface is at R+18, collector at R+17.2 mm.
 const throat=ring(arm,G.pupilRadius,14,G.throatLength,[G.radius+G.throatLength/2,0,G.axisZ],m.black,'x');
 cylinder(arm,G.pupilRadius,.3,[G.radius+G.throatLength+.15,0,G.axisZ],glass,'x');
 ring(arm,11,15,4,[G.radius+12,0,G.axisZ],m.metal,'x');
 cylinder(arm,13,39,[G.radius+31.5,0,G.axisZ],glass,'x');
 const collector=cylinder(arm,G.collectorRadius,.08,[G.radius+G.cathodeDepth-G.gap-.04,0,G.axisZ],film,'x');
 ring(arm,G.collectorRadius,10,.8,[G.radius+G.cathodeDepth-G.gap,0,G.axisZ],gold,'x');
 const cathode=cylinder(arm,G.cathodeRadius,1,[G.radius+G.cathodeDepth+.5,0,G.axisZ],m.black,'x');
 ring(arm,G.cathodeRadius+.1,7,1,[G.radius+G.cathodeDepth+.5,0,G.axisZ],cream,'x');
 for(const y of [-7,7])cylinder(arm,.8,30,[G.radius+33,y,G.axisZ],m.steel,'x');
 ring(arm,11,15,4,[G.radius+50,0,G.axisZ],m.black,'x');
 box(arm,[25,35,35],[G.radius+64.5,0,G.axisZ],navy);
 h.print(arm,'GUARDED HEAD',[62,6],[G.radius+42,-20.2,158],'#dae7e8','y');
 h.print(arm,'A     K',[21,5],[G.radius+19,-10,202],'#172d3d');
 const rayMeshes=[],spots=[];
 function beam(color,start,end,r=.7){
  const material=new THREE.MeshBasicMaterial({color,transparent:true,opacity:.17,depthWrite:false});
  const o=mesh(root,new THREE.CylinderGeometry(r,r,1,16),material);o.userData.ignoreRay=true;o.castShadow=false;
  function set(a,b){const p=new THREE.Vector3(...a),q=new THREE.Vector3(...b),d=q.clone().sub(p);o.position.copy(p.add(q).multiplyScalar(.5));o.scale.y=d.length();o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),d.normalize());}
  set(start,end);return {object:o,set};
 }
 const incident=beam('#cad4f6',[251,G.axisY,G.axisZ],[G.gratingX,G.axisY,G.axisZ],1.05);
 for(let i=0;i<LINES.length;i++){
  const a=lineAngle(LINES[i]),card=new THREE.Group();root.add(card);card.position.set(...position(a,G.radius+94));card.rotation.z=-rad(a);
  box(card,[3,18,56],[0,0,0],cream);const t=texture(128,320,c=>{c.fillStyle='#e8e4d7';c.fillRect(0,0,128,320);const grad=c.createRadialGradient(64,160,0,64,160,65);grad.addColorStop(0,COLORS[i]);grad.addColorStop(1,'#e8e4d7');c.fillStyle=grad;c.fillRect(0,0,128,320);});
  const spot=panel(card,[16,40],[-1.6,0,0],t,'x');if(spot){spot.userData.ignoreRay=true;spots.push(spot);}
  const label=h.print(card,LINES[i]+' nm',[16,5],[-1.6,0,23],COLORS[i],'x');if(label)label.scale.x=-1;
  cylinder(card,2.5,162.5,[0,0,-109.25],m.metal);
  box(card,[16,14,7],[0,0,-190.5],m.black);
  rayMeshes.push(beam(COLORS[i],[G.gratingX,G.axisY,G.axisZ],position(a,G.radius+92)));
 }
 // Zero order is dumped, rather than reaching the phototube.
 post(G.gratingX+92,G.axisY,163.5);
 box(root,[8,42,43],[G.gratingX+92,G.axisY,G.axisZ],m.black);
 h.print(root,'0 ORDER DUMP',[82,7],[G.gratingX+92,78,155],'#273c48','y');
 const meter=new THREE.Group();root.add(meter);meter.position.set(350,-244,85);
 h.housing(meter,[350,140,150],[0,0,0],navy,7);
 box(meter,[342,1,142],[0,-70.7,0],cream);
 h.print(meter,'SELF-CHARGING  /  ELECTROMETER',[312,8],[0,-71.4,65],'#203d4e','y');
 h.print(meter,'V   A − K    /    ±5 V',[148,7],[-83,-71.4,51],'#243c43','y');
 h.print(meter,'GONIOMETER  /  deg',[134,7],[91,-71.4,51],'#243c43','y');
 const vtex=texture(1100,300,()=>{}),atex=texture(1000,320,()=>{}),stex=texture(1600,110,()=>{});
 for(const [pos,size,tex] of [[[-83,-71.5,25],[154,43],vtex],[[91,-71.5,25],[133,43],atex],[[0,-71.5,-12],[314,17],stex]]){
  box(meter,[size[0]+4,1,size[1]+4],[pos[0],pos[1]+.4,pos[2]],m.black);
  const p=panel(meter,size,[pos[0],pos[1]-.3,pos[2]],tex,'y');if(p)p.castShadow=false;
 }
 const controls={};
 function knob(id,x,r){const k=stage.knob(meter,[x,-80,-39],r,'y');controls[id]=k;register(id,k,['turn']);return k;}
 knob('arm:coarse',32,13);knob('arm:fine',88,9);knob('source:slit',143,9);
 const buttons={};
 for(const [id,x,color] of [['head:reset',-135,red],['source:shutter',-81,gold],['source:power',-27,navy]]){
  cylinder(meter,10,3,[x,-74,-39],m.metal,'y');const b=cylinder(meter,8,5,[x,-78,-39],color,'y');register(id,b,['press']);buttons[id]=b;
 }
 for(const [text,x] of [['RESET',-135],['SHUTTER',-81],['Hg ON',-27],['COARSE',32],['FINE',88],['SLIT',143]])h.print(meter,text,[47,6],[x,-71.5,-61],'#263f4e','y');
 for(const [text,x] of [['latch',-135],['latch',-81],['lamp',-27],['2 deg/rev',32],['0.1 deg/rev',88],['1 mm/rev',143]])h.print(meter,text,[47,4.5],[x,-71.5,-69],'#3a505a','y');
 h.cable(root,[[350,-173,55],[350,-130,8],[409,-5,10],[420,73,30]],m.rubber,2.1);
 const redWire=h.cable(root,[[760,-25,185],[822,-92,85],[780,-148,-5],[540,-166,0],[470,-173,110]],red,1.6);
 const blackWire=h.cable(root,[[760,-30,178],[828,-96,80],[795,-157,-5],[560,-174,0],[488,-173,110]],m.rubber,1.6);
 h.print(meter,'A     K',[37,6],[129,64,62],'#e9eddf');
 // Native calibration plate: wavelengths / grating angles, not specimen data.
 box(root,[148,186,4],[82,-202,-7],navy);
 const chart=texture(1100,1400,c=>{
  c.fillStyle='#f0ecdc';c.fillRect(0,0,1100,1400);c.textAlign='center';c.fillStyle='#203c49';
  c.font='bold 65px sans-serif';c.fillText('Hg  /  FIRST ORDER',550,110);
  c.font='45px sans-serif';c.fillText('GRATING  1200 lines/mm',550,185);c.fillText('CALIBRATED LINE ANGLES',550,260);
  c.font='42px sans-serif';c.fillText('LINE / nm              θ / deg',550,355);
  LINES.forEach((nm,i)=>{c.fillStyle=COLORS[i];c.fillRect(55,404+i*112,26,67);c.fillStyle='#203c49';c.font='bold 61px monospace';c.fillText(nm.toFixed(1).padStart(5)+'      '+lineAngle(nm).toFixed(3),570,462+i*112);});
  c.font='48px sans-serif';c.fillText('INPUT  + : A      − : K',550,1030);
  c.font='40px sans-serif';c.fillText('C = 82 pF     Rin = 200 TΩ',550,1130);c.fillText('RESET bleed = 1 GΩ',550,1200);
  c.font='32px sans-serif';c.fillText('V RANGE ±5 V  /  RES 0.0001 V',550,1280);c.fillText('ANGLE RES 0.001 deg',550,1335);
 });
 const chartFace=panel(root,[144,182],[82,-202,-4.8],chart);if(chartFace)chartFace.castShadow=false;
 let displayKey='',wireAngle=NaN;
 function draw(){
  if(!vtex)return;const r=meterReading(s),key=JSON.stringify(r)+':'+s.shutterPosition.toFixed(2);
  if(key===displayKey)return;displayKey=key;
  let c=vtex.canvas.getContext('2d');c.fillStyle='#b8d0b6';c.fillRect(0,0,1100,300);c.fillStyle='#183c30';c.textAlign='center';
  c.font='bold 186px monospace';c.fillText(r.overload?'OL':(r.volts<0?'−':'+')+Math.abs(r.volts).toFixed(4),550,209,1050);
  c.font='37px sans-serif';c.fillText('V   •   INPUT IS NOT A BIAS SUPPLY',550,274);vtex.texture.needsUpdate=true;
  c=atex.canvas.getContext('2d');c.fillStyle='#c3d5d8';c.fillRect(0,0,1000,320);c.fillStyle='#173748';c.textAlign='center';
  c.font='bold 151px monospace';c.fillText(r.angle.toFixed(3)+'°',500,181,940);
  c.font='47px sans-serif';c.fillText('SET '+r.angleSet.toFixed(3)+'°  /  '+(r.moving?'MOVING':'READY'),500,274,970);atex.texture.needsUpdate=true;
  c=stex.canvas.getContext('2d');c.fillStyle='#d7decc';c.fillRect(0,0,1600,110);c.fillStyle='#263d37';c.textAlign='center';c.font='51px sans-serif';
  const shutterMoving=Math.abs(s.shutterPosition-(s.shutter?G.shutterClosed:G.shutterOpen))>1e-7;
  c.fillText((s.reset?'RESET CLOSED':'OPEN CIRCUIT')+'  |  '+(shutterMoving?'SHUTTER MOVING':s.shutter?'DARK':'LIGHT')+'  |  Hg '+(s.power?'ON':'OFF')+'  |  SLIT '+r.slitWidth.toFixed(2)+' mm',800,76,1570);stex.texture.needsUpdate=true;
 }
 function updateWire(o,offset){
  const p=position(s.angle,G.radius+78,G.axisZ+offset),points=[p,[821+offset,-91,85],[790+offset,-155,-4],[547+offset,-164,0],[479+offset,-173,110]];
  const geometry=new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(p=>new THREE.Vector3(...p))),64,1.6,10,false);
  o.geometry.dispose();o.geometry=geometry;
 }
 function render(view){
  arm.rotation.z=-rad(s.angle);shutter.position.y=G.axisY+s.shutterPosition+G.shutterWidth/2;
  jawL.position.y=G.axisY-s.slitWidth/2-7;jawR.position.y=G.axisY+s.slitWidth/2+7;
  for(const [id,pitch,value] of [['arm:coarse',G.coarsePitch,s.angleSet],['arm:fine',G.finePitch,s.angleSet],['source:slit',G.slitPitch,s.slitWidth]])h.spin(controls[id],-value/pitch*Math.PI*2);
  buttons['head:reset'].position.y=s.reset?-75.5:-78;buttons['source:shutter'].position.y=s.shutter?-75.5:-78;
  buttons['source:power'].position.y=s.power?-75.5:-78;
  const l=-s.slitWidth/2,u=s.slitWidth/2,b=s.shutterPosition,e=b+G.shutterWidth;
  const integral=(x,y)=>y>x?(erf(Math.SQRT2*y/G.beamWaist)-erf(Math.SQRT2*x/G.beamWaist))/2:0;
  const flux=s.power?integral(l,Math.min(u,b))+integral(Math.max(l,e),u):0;
  incident.object.visible=flux>1e-8;incident.object.material.opacity=.10+.13*flux;
  for(let i=0;i<LINES.length;i++){
   const delta=rad(s.angle-lineAngle(LINES[i]));let end=G.radius+92;
   if(Math.abs(G.radius*Math.tan(delta))<14){
    const pass=Math.abs((G.radius+G.throatLength)*Math.tan(delta))<G.pupilRadius;
    end=(pass?G.radius+G.cathodeDepth:G.radius)/Math.cos(delta);
   }else if(Math.abs((G.radius+65)*Math.tan(delta))<17.5)end=(G.radius+52.5)/Math.cos(delta);
   rayMeshes[i].set([G.gratingX,G.axisY,G.axisZ],position(lineAngle(LINES[i]),end));
   rayMeshes[i].object.visible=flux>1e-8;rayMeshes[i].object.material.opacity=.08+.15*flux;
   if(spots[i]){spots[i].material.transparent=true;spots[i].material.opacity=flux>1e-8&&end>G.radius+90?1:.08;}
  }
  if(wireAngle!==s.angle){wireAngle=s.angle;updateWire(redWire,8);updateWire(blackWire,-8);}
  draw();stage.render(view);
 }
 return {...stage,render,audit:()=>mechanicalAudit(s),objects:{arm,shutter,jawL,jawR,throat,collector,cathode,lampWindow,controls,buttons}};
}
