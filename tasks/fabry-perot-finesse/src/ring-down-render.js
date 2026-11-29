import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {RD} from './ring-down-geometry.js';
import {modeRadii,clamp} from './ring-down-physics.js';
import {text,drawRingScope,drawLengthReadout,drawTuneReadout} from './ring-down-displays.js';

export function makeRingDownRenderer(canvas,state,renderSize,read){
 const stage=createStage(canvas,{renderSize}),h=hardware(stage),L=RD.layout;
 const {root,materials:m,box,cylinder,ring,texture,panel}=stage;
 const navy=stage.mat('#283c57',.48,.37),face=stage.mat('#e3e9e8',.12,.64);
 const teal=stage.mat('#247f7c',.48,.34),gold=stage.mat('#cfa353',.55,.3);
 const red=stage.mat('#aa5145',.23,.46),green=stage.mat('#459d7e',.25,.43);
 const knobs={},displays=[];
 const label=(s,size,pos,color='#284154',axis='z')=>h.print(root,s,size,pos,color,axis);
 box(root,RD.table.size,RD.table.center,m.bench);
 box(root,[1310,12,24],[655,370,-7],m.black);
 for(let x=20;x<1310;x+=50)for(let y=80;y<352;y+=50)cylinder(root,1.7,.3,[x,y,.18],m.ink);
 function enclosure(center,size,title){
  h.housing(root,size,center,navy,10);const z=center[2]+size[2]/2;
  box(root,[size[0]-6,size[1]-6,2],[center[0],center[1],z+1],face);
  label(title,[size[0]-28,8],[center[0],center[1]+size[1]/2-9,z+2.2]);
 }
 enclosure(L.console,L.consoleSize,'TRANSIENT STORAGE OSCILLOSCOPE / EXTERNAL OPTICAL TRIGGER');
 enclosure(L.controller,L.controllerSize,'CAVITY FINE DRIVER / TRAVELLING MICROSCOPE');
 function display(pos,size,w,height,draw){
  box(root,[size[0]+7,size[1]+7,2],pos,m.black);
  const t=texture(w,height,()=>{}),p=panel(root,size,[pos[0],pos[1],pos[2]+1.1],t);
  if(p)p.castShadow=false;if(t)displays.push({t,draw,last:''});
 }
 display(L.screen,L.screenSize,RD.scope.width,RD.scope.height,drawRingScope);
 display(L.lengthScreen,L.lengthScreenSize,1000,300,drawLengthReadout);
 display(L.tuneScreen,L.tuneScreenSize,1000,184,drawTuneReadout);
 const specs={traverse:[22,'TRAVERSE','60 mm / turn'],tune:[24,'FINE PZT','0.200 V / turn'],cursor:[23,'TIME CURSOR','2.50 us / turn'],timebase:[23,'TIME / DIV','1 range / turn'],trigger:[22,'CH2 TRIGGER','0.10 V / turn']};
 for(const [id,[radius,title,pitch]] of Object.entries(specs)){
  const p=L.controls[id];cylinder(root,radius+3,2,[p[0],p[1],p[2]-6],m.metal);
  for(let i=0;i<20;i++){const a=i*Math.PI/10;const o=box(root,[.65,2,.1],[p[0]+(radius+2)*Math.sin(a),p[1]+(radius+2)*Math.cos(a),p[2]-4.95],m.ink);o.rotation.z=-a;}
  const k=h.dialKnob(root,p,radius);knobs[id]=k;stage.register(id,k,['turn']);
  label(title,[98,8],[p[0],p[1]-radius-12,p[2]-7.6]);label(pitch,[105,6.4],[p[0],p[1]-radius-24,p[2]-7.6]);
 }
 for(const [id,title,color] of [['drive','DRIVE ON / OFF',gold],['arm','SINGLE ARM',green],['clear','CLEAR',red]]){
  const p=L.controls[id];cylinder(root,12,4,[p[0],p[1],p[2]-4],m.metal);
  const b=cylinder(root,9,4,p,color);stage.register(id,b,['press']);
  label(title,[99,8],[p[0],p[1]-30,p[2]-6.6]);
 }
 label('60 dB EXT. | tau(E) 20 ns',[161,6.5],[381,-285,136.4]);
 label('400 MS/s max | 1 mV ADC | falling CH2 trigger',[360,7.3],[1025,-314,158.4]);

 box(root,L.railSize,L.rail,m.black);
 for(const x of [122,1160])box(root,[35,95,15],[x,L.opticsY,7.5],m.rubber);
 for(const dy of [-39,39])box(root,[1180,6,3],[L.rail[0],L.opticsY+dy,40.5],m.metal);
 const oy=L.opticsY,oz=L.axisZ,railTop=39;
 function foot(x,top,width=40){
  box(root,[width,67,8],[x,oy,railTop+4],m.metal);
  for(const dy of [-26,26])stage.bolt(root,[x,oy+dy,railTop+8.6],2.4);
  cylinder(root,7,top-47,[x,oy,(top+47)/2],m.steel);
 }
 foot(91,oz-19,65);cylinder(root,19,132,[91,oy,oz],teal,'x');
 ring(root,3.5,20,7,[153.5,oy,oz],m.black,'x');
 label('1064 nm CW / TEM00',[124,10],[91,oy,oz+19.4],'#e1efde');
 foot(180,oz-12,23);ring(root,3.8,12,22,[181,oy,oz],m.black,'x');label('ISO',[27,7],[181,oy,oz+12.4]);
 foot(239,oz-22,58);box(root,[70,48,44],[239,oy,oz],navy);
 for(const x of [204,274])ring(root,4.1,12,4,[x,oy,oz],m.black,'x');
 label('DUAL EOM',[67,9],[239,oy+5,oz+22.4],'#d6eddf');
 label('60 dB / 20 ns',[67,6],[239,oy-12,oz+22.4],'#d6eddf');
 const eomIn=h.terminal(root,[242,oy-13,oz+22],m.black);
 const eomOut=h.terminal(root,[451,-172,136],gold);
 h.cable(root,[eomOut,[480,-100,80],[480,53,25],[284,111,74],eomIn],m.rubber,1.7);

 const fx=L.datumX+state.mechanics.mirror1Mm,initialGap=state.mechanics.mirror2Mm-state.mechanics.mirror1Mm;
 const rear=fx+initialGap;
 box(root,[72,86,8],[fx-9,oy,railTop+4],teal);
 box(root,[97,86,8],[rear+24,oy,railTop+4],navy);
 for(const x of [fx-5,rear+29])cylinder(root,8,58,[x,oy,76],m.steel);
 for(const x of [fx-31,rear+65])for(const dy of [-34,34])stage.bolt(root,[x,oy+dy,47.6],2.5);
 ring(root,12.2,30,7,[fx-5,oy,oz],m.black,'x');
 const glass=stage.mat('#73b6c5',.58,.15);glass.transparent=true;glass.opacity=.6;glass.depthWrite=false;
 cylinder(root,12.7,3.7,[fx-1.9,oy,oz],glass,'x');ring(root,12.15,14.4,1,[fx-.4,oy,oz],m.metal,'x');
 function coating(parent,sign,pos){
  const vertices=[],indices=[],rings=12,segments=64;
  for(let j=0;j<=rings;j++)for(let k=0;k<=segments;k++){
   const r=RD.mirrorRadiusMm*j/rings,a=2*Math.PI*k/segments;
   vertices.push(sign*(RD.rocMm-Math.sqrt(RD.rocMm**2-r*r)),r*Math.cos(a),r*Math.sin(a));
  }
  for(let j=0;j<rings;j++)for(let k=0;k<segments;k++){const i=j*(segments+1)+k;indices.push(i,i+1,i+segments+1,i+1,i+segments+2,i+segments+1);}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);g.computeVertexNormals();
  const mat=stage.mat('#91dae0',.77,.12);mat.side=THREE.DoubleSide;return stage.mesh(parent,g,mat,pos);
 }
 coating(root,1,[fx,oy,oz]);
 const carrier=new THREE.Group();root.add(carrier);
 ring(carrier,12.2,30,7,[5,0,0],gold,'x');cylinder(carrier,12.7,3.7,[1.9,0,0],glass,'x');
 ring(carrier,12.15,14.4,1,[.4,0,0],m.metal,'x');coating(carrier,-1,[0,0,0]);
 ring(root,12.2,30,8,[rear+30,oy,oz],m.black,'x');
 for(const a of [0,2*Math.PI/3,4*Math.PI/3]){
  const y=22*Math.cos(a),z=22*Math.sin(a);
  cylinder(root,3.3,17,[rear+21,oy+y,oz+z],face,'x');
  const tip=cylinder(carrier,1.9,15,[13,y,z],m.steel,'x');tip.userData.driveTip=true;
 }
 // Fixed spacer rods, not scaled to exaggerate nanometre piezo travel.
 for(const dy of [-25,25])cylinder(root,3,initialGap+34,[fx+(initialGap+24)/2,oy+dy,122],m.steel,'x');
 const rearFiducial=new THREE.Group();root.add(rearFiducial);
 for(const [x,name,parent] of [[fx,'M1',root],[0,'M2',rearFiducial]]){
  box(parent,[15,4,18],[x,169,95],face);
  box(parent,[.25,.2,15],[x,166.8,95],m.ink);
  box(parent,[5,53,3],[x,193.5,85],m.metal); // coplanar fiducial bracket, fastened to the mount
 }
 label('M1',[25,8],[fx,181,48],'#243d50');label('M2',[25,8],[rear,181,48],'#243d50');
 label('ROC 1.000 m | 25.4 mm mirrors | air n=1.00027',[400,9],[fx+initialGap/2,oy+37,48]);
 label('IR mode shown in red; not an irradiance scale',[411,8],[fx+initialGap/2,oy+54,1]);

 // The non-contact microscope travels below and in front of the optics.
 box(root,[638,37,14],[600,L.gaugeY,37],navy);
 for(const x of [286,914])box(root,[10,39,12],[x,L.gaugeY,49],m.black);
 const rule=texture(1200,50,c=>{
  c.fillStyle='#e2e6df';c.fillRect(0,0,1200,50);c.strokeStyle='#30424b';
  for(let mm=0;mm<=600;mm++){const x=mm*2;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%10===0?24:12);c.stroke();if(mm%50===0)text(c,String(mm),x,37,16,'#203643','center');}
 });
 panel(root,[600,25],[600,L.gaugeY,44.2],rule);
 const carriage=new THREE.Group();root.add(carriage);
 box(carriage,[16,29,13],[0,0,0],teal);cylinder(carriage,4,35,[0,0,24],m.steel);
 cylinder(carriage,7,27,[0,12,45],m.black,'y');
 // The primitive's unrotated axis is Y, along the microscope's sight line.
 box(carriage,[.45,9,.2],[0,-10,6.6],m.white);
 const pointerOut=h.terminal(root,[456,12,136],teal);
 h.cable(root,[pointerOut,[474,70,77],[321,81,36],[296,98,44]],m.rubber,1.3);
 label('TELECENTRIC FIDUCIAL READER | 0.1 mm',[386,8],[673,76,1]);

 foot(1110,oz-23,64);box(root,[71,62,46],[1110,oy,oz],navy);
 ring(root,5,13,30,[1059,oy,oz],m.black,'x');
 label('InGaAs PD',[67,10],[1110,oy+8,oz+23.4],'#d6e9df');
 label('10 MHz / DC',[64,7],[1110,oy-12,oz+23.4],'#d6e9df');
 const out=h.terminal(root,[1132,oy+16,oz+23],m.black),input=h.terminal(root,[1223,-14,158],m.black);
 h.cable(root,[out,[1213,192,177],[1251,47,168],input],m.rubber,1.8);
 label('CH1 IN',[45,7],[1222,-40,158.5]);
 const monOut=h.terminal(root,[262,oy+8,oz+22],teal),monIn=h.terminal(root,[1223,-91,158],teal);
 h.cable(root,[monOut,[300,285,87],[1110,307,58],[1280,96,87],[1251,-80,165],monIn],m.rubber,1.6);
 label('CH2 / TRIG',[65,7],[1210,-115,158.5]);

 const makeBeamMat=()=>new THREE.MeshBasicMaterial({color:'#e65349',transparent:true,opacity:.35,depthWrite:false});
 const sourceMat=makeBeamMat(),driveMat=makeBeamMat(),storedMat=makeBeamMat();
 function beam(a,b,material,r=.48){const o=cylinder(root,r,b-a,[(a+b)/2,oy,oz],material,'x');o.castShadow=false;o.receiveShadow=false;o.userData.ignoreRay=true;return o;}
 beam(158,168,sourceMat);beam(194,202,sourceMat);beam(276,fx,driveMat);
 const transmitted=beam(rear+4,1044,storedMat);
 const vertices=new Float32Array(25*17*3),indices=[];
 for(let j=0;j<24;j++)for(let k=0;k<16;k++){const i=j*17+k;indices.push(i,i+1,i+17,i+1,i+18,i+17);}
 const beamGeometry=new THREE.BufferGeometry();beamGeometry.setAttribute('position',new THREE.BufferAttribute(vertices,3));beamGeometry.setIndex(indices);
 const storedBeam=stage.mesh(root,beamGeometry,storedMat);storedBeam.castShadow=false;storedBeam.receiveShadow=false;storedBeam.userData.ignoreRay=true;
 let previousGap=null,maxPenetration=0;
 function sync(){
  const r=read(),gap=state.mechanics.mirror2Mm-state.mechanics.mirror1Mm;
  for(const [id,k] of Object.entries(knobs)){
   h.spin(k,-2*Math.PI*state.winding[id]+Math.PI/2);
   maxPenetration=Math.max(maxPenetration,L.controls[id][2]-5-(k.position.z-3.5),0);
  }
  const key=JSON.stringify(r);for(const d of displays)if(d.last!==key){d.draw(d.t.canvas.getContext('2d'),r);d.t.texture.needsUpdate=true;d.last=key;}
  carrier.position.set(fx+gap,oy,oz);rearFiducial.position.x=fx+gap;
  carriage.position.set(L.datumX+state.traverseMm,L.gaugeY,L.gaugeZ);
  driveMat.opacity=.42*clamp(state.optical.drive**2,0,1);
  storedMat.opacity=.48*clamp(state.optical.ar**2+state.optical.ai**2,0,1);
  const end=fx+gap+4;transmitted.position.x=(end+1044)/2;transmitted.scale.x=(1044-end)/(1044-(rear+4));
  if(previousGap!==gap){
   const radii=modeRadii(gap);
   for(let j=0;j<=24;j++)for(let k=0;k<=16;k++){
    const f=j/24,a=2*Math.PI*k/16,i=(j*17+k)*3,w=radii.at(f);
    vertices[i]=fx+gap*f;vertices[i+1]=oy+w*Math.cos(a);vertices[i+2]=oz+w*Math.sin(a);
   }
   beamGeometry.attributes.position.needsUpdate=true;beamGeometry.computeBoundingSphere();previousGap=gap;
  }
  const left=(L.datumX+state.traverseMm)-8-291,right=909-(L.datumX+state.traverseMm+8);
  maxPenetration=Math.max(maxPenetration,-left,-right,Math.abs(state.mechanics.piezoDisplacementMm)-.00001,1.2-gap,0);
 }
 const baseRender=stage.render;sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,knob_clearance_mm:1.5,
  traverse_mm:state.traverseMm,traverse_limits_mm:[0,600],traverse_end_clearance_mm:1,
  noncontact_objective_to_fiducial_mm:29.3,
  optical_length_mm:state.mechanics.mirror2Mm-state.mechanics.mirror1Mm,
  piezo_displacement_mm:state.mechanics.piezoDisplacementMm,piezo_stop_mm:.00001,
  carrier_scale:carrier.scale.toArray(),actuator_tip_scales:carrier.children.filter(o=>o.userData.driveTip).map(o=>o.scale.toArray()),
  scope:'Native mm envelopes: knob/collar gaps, telescope carriage/end stops, piezo safety travel and mirror clearance. Bolted spacer joints, telescope bearings and sliding piezo tips are intentional contacts; no global collision claim.'
 };}};
}
