import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G,form} from './geometry.js';
import {suspensionLines} from './metrology.js';
import {makeGauge,makeFork} from './gauge-render.js';

export function makeRenderer(canvas,state,renderSize,read=()=>state.display) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage),f=form(state);
 const {root,box,cylinder,ring,mesh,panel,texture,materials:m}=stage;
 const body=stage.mat(f.color,.4,.34),ivory=stage.mat('#e8e6d9',.1,.64);
 const teal=stage.mat('#3b858c',.2,.3),amber=stage.mat('#c99343',.4,.32);
 const wire=stage.mat('#46535e',.8,.22);
 const glass=stage.mat('#cee5e5',.1,.14);glass.transparent=true;glass.opacity=.18;glass.depthWrite=false;
 const water=stage.mat('#6fabb4',.12,.23);water.side=THREE.DoubleSide;
 const [rx,ry,rz]=f.ring;
 const print=(text,size,pos,color='#233d47',axis='z')=>h.print(root,text,size,pos,color,axis);
 function rod(parent,a,b,r,mat=m.steel) {
  const A=new THREE.Vector3(...a),B=new THREE.Vector3(...b),v=B.clone().sub(A);
  const obj=mesh(parent,new THREE.CylinderGeometry(r,r,v.length(),12),mat,A.add(B).multiplyScalar(.5).toArray());
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),v.normalize());return obj;
 }
 function casework(size,pos) {
  h.housing(root,size,pos,body,8);
  box(root,[size[0]-7,size[1]-7,1],[pos[0],pos[1],pos[2]+size[2]/2+1],ivory);
 }
 box(root,G.bench.size,G.bench.center,m.bench);
 box(root,[900,12,30],[600,274,-4],m.black);
 casework(f.baseSize,f.base);
 if(state.variant==='bench') {
  casework(f.meterSize,f.meter);
  box(root,[28,32,272],[rx+88,ry+54,166],body);
  box(root,[145,49,18],[rx+39,ry+24,298],body);
  h.cable(root,[[rx+24,ry+25,272],[rx+83,ry+62,244],[599,140,94],[652,119,91]],m.rubber,2.2);
 } else {
  for(const dx of [-67,67]){
   box(root,[16,27,225],[rx+dx,ry+42,185],m.metal);
   box(root,[22,34,12],[rx+dx,ry+42,79],body);
  }
  box(root,[162,54,18],[rx,ry+30,302],body);
  box(root,[2,244,1],[596,20,74],m.metal);
 }
 // Load-cell head and a sliding suspension rod, which remains inside the head.
 const hz=f.head[2]-21;
 box(root,[58,54,50],[rx,ry,hz],ivory);
 if(state.variant==='module')box(root,[18,25,10],[rx,ry+10,hz+29],m.metal);
 box(root,[46,2,28],[rx,ry-28,hz+1],m.black);
 for(const dz of [-7,5])box(root,[36,2,.8],[rx,ry-29.2,hz+dz],amber);
 print(`FLEXURE  ${f.stiffness} N/m`,[49,6],[rx,ry-29.4,hz+20],'#31474e','y');
 print(f.label,[130,10],state.variant==='bench'?[rx+39,ry+24,307.2]:[rx,ry+30,311.2],'#e0e8e4');
 const suspended=new THREE.Group();root.add(suspended);
 const ringMesh=mesh(suspended,new THREE.TorusGeometry(f.radius,f.wireRadius,12,256),wire);ringMesh.name='C1-ring';
 suspended.name='C1-carrier';
 for(const [a,b] of suspensionLines(f))rod(suspended,a,b,.035,wire);
 cylinder(suspended,2.1,.7,[0,0,32],m.metal);
 rod(suspended,[0,0,32],[0,0,G.carrier.capZ],G.carrier.stemRadius,wire);
 const grip=cylinder(suspended,G.carrier.capRadius,G.carrier.capHeight,[0,0,G.carrier.capZ],amber);
 stage.register('carrier',grip,['pick']);
 h.print(suspended,'C1',[9,3],[0,0,G.carrier.capZ+1.51],'#243c43');
 const forceFork=makeFork(stage,root,[rx,ry,0],0,m.steel);
 const forkRod=cylinder(root,.7,1,[rx,ry+12,0],m.steel);
 const gauge=makeGauge(stage,h,state,read);
 // Telescoping guides terminate at the underside of the moving platform.
 // The compact form has shorter guides, not rods passing through the liquid.
 const baseTop=f.base[2]+f.baseSize[2]/2;
 const outerTop=rz-G.stageMax-f.cupDepth-16.5,outerBottom=baseTop+2;
 const plungers=[];
 for(const [dx,dy,r] of [[-39,0,7],[39,0,7],[0,22,5]]) {
  cylinder(root,r,outerTop-outerBottom,[rx+dx,ry+dy,(outerTop+outerBottom)/2],dx===0?m.metal:body);
  const obj=cylinder(root,r-2.5,1,[rx+dx,ry+dy,0],m.steel);
  plungers.push({obj,bottom:outerTop-12});
 }
 const bath=new THREE.Group();root.add(bath);
 box(bath,[2*f.cupRadius+13,2*f.cupRadius+8,7],[0,0,-f.cupDepth+1],body);
 cylinder(bath,f.cupRadius+2,2,[0,0,-f.cupDepth+6-1],m.rubber);
 const wall=ring(bath,f.cupRadius-2,f.cupRadius,f.cupDepth,[0,0,6-f.cupDepth/2],glass,'z');wall.castShadow=false;
 const floor=cylinder(bath,f.cupRadius,1.4,[0,0,5.3-f.cupDepth],glass);floor.castShadow=false;
 ring(bath,f.cupRadius-2.2,f.cupRadius+.25,1,[0,0,6],glass,'z').castShadow=false;
 cylinder(bath,f.cupRadius-2.3,f.cupDepth-6,[0,0,-(f.cupDepth-6)/2],water);
 const film=mesh(bath,new THREE.BufferGeometry(),water);film.castShadow=false;
 // Native 1 mm stage reference ticks beside the bath, with a moving index.
 box(root,[9,1,22],[rx+f.cupRadius+11,ry-12,rz-3],ivory);
 for(let d=-2;d<=9;d+=.5)box(root,[Number.isInteger(d)?5:3,.15,.07],[rx+f.cupRadius+11,ry-12.6,rz-d],m.ink);
 const index=box(bath,[6,1,.16],[f.cupRadius+5, -12.7,0],amber);
 print('d / mm',[17,3.5],[rx+f.cupRadius+11,ry-12.7,rz+7],'#2c4048','y');
 // A handwheel with a real surface target, hard stops, and 0.20 mm/rev gearing.
 const [kx,ky,kz]=f.controls.stage;
 h.housing(root,[136,68,10],[kx,ky+9,kz-11],body,5);
 cylinder(root,24,2,[kx,ky,kz-5],m.metal);
 const knob=h.dialKnob(root,[kx,ky,kz],20);stage.register('stage',knob,['turn']);
 print('0.20 mm / rev',[90,6],[kx,ky+29,kz-5.5],'#e9f2f1');
 print('UP −',[27,7],[kx-47,ky,kz-5.5],'#e9f2f1');
 print('DOWN +',[34,7],[kx+48,ky,kz-5.5],'#e9f2f1');
 for(const [id,color,label] of [['tare',teal,'0'],['clear',amber,'↺']]) {
  const p=f.controls[id];cylinder(root,12,1.5,[p[0],p[1],p[2]-2.5],m.metal);
  const button=cylinder(root,9.5,3,p,color);stage.register(id,button,['press']);
  print(id==='tare'?'0':'C',[9,7],[p[0],p[1],p[2]+1.6],'#f5f6eb');
  print(label,[78,7],[p[0],p[1]-20,p[2]-2],'#2c4048');
 }
 // Real face-mounted LCD. No derived material property is displayed.
 const [sx,sy,sz]=f.screen,sw=state.variant==='bench'?248:216,sh=126;
 box(root,[sw+7,sh+7,3],[sx,sy,sz+1],m.black);
 const lcd=texture(1024,520,()=>{});panel(root,[sw,sh],[sx,sy,sz+2.6],lcd);
 const plate=texture(1200,140,c=>{
  c.fillStyle='#cbd2ca';c.fillRect(0,0,1200,140);c.fillStyle='#24363c';c.textAlign='center';c.textBaseline='middle';
  c.font='33px sans-serif';c.fillText('DETACHABLE RING   •   R, a: specimen   •   θc = 0°',600,25);
  c.fillText(`k = ${f.stiffness.toFixed(2)} N/m    ρ = 998 kg/m³`,600,70);
  c.font='27px sans-serif';c.fillText('g = 9.80665 m/s²     d = 0: dry ring centre plane',600,113);
 });
 panel(root,[sw,25],[sx,sy+80,sz+1.2],plate);
 print(state.variant==='bench'?'RD-B · FORCE RECORDER':'RD-M · DETACHMENT MODULE',[sw,9],[sx,sy-77,sz+1],'#354750');

 function drawLCD() {
  if(!lcd)return;const c=lcd.canvas.getContext('2d'),r=read();
  c.fillStyle='#102d37';c.fillRect(0,0,1024,520);c.fillStyle='#b9e5df';c.textBaseline='middle';c.textAlign='left';
  c.font='24px sans-serif';c.fillText('F',28,29);
  c.fillStyle='#e6f5e8';c.font='bold 83px monospace';
  const signed=v=>(v<0?'−':'+')+Math.abs(v).toFixed(2);
  c.fillText(r.overload?'OL':signed(r.forceMN),25,106);c.font='32px sans-serif';c.fillText('mN',420,123);
  c.fillStyle='#a0c6ce';c.font='23px sans-serif';c.fillText('d',613,65);
  c.fillStyle='#e6f5e8';c.font='51px monospace';c.fillText(r.stageMm.toFixed(2)+' mm',610,121);
  c.strokeStyle='#335865';c.lineWidth=2;c.beginPath();c.moveTo(25,214);c.lineTo(998,214);c.stroke();
  c.fillStyle='#91b7c1';c.font='20px sans-serif';c.fillText('F (mN)   /   d (mm)      SAMPLED TRACE',30,236);
  const X=d=>75+(d-G.stageMin)/(G.stageMax-G.stageMin)*893,Y=v=>452-(v+5)/45*180;
  c.font='18px monospace';
  for(const d of [-2,0,3,6,9]){c.strokeStyle='#284b58';c.beginPath();c.moveTo(X(d),270);c.lineTo(X(d),452);c.stroke();c.fillText(String(d),X(d)-8,473);}
  for(const F of [0,20,40]){c.strokeStyle='#284b58';c.beginPath();c.moveTo(75,Y(F));c.lineTo(968,Y(F));c.stroke();c.fillText(String(F),31,Y(F));}
  c.save();c.beginPath();c.rect(75,270,893,183);c.clip();c.strokeStyle='#79d7ce';c.lineWidth=3;c.beginPath();
  state.trace.forEach((p,i)=>i?c.lineTo(X(p.stageMm),Y(p.forceMN)):c.moveTo(X(p.stageMm),Y(p.forceMN)));c.stroke();
  const last=state.trace.at(-1);if(last){c.fillStyle='#f4cf87';c.beginPath();c.arc(X(last.stageMm),Y(last.forceMN),4,0,2*Math.PI);c.fill();}c.restore();
  c.fillStyle='#87afb8';c.font='20px sans-serif';c.fillText('±100 mN   •   RES 0.01 mN / 0.01 mm   •   HOLD',27,506);
  lcd.texture.needsUpdate=true;
 }
 let filmKey='';
 function syncFilm() {
  const p=state.mechanics,key=JSON.stringify([p.mode,p.ringZ,p.waterZ]);if(key===filmKey)return;filmKey=key;
  const positions=[],indices=[],N=144,curve=p.profile;
  for(const side of [-1,1]) {
   const offset=positions.length/3;
   curve.forEach(([dr,z],j)=>{
    const r=f.radius+side*(p.contactOffsetMm+dr);
    for(let i=0;i<=N;i++){const a=2*Math.PI*i/N;positions.push(r*Math.cos(a),r*Math.sin(a),z);}
    if(j)for(let i=0;i<N;i++){
     const a=offset+(j-1)*(N+1)+i,b=a+N+1;indices.push(a,b,a+1,a+1,b,b+1);
    }
   });
  }
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
  film.geometry.dispose();film.geometry=g;film.visible=curve.length>0;
 }
 let maxPenetration=0,minWheelGap=Infinity,minGaugeWheelGap=Infinity,minOpticalGap=Infinity;
 function sync() {
  bath.position.set(rx,ry,state.mechanics.waterZ);suspended.position.set(...state.carrier.position);
  suspended.rotation.set(...state.carrier.rotation.map(x=>x*Math.PI/180),'ZYX');
  forceFork.position.z=state.mechanics.forceSeatTop;
  const forkBottom=state.mechanics.forceSeatTop,headBottom=hz-25;
  forkRod.position.z=(forkBottom+headBottom)/2;forkRod.scale.z=headBottom-forkBottom;
  gauge.sync();
  const platformBottom=state.mechanics.waterZ-f.cupDepth-2.5;
  for(const {obj,bottom} of plungers){obj.position.z=(bottom+platformBottom)/2;obj.scale.z=platformBottom-bottom;}
  h.spin(knob,-2*Math.PI*state.winding.stage);syncFilm();drawLCD();
  const wheelBox=new THREE.Box3().setFromObject(knob),gap=wheelBox.min.z-(kz-4);
  const gaugeGap=gauge.wheelClearance();
  minWheelGap=Math.min(minWheelGap,gap);minGaugeWheelGap=Math.min(minGaugeWheelGap,gaugeGap);
  if(state.carrier.seat==='gauge') {
   const ringBox=new THREE.Box3().setFromObject(ringMesh),objectiveBox=new THREE.Box3().setFromObject(gauge.objective);
   minOpticalGap=Math.min(minOpticalGap,ringBox.min.z-objectiveBox.max.z);
  }
  maxPenetration=Math.max(maxPenetration,-gap,-gaugeGap,-minOpticalGap,0);
 }
 const baseRender=stage.render;sync();
 return {...stage,opticalPixels:gauge.nativePixels,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,minimum_wheel_clearance_mm:minWheelGap,
  minimum_gauge_wheel_clearance_mm:minGaugeWheelGap,
  minimum_recorded_optical_clearance_mm:Number.isFinite(minOpticalGap)?minOpticalGap:null,
  scope:'mm: actual mesh bounds of force/gauge handwheels versus mounts, and seated ring versus optical head. Intentional carrier-seat contacts excluded. Manipulation uses swept tube/solid constraints.',
  ringRadiusMm:f.radius,wireRadiusMm:f.wireRadius,stageMm:state.stageMm,
  ringZ:state.mechanics.ringZ,waterZ:state.mechanics.waterZ,mode:state.mechanics.mode,
  carrier_seat:state.carrier.seat,carrier_held:state.carrier.held,specimen_count:1,
  optical_clearance_mm:state.carrier.seat==='gauge'?new THREE.Box3().setFromObject(ringMesh).min.z-new THREE.Box3().setFromObject(gauge.objective).max.z:null,
  gauge_travel_mm:state.gauge.travelMm
 };}};
}
