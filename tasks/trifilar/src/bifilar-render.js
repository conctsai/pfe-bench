import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {makeTimer} from './timer.js';
import {B,radians,suspension,endpoints} from './bifilar-geometry.js';

export const BIFILAR_FRONT={horizontal:10,vertical:17,zoom:.64,target:[0,0,510]};
export const massView=()=>({horizontal:0,vertical:0,zoom:3.7,target:[-310,-34,585]});
export const controlsView=()=>({horizontal:0,vertical:0,zoom:2.7,target:[315,-38,801]});
export const headView=()=>({horizontal:0,vertical:28,zoom:4,target:[0,-5,975]});
export const specimenView=s=>({horizontal:0,vertical:68,zoom:3.4,target:[0,-36,suspension(s).topMm]});
export const scaleView=s=>({horizontal:0,vertical:0,zoom:4.8,target:[-186,-18.1,B.top-s.lengthMm+16]});
export const angleView=s=>({horizontal:0,vertical:72,zoom:6.3,target:[0,-77,suspension(s).topMm]});
export const timerView=()=>({horizontal:0,vertical:0,zoom:3.8,target:[315,-66,431]});
export const motionView=s=>({horizontal:0,vertical:34,zoom:s.lengthMm>600?1.75:2.3,target:[158,-26,B.top-s.lengthMm-5]});

export function makeBifilarRenderer(canvas,s,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,texture,panel,register}=stage;
 const h=hardware(stage),red=stage.mat('#ad3f2d',.12,.65),carbon=stage.mat('#29383e',.2,.52);
 const brass=stage.mat('#bc9f65',.72,.3),cream=stage.mat('#eee9d9',.06,.75);
 const wireMaterial=stage.mat('#243442',.08,.62),green=stage.mat('#307455',.1,.7);
 const group=(parent,pos=[0,0,0])=>{const g=new THREE.Group();g.position.set(...pos);parent.add(g);return g;};
 const label=(parent,text,size,pos,color='#233542',axis='y')=>h.print(parent,text,size,pos,color,axis);
 function face(parent,size,pos,tex,axis='y'){
  const p=panel(parent,size,pos,tex,axis);if(p){p.castShadow=false;p.material.polygonOffset=true;p.material.polygonOffsetFactor=-1;p.material.polygonOffsetUnits=-1;}return p;
 }
 stage.scene.traverse(o=>{if(o.isDirectionalLight&&o.castShadow){o.target.position.set(0,0,510);Object.assign(o.shadow.camera,{left:-650,right:650,top:1150,bottom:-450});}});
 box(root,[1110,465,24],[0,30,-12],m.bench);
 for(const x of [-225,225]){
  box(root,[22,24,1050],[x,100,525],m.metal);
  box(root,[110,150,10],[x,85,5],m.black);
 }
 box(root,[482,30,24],[0,100,1050],m.metal);
 box(root,[34,115,18],[0,46,1035],m.metal);
 cylinder(root,10,66,[0,0,1004],m.steel);
 label(root,'DIRECT BIFILAR  /  X',[268,17],[0,83.9,1050]);
 // One screw-driven sight carriage is mechanically geared to the two equal
 // payout drums. It is supported by the frame, never by the suspension lines.
 cylinder(root,4.5,810,[-156,15,555],m.steel);
 box(root,[17,17,824],[-148,34,555],m.black);
 box(root,[32,4,800],[-190,-16,560],cream);
 const ruler=texture(256,4096,c=>{
  c.fillStyle='#eee9d9';c.fillRect(0,0,256,4096);c.strokeStyle=c.fillStyle='#233543';c.lineWidth=1.4;c.font='53px sans-serif';c.textAlign='left';c.textBaseline='middle';
  for(let i=0;i<=1600;i++){const v=i/2,y=v/800*4096;const w=i%20===0?84:i%10===0?61:i%2===0?39:23;c.beginPath();c.moveTo(256-w,y);c.lineTo(256,y);c.stroke();if(i%40===0)c.fillText(v,7,Math.max(23,Math.min(4070,y)));}
 });
 face(root,[32,800],[-190,-18.02,560],ruler);
 label(root,'mm',[28,13],[-190,-18.1,977]);
 box(root,[34,2,.5],[-156,-16,960],m.ink);

 const head=group(root,[0,0,B.top]);
 box(head,[182,24,12],[0,0,13],m.metal);
 cylinder(head,3,170,[0,0,29],m.steel,'x');
 const headScale=texture(2048,192,c=>{
  c.fillStyle='#eeeadc';c.fillRect(0,0,2048,192);c.fillStyle=c.strokeStyle='#21323c';c.font='59px sans-serif';c.textAlign='center';
  for(let v=-80;v<=80;v+=.5){const x=(v+80)/160*2048;c.beginPath();c.moveTo(x,v%10===0?82:v%1===0?120:147);c.lineTo(x,192);c.stroke();if(v%10===0)c.fillText(v,Math.max(36,Math.min(2010,x)),62);}
 });
 face(head,[160,15],[0,-12.04,14],headScale);
 const anchors=[-1,1].map(sign=>{
  const a=group(head);box(a,[11,22,9],[0,0,2],m.black);
  ring(a,.65,2.5,1,[0,0,0],m.steel,'z');
  cylinder(a,7,8,[0,0,29],m.black,'x');
  box(a,[.35,.5,13],[0,-12.7,14],red);
  return {sign,object:a};
 });
 label(head,'x / mm',[40,7],[0,-12.1,33]);

 // Calibration certificate: no target inertia, density distribution or formula.
 box(root,[226,12,177],[-310,-25,585],cream);
 box(root,[14,16,486],[-310,0,243],m.metal);
 box(root,[130,95,8],[-310,0,4],m.black);
 const certificate=texture(1200,900,c=>{
  c.fillStyle='#f0ecdf';c.fillRect(0,0,1200,900);c.fillStyle='#263a44';c.textAlign='center';c.textBaseline='middle';
  const line=(text,y,font)=>{c.font=font;c.fillText(text,600,y,1130);};
  line('HANGING MASS CERTIFICATE',84,'bold 56px sans-serif');
  line('Specimen X  /  integral body ties',190,'43px sans-serif');
  line('M = '+s.certifiedMassKg.toFixed(5)+' kg',315,'bold 72px monospace');
  line('Balance uncertainty: 0.00005 kg',424,'39px sans-serif');
  line('Includes two balanced foil indices',515,'40px sans-serif');
  line('Indices total < 0.00002 kg; no carrier',592,'37px sans-serif');
  line('g = 9.80665 m/s²',714,'50px monospace');
  line('Two equal lines  /  free length in mm',817,'38px sans-serif');
 });
 face(root,[220,171],[-310,-31.04,585],certificate);
 const updateTimer=makeTimer(stage,s);
 box(root,[18,25,333],[315,-10,166.5],m.metal);
 box(root,[150,115,10],[315,-10,5],m.black);
 label(root,'STOPWATCH  /  s',[156,11],[315,-65,521]);

 const consoleGroup=group(root,[315,0,800]);
 box(consoleGroup,[224,54,248],[0,-8,0],m.blue);
 box(consoleGroup,[216,1,240],[0,-35.6,0],cream);
 label(consoleGroup,'BIFILAR GEOMETRY',[200,12],[0,-36.3,108]);
 // Flexible shafts and a fixed common gearbox, not extra suspended masses.
 box(root,[19,35,197],[315,21,969],m.black);
 cylinder(root,3,315,[157.5,30,1060],m.steel,'x');
 box(root,[36,45,35],[0,23,1055],m.black);
 const counterFaces=[],knobs=[];
 function counter(id,z,title,unit,pitch,value){
  const tex=texture(1024,296,()=>{});
  box(consoleGroup,[151,3,42],[-27,-37,z],m.black);
  face(consoleGroup,[145,39],[-27,-38.6,z],tex);
  const k=stage.knob(consoleGroup,[84,-44,z],13,'y');register(id,k,['turn']);knobs.push({id,k});
  label(consoleGroup,pitch,[49,9],[84,-36.4,z-27]);
  if(tex)counterFaces.push({tex,title,unit,value,last:null});
 }
 counter('length',66,'FREE LINE LENGTH','mm','20 mm/rev',r=>r.lengthMm.toFixed(1));
 counter('span',-7,'UPPER FULL SPAN','mm','1 mm/rev',r=>r.upperSpanMm.toFixed(1));
 counter('azimuth',-80,'HEAD AZIMUTH','deg','0.5 deg/rev',r=>(r.headAngleDeg>=0?'+':'')+r.headAngleDeg.toFixed(1));
 function updateCounters(r){
  for(const f of counterFaces){const value=f.value(r);if(f.last===value)continue;f.last=value;
   const c=f.tex.canvas.getContext('2d');c.fillStyle='#e1e8d8';c.fillRect(0,0,1024,296);c.fillStyle='#243d36';c.textBaseline='middle';c.textAlign='left';c.font='40px sans-serif';c.fillText(f.title,27,46);c.textAlign='right';c.font='bold 144px monospace';c.fillText(value,834,176,790);c.font='43px sans-serif';c.fillText(f.unit,991,201);f.tex.texture.needsUpdate=true;
  }
  for(const {id,k}of knobs)h.spin(k,-2*Math.PI*s.winding[id]);
 }
 const sample=group(root);
 const caseMaterial=s.instrument.case==='black'?m.black:brass;
 ring(sample,25,72,17.4,[0,0,0],caseMaterial,'z');
 ring(sample,25,72,.3,[0,0,8.85],m.metal,'z');
 ring(sample,25,72,.3,[0,0,-8.85],m.metal,'z');
 register('sample',sample,['pick']);
 const bodyScale=texture(2048,192,c=>{
  c.clearRect(0,0,2048,192);c.fillStyle=c.strokeStyle='#183548';c.textAlign='center';c.font='66px sans-serif';
  for(const sign of [-1,1])for(let v=28;v<=70;v+=.5){const x=(sign*v+73)/146*2048;c.beginPath();c.moveTo(x,v%10===0?73:v%1===0?110:140);c.lineTo(x,190);c.stroke();if(v%10===0)c.fillText(v,x,65);}
 });
 const bs=face(sample,[146,12],[0,-7,9.03],bodyScale,'z');
 if(bs){bs.material.transparent=true;bs.material.alphaTest=.1;bs.userData.ignoreRay=true;}
 for(const sign of [-1,1]){
  // Flush bonded filament terminations on X itself, not on a platform.
  cylinder(sample,1.5,.02,[sign*B.halfSpacing,0,9.01],m.ink);
  ring(sample,1.7,2.1,.02,[sign*B.halfSpacing,0,9.02],red,'z');
  box(sample,[B.indexWidth,B.indexOuter-B.indexInner,B.indexThickness],[0,sign*(B.indexInner+B.indexOuter)/2,9+B.indexThickness/2],carbon);
 }
 box(sample,[.55,30,.025],[0,-81,9+B.indexThickness+.013],red);
 box(sample,[.55,28,.025],[0,82,9+B.indexThickness+.013],cream);
 label(sample,'X  /  SEALED',[54,8],[0,-46,9.06],'#183548','z');
 label(sample,'BODY x / mm',[52,6],[0,47,9.06],'#183548','z');
 const wires=[0,1].map(()=>cylinder(root,B.wireRadius,1,[0,0,0],wireMaterial));
 function updateSpecimen(){
  const g=suspension(s);sample.position.z=g.centerMm;sample.rotation.z=s.theta;
  endpoints(s).forEach((e,i)=>{
   const a=new THREE.Vector3(...e.upper),b=new THREE.Vector3(...e.lower),d=b.clone().sub(a),w=wires[i];
   w.position.copy(a.clone().add(b).multiplyScalar(.5));w.scale.z=d.length();
   w.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),d.normalize());
  });
 }
 const carriage=group(root);
 box(carriage,[22,31,36],[-156,16,-12],m.blue);
 box(carriage,[51,12,6],[-130,0,-7],m.metal);
 box(carriage,[31,2,.55],[-173,-19,0],red);
 ring(carriage,79,110,3,[0,0,-2.5],cream,'z');
 const angular=texture(1536,1536,c=>{
  c.clearRect(0,0,1536,1536);c.translate(768,768);c.strokeStyle=c.fillStyle='#19374a';c.textAlign='center';c.textBaseline='middle';
  const scale=768/110;
  for(let d=-40;d<=40;d+=.5){const a=radians(d),inner=d%5===0?80:d%1===0?84:87,outer=92;c.lineWidth=d%5===0?2.5:1.2;c.beginPath();c.moveTo(scale*inner*Math.sin(a),scale*inner*Math.cos(a));c.lineTo(scale*outer*Math.sin(a),scale*outer*Math.cos(a));c.stroke();if(d%5===0){c.font='33px sans-serif';c.fillText(String(d),scale*101*Math.sin(a),scale*101*Math.cos(a));}}
  c.font='40px sans-serif';c.fillText('deg',0,scale*109-18);
  c.font='34px sans-serif';c.fillText('FIXED REFERENCE',0,-scale*100);
 });
 const ap=face(carriage,[220,220],[0,0,-.98],angular,'z');
 if(ap){ap.material.transparent=true;ap.material.alphaTest=.1;ap.userData.ignoreRay=true;}
 for(const sign of [-1,1]){
  const a=radians(sign*B.stopAzimuth);cylinder(carriage,B.stopPinRadius,9,[B.stopRadius*Math.sin(a),-B.stopRadius*Math.cos(a),3.75],red);
 }
 const gripFrame=group(carriage),pads=[];
 ring(gripFrame,105,113,4,[0,0,-13],m.black,'z');
 for(const sign of [-1,1]){
  const pad=box(gripFrame,[8,14,8],[sign*76,0,-9],red);
  const jaw=box(gripFrame,[13,14,5],[sign*86.5,0,-9],m.steel);
  box(gripFrame,[23,9,4],[sign*101,0,-12],m.metal);
  pads.push({sign,pad,jaw});
 }
 box(carriage,[63,50,85],[158,0,-36],m.blue);
 box(carriage,[59,1,81],[158,-25.6,-36],cream);
 label(carriage,'TWIST',[50,7],[158,-26.2,0]);
 const twist=stage.knob(carriage,[158,-34,-20],12,'y');register('twist',twist,['turn']);
 label(carriage,'1 deg/rev',[52,7],[158,-26.2,-39]);
 const brake=group(carriage,[158,-29,-59]);cylinder(brake,9,5,[0,0,0],m.black,'y');register('grip',brake,['press']);
 label(carriage,'HOLD / FREE',[55,7],[158,-26.2,-73]);
 const brakeMark=cylinder(carriage,3,1,[180,-27,-58],red,'y');
 label(carriage,'EXTERNAL BRAKE',[80,6],[147,-25.8,-83]);
 function updateCarriage(){
  carriage.position.z=B.top-s.lengthMm;gripFrame.rotation.z=radians(s.gripAngleDeg);
  for(const p of pads){p.pad.position.x=p.sign*(76+(s.brake?0:10));p.jaw.position.x=p.sign*(86.5+(s.brake?0:10));}
  h.spin(twist,-2*Math.PI*s.winding.twist);
  brake.position.y=s.brake?-28:-30;brakeMark.material=s.brake?red:green;
 }
 function update(){head.rotation.z=radians(s.headAngleDeg);for(const a of anchors)a.object.position.x=a.sign*s.headHalfSpacingMm;updateCounters(read());updateSpecimen();updateCarriage();updateTimer();}
 return {...stage,render(view){update();stage.render(view);},audit:()=>read().physics};
}
