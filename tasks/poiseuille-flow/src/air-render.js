import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {A,AIR_FRONT,SIDE_AREA_MM2,FIXED_LIQUID_ML,gasVolumeML} from './air-geometry.js';
import {airReading} from './air-physics.js';
const L=A.layout,TAU=2*Math.PI;
const close=(target,zoom,vertical=78,horizontal=0)=>({target:[...target],zoom,vertical,horizontal});
export const airViews={
 overview:()=>structuredClone(AIR_FRONT),
 circuit:()=>close([585,217,120],1.6,64),
 meniscus:()=>close([630,217,120],4.75,84),
 interface:s=>close([L.sideStart[0]+s.meniscusMM,217,120],9,84),
 reader:()=>close(L.meniscusScreen,3.8,80),
 barometer:()=>close(L.barometerScreen,4.7,80),
 delivery:()=>close(L.pumpScreen,3.75,80),
 controls:()=>close([234,-148,106],3.0,80),
 pump:()=>close([302,100,120],4.25,55),
 gas:()=>close([828,235,120],5.2,65),
 gasControls:()=>close([922,-143,107],3.35,80),
 outlet:()=>close([602,100,120],4.7,68),
 certificate:()=>close(L.certificate,3.5,83),
 connection:()=>close([776,282,117],5.6,64,12)
};
export function makeAirRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize});
 const {root,materials:m,box,cylinder,ring,mesh,texture,panel}=stage,h=hardware(stage);
 const read=readDisplay??(()=>airReading(state)),displays=[];
 const cream=stage.mat('#ede8d9',.03,.7),teal=stage.mat('#265c66',.35,.4);
 const blue=stage.mat('#327dba',.15,.42),orange=stage.mat('#bf8735',.15,.42),green=stage.mat('#35866b',.1,.45);
 const glass=stage.mat('#bfdfe7',.03,.18);glass.transparent=true;glass.opacity=.20;glass.depthWrite=false;glass.side=THREE.DoubleSide;
 glass.polygonOffset=true;glass.polygonOffsetFactor=-1;glass.polygonOffsetUnits=-2;
 const fluid=stage.mat('#126fa4',.02,.35);fluid.transparent=true;fluid.opacity=.85;
 const interfaceMat=stage.mat('#b9f0f2',.05,.22);
 box(root,A.table.size,A.table.center,m.bench);
 box(root,[1140,10,24],[580,350,-7],m.black);
 const label=(text,size,pos,color='#203e49',axis='z')=>h.print(root,text,size,pos,color,axis);
 function enclosure(spec,title) {
  h.housing(root,spec.size,spec.center,teal,7);
  box(root,[spec.size[0]-5,spec.size[1]-5,1.5],[spec.center[0],spec.center[1],spec.faceZ-.25],cream);
  label(title,[spec.size[0]-20,8],[spec.center[0],spec.center[1]+spec.size[1]/2-10,spec.faceZ+.7]);
 }
 enclosure(L.controller,'LIQUID SYRINGE PUMP');enclosure(L.gasController,'AIR SYRINGE / VOLUME DRIVE');
 enclosure(L.reader,'INTERFACE READER + ROOM BAROMETER');
 for(const [spec,title] of [[L.pumpBase,'10 mL / POSITIVE DISPLACEMENT'],[L.gasBase,'GAS PISTON / VENT-CAM BRAKE']]) {
  h.housing(root,spec.size,spec.center,teal,6);
  label(title,[spec.size[0]-20,7],[spec.center[0],spec.center[1]-spec.size[1]/2+8,spec.center[2]+spec.size[2]/2+.4]);
 }
 function display(pos,w,ht,draw) {
  box(root,[w+8,ht+8,3],[pos[0],pos[1],pos[2]-2],m.black);
  const tex=texture(1200,Math.round(1200*ht/w),()=>{}),face=panel(root,[w,ht],pos,tex);
  if(face){face.castShadow=false;face.material.polygonOffset=true;face.material.polygonOffsetFactor=-1;face.material.polygonOffsetUnits=-2;}
  if(tex)displays.push({tex,draw,last:null});
 }
 function lcd(c){const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#d5e6d5';c.fillRect(0,0,w,ht);c.fillStyle='#173f38';c.textAlign='left';c.textBaseline='middle';return {w,ht};}
 display(L.pumpScreen,224,91,(c,r)=>{
  const {w,ht}=lcd(c);c.font=`600 ${ht*.13}px monospace`;
  c.fillText(`SET ${r.rateMLMin.toFixed(2)} mL/min`,w*.035,ht*.12);
  c.textAlign='right';c.font=`${ht*.09}px sans-serif`;c.fillText(r.forceLimit?'LOAD LIMIT':r.mode.toUpperCase(),w*.97,ht*.12);
  c.textAlign='left';c.font=`${ht*.11}px sans-serif`;c.fillText('DOSED',w*.035,ht*.39);c.fillText('CLOCK',w*.035,ht*.69);
  c.textAlign='right';c.font=`600 ${ht*.235}px monospace`;
  c.fillText(r.deliveredML.toFixed(4)+' mL',w*.96,ht*.39);c.fillText(r.clockS.toFixed(1)+' s',w*.96,ht*.69);
  c.font=`${ht*.095}px monospace`;c.fillText(`IN SYRINGE ${r.remainingML.toFixed(3)} mL`,w*.96,ht*.91);
 });
 display(L.meniscusScreen,227,70,(c,r)=>{
  const {w,ht}=lcd(c);c.font=`600 ${ht*.14}px sans-serif`;c.fillText('OPTICAL MENISCUS x',w*.04,ht*.16);
  c.textAlign='right';c.font=`600 ${ht*.44}px monospace`;c.fillText(r.xMM.toFixed(1)+' mm',w*.96,ht*.51);
  c.font=`${ht*.13}px sans-serif`;c.fillText(r.endGuard??'0.1 mm / digit  ·  20.0 °C',w*.96,ht*.85);
 });
 display(L.barometerScreen,218,56,(c,r)=>{
  const {w,ht}=lcd(c);c.font=`${ht*.15}px sans-serif`;c.fillText('ROOM BAROMETER  /  ±0.03 kPa',w*.04,ht*.18);
  c.textAlign='right';c.font=`600 ${ht*.43}px monospace`;c.fillText(r.barometerKPa.toFixed(2)+' kPa',w*.96,ht*.58);
  c.font=`${ht*.12}px sans-serif`;c.fillText('ATMOSPHERE PORT · NOT CONNECTED TO Y',w*.96,ht*.90);
 });
 display(L.gasScreen,180,77,(c,r)=>{
  const {w,ht}=lcd(c);c.font=`600 ${ht*.13}px sans-serif`;c.fillText('GAS PISTON ENCODER',w*.04,ht*.13);
  c.textAlign='right';c.font=`600 ${ht*.31}px monospace`;c.fillText(r.gasML.toFixed(3)+' mL',w*.96,ht*.43);
  c.font=`${ht*.13}px monospace`;c.fillText(`SET ${r.gasSetML.toFixed(3)} mL`,w*.96,ht*.69);
  c.font=`600 ${ht*.11}px sans-serif`;c.fillText(r.ventOpen?(r.gasMoving?'VENT OPEN / MOVING':'VENT OPEN / UNLOCKED'):'SEALED / PISTON LOCKED',w*.96,ht*.9);
 });
 const knobs={};
 for(const [id,text] of [['rate','0.60 mL/min / rev'],['gas','0.050 mL / rev']]) {
  const p=L.controls[id];ring(root,21,24,2,[p[0],p[1],106],m.metal,'z');
  knobs[id]=h.dialKnob(root,p,20);stage.register(id,knobs[id],['turn']);
  label(text,[id==='rate'?87:96,7],[p[0],p[1]-32,103]);
 }
 const buttonMats={run:green,refill:orange,zero:blue,vent:orange};
 for(const [id,text] of [['run','RUN / STOP'],['refill','REFILL / STOP'],['zero','ZERO V / t'],['vent','VENT / HOLD']]) {
  const p=L.controls[id];cylinder(root,12.5,3,[p[0],p[1],105.5],m.metal);
  const cap=cylinder(root,9.5,5,p,buttonMats[id]);stage.register(id,cap,['press']);
  label(text,[62,7],[p[0],p[1]-20,103]);
 }
 label('0—4.80 mL/min',[91,6],[154,-232,103]);label('0.200—0.600 mL',[104,6],[867,-235,103]);
 // Independent calibration data only. Worked reductions belong in the guide.
 const [cx,cy,cz]=L.certificate;
 box(root,[276,174,4],[cx,cy,cz-2.1],m.metal);
 const cert=texture(1650,1020,c=>{
  c.fillStyle='#eee8d7';c.fillRect(0,0,1650,1020);c.fillStyle='#203f49';c.textAlign='left';c.textBaseline='middle';
  const rows=[
   'CALIBRATION CERTIFICATE / 20.0 °C',
   'OUTLET bore r = 0.2500 ±0.0005 mm',
   'Effective length L = 200.0 ±0.2 mm',
   'SIDE bore area = 1.76715 ±0.004 mm²',
   'SIDE ruler length = 260.0 ±0.1 mm',
   'ORIGINAL CONNECTOR: 0.0300 ±0.0002 mL',
   'Original union + closed vent stub only',
   'Gas piston volume: encoder ±0.001 mL',
   'Pump displacement ±0.3% / clock 0.1 s',
   'FEED: r 0.500 mm / L 150.0 mm',
   'SIDE liquid lead: r 0.750 / L 135.0 mm',
   'Horizontal axes 120 mm / liquid 998 kg/m³'
  ];
  rows.forEach((text,i)=>{c.font=`${i<3?'600 ':''}${i===0?49:44}px sans-serif`;c.fillText(text,36,48+83*i,1570);});
 });
 panel(root,[270,168],[cx,cy,cz+.1],cert);
 function tube(p1,p2,ri,ro,wet=true) {
  const group=new THREE.Group(),d=new THREE.Vector3(...p2).sub(new THREE.Vector3(...p1)),len=d.length();
  group.position.copy(new THREE.Vector3(...p1).add(new THREE.Vector3(...p2)).multiplyScalar(.5));
  group.quaternion.setFromUnitVectors(new THREE.Vector3(1,0,0),d.normalize());root.add(group);
  ring(group,ri,ro,len,[0,0,0],glass,'x');
  if(wet)cylinder(group,ri,len,[0,0,0],fluid,'x');return {group,len};
 }
 function supports(xs,y,outer,baseZ=0) {
  for(const x of xs) {
   box(root,[26,30,6],[x,y,baseZ+3],teal);
   const top=120-outer-3;
   cylinder(root,3,top-(baseZ+6),[x,y,(top+baseZ+6)/2],m.steel);
   ring(root,outer+.12,outer+3,7,[x,y,120],m.metal,'x');
  }
 }
 // The liquid pump stroke is 10000/(π*6²) mm, NOT a display animation.
 const pumpBack=350-A.pump.barrelMM;
 tube([pumpBack,100,120],[350,100,120],6,8,false);
 ring(root,6,9,3,[pumpBack+1.5,100,120],m.metal,'x');
 ring(root,.5,9,5,[352.5,100,120],m.metal,'x');
 supports([266,339],100,8,66);
 const pumpLiquid=cylinder(root,6,1,[349.5,100,120],fluid,'x');
 const pumpPiston=cylinder(root,6,3,[348.5,100,120],m.rubber,'x');
 const pumpRod=cylinder(root,1.8,122,[286,100,120],m.steel,'x');
 const pumpSlide=box(root,[18,36,16],[225,100,84],m.metal);
 const pumpPusher=box(root,[8,25,48],[225,100,108],m.black);
 for(const y of [88,112])cylinder(root,3,124,[185,y,78],m.steel,'x');
 cylinder(root,2.5,128,[185,100,77],m.metal,'x');
 for(const x of [120,246])box(root,[8,42,18],[x,100,75],m.black);
 // Gas syringe is physically held at its current calibrated piston coordinate.
 tube([800,235,120],[855,235,120],2,3.5,false);supports([807,850],235,3.5,66);
 const gasPiston=cylinder(root,2,3,[830,235,120],m.rubber,'x');
 const gasRod=cylinder(root,1.2,72,[869,235,120],m.steel,'x');
 const gasSlide=box(root,[16,28,16],[905,235,84],m.metal);
 const gasPusher=box(root,[7,24,48],[905,235,108],m.black);
 for(const y of [224,246])cylinder(root,2.5,74,[910,y,78],m.steel,'x');
 for(const x of [872,949])box(root,[7,34,18],[x,235,75],m.black);
 // Physical graduation coordinates, not arbitrary evenly spaced labels.
 function syringeScale(start,sign,radius,capacity,step,y,z) {
  const length=capacity*1000/(Math.PI*radius**2);
  box(root,[length+10,18,2],[start+sign*length/2,y,z-1.2],cream);
  for(let v=0;v<=capacity+1e-8;v+=step) {
   const x=start+sign*v*1000/(Math.PI*radius**2);
   box(root,[.22,4,.1],[x,y+6,z],m.ink);
   label(capacity>1?v.toFixed(0):v.toFixed(1),[capacity>1?7:10,4.3],[x,y-1,z+.1]);
  }
 }
 syringeScale(350,-1,6,10,1,79,120);
 syringeScale(800,1,2,.6,.1,214,120);
 label('mL',[12,4.2],[362,79,120.1]);label('mL',[12,4.2],[859,214,120.1]);
 const feed=tube(L.pumpNose,L.junction,A.feed.radiusMM,A.feed.outerMM);
 const outletEnd=[L.junction[0]+A.outlet.lengthMM,100,120];
 const outlet=tube(L.junction,outletEnd,A.outlet.radiusMM,A.outlet.outerMM);
 const lead=tube(L.junction,L.sideStart,A.side.radiusMM,A.side.outerMM);
 const sensing=tube(L.sideStart,[760,235,120],A.side.radiusMM,A.side.outerMM,false);
 tube([760,235,120],L.gasNose,A.gas.connectorRadiusMM,1.7,false);
 // G2 is a real, ungraduated connected chamber. Its internal cylindrical
 // volume PLUS the entire new branch bore equals the configured storage.
 // No capacity, inferred pressure or specimen quantity is printed on it.
 const aux=state.auxiliaryGeometry;
 let auxiliaryMeshML=0;
 if(aux) {
  const branch=tube(aux.connectorStart,aux.connectorEnd,aux.connectorRadiusMM,1.7,false);
  const [x,y,z]=aux.chamberStart,endY=y+aux.chamberLengthMM;
  const body=tube(aux.chamberStart,[x,endY,z],aux.chamberRadiusMM,4.2,false);
  branch.group.name='auxiliary-connector';body.group.name='auxiliary-chamber';
  const reducer=ring(root,aux.connectorRadiusMM,4.2,2,[x,y-1,z],m.metal,'z');reducer.rotation.x=Math.PI/2;
  cylinder(root,4.2,2,[x,endY+1,z],m.metal,'y');
  const cy=(y+endY)/2;
  const clampRing=ring(root,4.3,6.6,Math.min(2,aux.chamberLengthMM),[x,cy,z],m.metal,'z');clampRing.rotation.x=Math.PI/2;
  box(root,[22,22,6],[x,cy,3],teal);cylinder(root,2.5,107.4,[x,cy,59.7],m.steel);
  label('G2',[16,6],[x,cy-7,6.1],'#eff5ed');
  // The new branch penetrates the existing connector union, an intentional
  // plumbing joint, not a disconnected decorative chamber.
  const tee=ring(root,.45,3,5,[770,235,120],m.metal,'x');
  auxiliaryMeshML=(Math.PI*aux.connectorRadiusMM**2*branch.len+Math.PI*aux.chamberRadiusMM**2*body.len-aux.jointOverlapMM3)/1000;
 }
 supports([519,682],100,A.outlet.outerMM);supports([511,748],235,A.side.outerMM);
 // Opaque Y union and unions enclose their drilled bores; intended joint contact.
 ring(root,.75,5.5,12,[500,100,120],m.metal,'x');
 const branchUnion=ring(root,.75,4,9,[500,105,120],m.metal,'z');branchUnion.rotation.x=Math.PI/2;
 ring(root,.75,4,6,[500,235,120],m.metal,'x');ring(root,.45,4,7,[778,235,120],m.metal,'x');
 label('Y',[14,7],[494,120,6]);label('TO ATMOSPHERE',[108,7],[649,70,6]);
 const sideLiquid=cylinder(root,A.side.radiusMM,1,[500.5,235,120],fluid,'x');
 const meniscus=mesh(root,new THREE.CircleGeometry(A.side.radiusMM,64),interfaceMat,[560,235,120]);
 meniscus.rotation.y=Math.PI/2;meniscus.material.side=THREE.DoubleSide;
 const rulerTex=texture(2160,200,c=>{
  c.fillStyle='#f5efdc';c.fillRect(0,0,2160,200);c.strokeStyle='#1a3845';c.fillStyle='#1a3845';
  c.textAlign='center';c.textBaseline='middle';c.font='39px sans-serif';
  for(let mm=0;mm<=260;mm+=.5) {
   const x=(mm+5)/270*2160,major=mm%10===0,medium=mm%5===0;
   c.lineWidth=major?2.8:1.2;c.beginPath();c.moveTo(x,0);c.lineTo(x,major?88:medium?63:34);c.stroke();
   if(major)c.fillText(String(mm),x,142);
  }
 });
 box(root,[270,18,2],[630,217,118.8],cream);panel(root,[270,18],[630,217,120],rulerTex);
 label('x / mm',[38,6],[474,217,120.1]);
 box(root,[268,6,8],[630,248,112],m.black);
 label('LINE SCAN / 0.1 mm',[167,7],[631,269,6]);
 for(const x of [500,760])ring(root,.75,3.2,2,[x,235,120],orange,'x');
 // A finite-conductance vent at the dead-volume union; cam and piston brake share state.
 tube([782,235,120],[782,269,120],.15,1,false);
 cylinder(root,5,8,[782,269,122],m.metal);
 const ventLever=h.dialKnob(root,[782,269,133],6);
 h.cable(root,[[782,272,120],[771,282,125],[782,295,130]],m.metal,1);
 cylinder(root,4,9,[782,295,133],cream);
 label('AIR VENT',[63,7],[794,312,6]);
 const outletRuler=texture(1600,140,c=>{
  c.fillStyle='#eae6d7';c.fillRect(0,0,1600,140);c.strokeStyle='#294452';c.fillStyle='#294452';c.font='44px sans-serif';c.textAlign='center';
  for(let mm=0;mm<=200;mm+=5){const x=10+1580*mm/200;c.beginPath();c.moveTo(x,0);c.lineTo(x,mm%20===0?35:18);c.stroke();}
  c.fillText('EFFECTIVE LENGTH 200.0 mm',800,103);
 });
 box(root,[202,17,2],[600,85,118.8],cream);panel(root,[200,16],[600,85,120],outletRuler);
 for(const [x,y] of [[512,216],[748,216],[522,84],[678,84]]) {
  cylinder(root,2.2,117.8,[x,y,58.9],m.metal);box(root,[16,16,4],[x,y,2],teal);
 }
 function vessel(pos,r,height,closed) {
  const [x,y,z]=pos,bottom=z+3;
  cylinder(root,r+4,z,[x,y,z/2],m.black);cylinder(root,r+1.5,3,[x,y,z+1.5],glass);
  const wall=ring(root,r,r+1.5,height,[x,y,bottom+height/2],glass,'z');wall.castShadow=false;
  ring(root,r,r+2.5,2,[x,y,bottom+height],m.metal,'z');
  const liquid=cylinder(root,r,1,[x,y,bottom+.5],fluid);liquid.castShadow=false;
  if(closed)cylinder(root,r+3,5,[x,y,bottom+height+2.5],cream);
  return {r,height,bottom,liquid};
 }
 const source=vessel(L.source,16,A.pump.sourceHeightMM,true),waste=vessel(L.waste,35,102,false);
 label('REFILL RESERVOIR',[101,7],[147,286,6]);label('OPEN / WASTE',[104,8],[730,150,6]);
 for(const v of [10,20,30,40])label(String(v)+' mL',[24,5],[147,217.3,source.bottom+v*1000/(Math.PI*16**2)],'#1b3e4e','y');
 for(const v of [100,200,300])label(String(v)+' —',[27,6],[730,63.3,waste.bottom+v*1000/(Math.PI*35**2)],'#1b3e4e','y');
 h.cable(root,[[147,235,69],[147,187,85],[348,182,91],[348,118,120]],teal,2.4);
 // Pump three-way refill valve isolates the Y while withdrawing from the bottle.
 box(root,[12,12,12],[350,114,120],m.metal);
 const refillLever=h.dialKnob(root,[350,114,134],5);
 const port=cylinder(root,4,4,[699,-174,85],m.metal);label('ATM',[15,5],[698,-187,83]);
 h.cable(root,[[366,-32,89],[405,7,35],[395,80,37]],m.rubber,1.4);
 h.cable(root,[[812,-48,88],[788,10,29],[871,200,40]],m.rubber,1.4);
 h.cable(root,[[578,-21,69],[460,14,34],[462,254,102],[500,248,112]],m.rubber,1.2);
 label('TRAPPED AIR / CAPILLARY FLOW',[415,15],[576,-276,.25]);
 // A short, quasi-steady free jet: its velocity and thinning follow Q and g.
 // It is not a flow meter. The effluent compartment includes this tiny transit.
 const jetGeometry=new THREE.BufferGeometry();
 const jetVertices=new Float32Array(25*9*3),jetIndices=[];
 for(let i=0;i<24;i++)for(let j=0;j<8;j++){const a=i*9+j,b=a+9;jetIndices.push(a,b,a+1,a+1,b,b+1);}
 jetGeometry.setAttribute('position',new THREE.BufferAttribute(jetVertices,3));jetGeometry.setIndex(jetIndices);
 const jet=mesh(root,jetGeometry,fluid);jet.castShadow=false;
 function updateJet(level) {
  const q=state.outletRateMLPerS*1000;
  jet.visible=q>.002;if(!jet.visible)return;
  const v=q/(Math.PI*A.outlet.radiusMM**2),flight=Math.sqrt(2*(120-level)/9806.65);
  for(let i=0;i<=24;i++) {
   const t=flight*i/24,dx=v*t,z=120-4903.325*t*t,speed=Math.hypot(v,9806.65*t);
   const radius=Math.sqrt(q/(Math.PI*speed));
   for(let j=0;j<=8;j++) {
    const a=j/8*TAU,k=(i*9+j)*3;
    jetVertices[k]=700+dx+Math.sin(a)*radius*9806.65*t/speed;
    jetVertices[k+1]=100+Math.cos(a)*radius;
    jetVertices[k+2]=z+Math.sin(a)*radius*v/speed;
   }
  }
  jetGeometry.attributes.position.needsUpdate=true;jetGeometry.computeVertexNormals();jetGeometry.computeBoundingSphere();
 }
 let pumpFace=350,gasFace=800,liquidMeshError=0;
 let maxPenetration=0;
 function sync(){
  h.spin(knobs.rate,-TAU*state.winding.rate+Math.PI/2);h.spin(knobs.gas,-TAU*state.winding.gas+Math.PI/2);
  const r=read(),key=JSON.stringify(r);
  for(const d of displays)if(d.last!==key){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;d.last=key;}
  const pumpLength=state.pumpML*1000/(Math.PI*A.pump.radiusMM**2);
  pumpFace=L.pumpNose[0]-pumpLength;
  pumpLiquid.visible=pumpLength>1e-9;pumpLiquid.scale.x=Math.max(1e-12,pumpLength);pumpLiquid.position.x=350-pumpLength/2;
  pumpPiston.position.x=pumpFace-1.5;pumpRod.position.x=pumpFace-64;
  pumpSlide.position.x=pumpPusher.position.x=pumpFace-125;
  gasFace=L.gasNose[0]+state.gasML*1000/(Math.PI*A.gas.radiusMM**2);
  gasPiston.position.x=gasFace+1.5;gasRod.position.x=gasFace+39;
  gasSlide.position.x=gasPusher.position.x=gasFace+75;
  sideLiquid.visible=state.meniscusMM>1e-9;sideLiquid.scale.x=Math.max(1e-12,state.meniscusMM);
  sideLiquid.position.x=500+state.meniscusMM/2;meniscus.position.x=500+state.meniscusMM;
  h.spin(ventLever,state.ventOpen?Math.PI/2:0);h.spin(refillLever,state.refilling?Math.PI/2:0);
  liquidMeshError=0;
  for(const [v,ml] of [[source,state.sourceML],[waste,state.effluentML]]) {
   const height=ml*1000/(Math.PI*v.r**2);
   v.liquid.visible=height>1e-9;v.liquid.scale.z=Math.max(1e-12,height);v.liquid.position.z=v.bottom+height/2;
   if(v.liquid.visible)liquidMeshError+=Math.abs(Math.PI*v.r**2*v.liquid.scale.z/1000-ml);
   maxPenetration=Math.max(maxPenetration,-height,height-v.height);
  }
  updateJet(waste.bottom+state.effluentML*1000/(Math.PI*waste.r**2));
  maxPenetration=Math.max(maxPenetration,
   107-(knobs.rate.position.z-3.5),107-(knobs.gas.position.z-3.5),
   pumpBack-(pumpFace-3),pumpFace-350,gasFace+3-855,800-gasFace,
   pumpPusher.position.x+4-pumpBack,855-(gasPusher.position.x-3.5),
   -state.meniscusMM,state.meniscusMM-A.side.lengthMM,0);
 }
 const baseRender=stage.render;sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,
  outlet_length_mm:outlet.len,outlet_bore_radius_mm:A.outlet.radiusMM,
  feed_length_mm:feed.len,side_lead_length_mm:lead.len,sensing_length_mm:sensing.len,
  meniscus_mm:meniscus.position.x-L.sideStart[0],side_area_mm2:SIDE_AREA_MM2,
  ruler_alignment_error_mm:Math.abs(meniscus.position.x-L.sideStart[0]-state.meniscusMM),
  optical_quantization_error_mm:Math.abs(read().xMM-state.meniscusMM),
  pump_stroke_mm:350-pumpFace,gas_piston_mm:gasFace-800,
  pump_remaining_geometry_error_ml:Math.abs(Math.PI*6**2*(350-pumpFace)/1000-state.pumpML),
  gas_volume_geometry_error_ml:Math.abs(Math.PI*2**2*(gasFace-800)/1000-state.gasML),
  ...(!aux?{gas_space_ml:gasVolumeML(state.meniscusMM,state.gasML)}:{
   auxiliary_volume_geometry_error_ml:Math.abs(auxiliaryMeshML-(Math.PI*aux.connectorRadiusMM**2*aux.connectorLengthMM+Math.PI*aux.chamberRadiusMM**2*aux.chamberLengthMM-aux.jointOverlapMM3)/1000)
  }),
  liquid_mesh_volume_error_ml:liquidMeshError+Math.abs(sideLiquid.scale.x*SIDE_AREA_MM2/1000-SIDE_AREA_MM2*state.meniscusMM/1000),
  inventory_conservation_error_ml:Math.abs(state.pumpML+state.sourceML+state.effluentML+FIXED_LIQUID_ML+SIDE_AREA_MM2*state.meniscusMM/1000-state.initialInventoryML),
  control_stop_violation:Math.max(0,-state.rateMLMin,state.rateMLMin-A.pump.rateMaxMLMin,
   A.gas.minML-state.gasSetML,state.gasSetML-A.gas.maxML,A.gas.minML-state.gasML,state.gasML-A.gas.maxML),
  scope:'mm: actual piston faces, barrel ends, carriage/guide clearances, knob sweeps, meniscus/ruler and vessel liquid bounds. Static unions and bearing contact excluded. Free jet is quasi-steady; its <0.012 mL transit is assigned to the effluent compartment. No flexible-hose collision solver.'
 };}};
}
