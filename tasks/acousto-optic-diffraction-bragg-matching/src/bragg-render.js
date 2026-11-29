import {createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {B} from './bragg-geometry.js';
import {buildBraggOptics} from './bragg-apparatus.js';
import {braggMechanics} from './bragg-mechanics.js';
const signed=x=>(x<0?'−':'+')+Math.abs(x).toFixed(4);

export function makeBraggRenderer(canvas,state,renderSize=[2560,1440],read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,ring,cylinder,texture,panel}=stage;
 const teal=stage.mat('#254e66',.55,.35),cream=stage.mat('#ececdf',.1,.6);
 const displays=[],knobs={},buttons={},mounts={};
 const print=(t,size,pos,color='#24424d')=>h.print(root,t,size,pos,color);
 box(root,B.base.size,B.base.center,m.bench).name='bench';
 for(const x of [50,1150])box(root,[16,880,14],[x,70,-35],m.black);
 for(const [name,body] of [['source',B.source],['controller',B.controller],['receiver',B.receiver]]){
  const [x,y,z]=body.center,[w,d,ht]=body.size,top=z+ht/2;
  h.housing(root,body.size,body.center,teal,9).name=name+'.body';
  box(root,[w-5,d-5,1.2],[x,y,top+.2],cream).name=name+'.face';
 }
 function display(spec,draw){
  const [w,ht]=spec.size,[x,y,z]=spec.center;
  box(root,[w+6,ht+6,3],[x,y,z+1],m.black);
  const tex=texture(1400,Math.round(1400*ht/w),()=>{}),face=panel(root,[w,ht],[x,y,z+2.6],tex);
  if(face){face.castShadow=false;displays.push({tex,draw});}
 }
 function background(c,title){
  const w=c.canvas.width,ht=c.canvas.height;c.fillStyle='#0f2933';c.fillRect(0,0,w,ht);
  c.fillStyle='#97bdc9';c.textAlign='left';c.textBaseline='middle';c.font=`600 ${ht*.068}px sans-serif`;
  c.fillText(title,w*.04,ht*.1,w*.92);return [w,ht];
 }
 display(B.sourceFace,(c,d)=>{
  const [w,ht]=background(c,'');c.fillStyle='#b6f8dc';c.font=`600 ${ht*.26}px monospace`;
  c.fillText(d.frequencyMHz.toFixed(2)+' MHz',w*.04,ht*.36);
  c.font=`${ht*.118}px monospace`;c.fillStyle='#e4e6bd';c.fillText(`SET ${d.setPowerW.toFixed(2)} W  OUT ${d.rfPowerW.toFixed(2)} W`,w*.04,ht*.66);
  for(const [i,on] of [d.rf,d.laser].entries()){
   c.fillStyle=on?'#65df9f':'#45616a';c.beginPath();c.arc(w*(.055+i*.09),ht*.87,ht*.04,0,2*Math.PI);c.fill();
  }
 });
 display(B.angleFace,(c,d)=>{
  const [w,ht]=background(c,'');c.fillStyle='#b6f8dc';c.font=`600 ${ht*.26}px monospace`;
  c.fillText(signed(d.encoderDeg)+'°',w*.045,ht*.37);
  c.font=`${ht*.12}px monospace`;c.fillStyle='#e4e6bd';c.fillText(`SET ${signed(d.angleSetDeg)}°`,w*.045,ht*.65);
 });
 display(B.meterFace,(c,d)=>{
  const [w,ht]=background(c,'');
  const powers=[d.leftMw,d.zeroMw,d.rightMw],labels=['1','2','3'];
  for(let i=0;i<3;i++){
   const y=ht*(.24+i*.25);c.font=`600 ${ht*.09}px monospace`;c.fillStyle='#b6f8dc';
   c.fillText(labels[i],w*.045,y);c.fillText(powers[i].toFixed(4)+' mW',w*.25,y);
  }
 });
 for(const id of ['frequency','amplitude','angle']){
  const p=B.controls[id],spec=B[id],seat=B.knob.mount;
  mounts[id]=ring(root,seat.inner,seat.outer,seat.height,[p[0],p[1],p[2]+seat.z],m.metal,'z');mounts[id].name=id+'.annular-mount';
  const ticks=texture(512,512,c=>{c.clearRect(0,0,512,512);c.strokeStyle='#244351';for(let i=0;i<40;i++){
   const a=i*Math.PI/20;c.lineWidth=i%4?1.5:3;c.beginPath();c.moveTo(256+204*Math.cos(a),256+204*Math.sin(a));c.lineTo(256+236*Math.cos(a),256+236*Math.sin(a));c.stroke();}});
  const face=panel(root,[76,76],[p[0],p[1],p[2]+seat.z],ticks);if(face){face.material.transparent=true;face.castShadow=false;face.userData.ignoreRay=true;}
  knobs[id]=h.dialKnob(root,p,B.knob.radius);stage.register(id,knobs[id],['turn']);
 }
 for(const id of ['laser','rf']){
  const p=B.controls[id],seat=B.button.mount;
  mounts[id]=ring(root,seat.inner,seat.outer,seat.height,[p[0],p[1],p[2]+seat.z],m.metal,'z');mounts[id].name=id+'.annular-mount';
  buttons[id]=cylinder(root,B.button.radius,B.button.height,p,stage.mat('#456274',.4,.4));stage.register(id,buttons[id],['press']);
 }
 h.terminal(root,[372,-179,80],m.metal);
 const optics=buildBraggOptics(stage,h);
 // Coplanar silk-screen/LCD faces must remain readable at the long overview
 // camera distance. Standard depth bias for decals, not moved scales or solids.
 root.traverse(o=>{if(o.isMesh&&o.geometry.type==='PlaneGeometry'){
  o.material.polygonOffset=true;o.material.polygonOffsetFactor=-1;o.material.polygonOffsetUnits=-1;
 }});
 let last=null;
 function sync(){
  const d=read();optics.update(d,state.angleDeg);
  for(const id of Object.keys(knobs))h.spin(knobs[id],-2*Math.PI*state.winding[id]);
  for(const id of Object.keys(buttons)){
   buttons[id].position.z=B.controls[id][2]-state.buttonTravel[id];
   buttons[id].material.color.set(d[id]?(id==='laser'?'#49b17f':'#dca645'):'#42555c');
  }
  if(d!==last)for(const item of displays){item.draw(item.tex.canvas.getContext('2d'),d);item.tex.texture.needsUpdate=true;}
  last=d;
 }
 sync();
 const physicsReport=braggMechanics(stage,state,{knobs,buttons,mounts,...optics},read);
 const render=stage.render;
 return {...stage,render(view){sync();render(view);},physicsReport,audit:physicsReport};
}
