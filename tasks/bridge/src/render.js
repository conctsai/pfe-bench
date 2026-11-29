import {createStage,THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {DECADES} from './physics.js';
export const FRONT={horizontal:0,vertical:57,zoom:1.05,target:[0,30,55]};
export const DIAL_X=[-405,-305,-205,-105,-5];
export function makeBridgeRenderer(canvas,s,renderSize=[2560,1440]){
 const stage=createStage(canvas,{renderSize}),{root,materials:m,box,cylinder,ring,panel,texture,register}=stage,h=hardware(stage);
 box(root,[1180,660,24],[0,25,-18],m.bench);
 h.housing(root,[570,235,60],[-205,5,36],m.black,8);box(root,[555,220,2],[-205,5,67],m.metal);
 const dials=[];
 for(let i=0;i<5;i++){
  const x=DIAL_X[i],tex=texture(512,512,c=>{
   c.fillStyle='#d6dce0';c.fillRect(0,0,512,512);c.translate(256,256);c.strokeStyle='#17222a';c.fillStyle='#17222a';c.textAlign='center';c.textBaseline='middle';c.font='27px sans-serif';
   for(let n=0;n<=9;n++){const a=(135-30*n)*Math.PI/180;c.beginPath();c.moveTo(148*Math.cos(a),-148*Math.sin(a));c.lineTo(164*Math.cos(a),-164*Math.sin(a));c.stroke();c.fillText(n,196*Math.cos(a),-196*Math.sin(a));}
  });
  panel(root,[92,92],[x,20,68.1],tex);ring(root,28,31,1,[x,20,69],m.steel,'z');
  const k=h.dialKnob(root,[x,20,76],25);dials.push(k);register('dial:'+i,k,['turn']);h.print(root,'×'+DECADES[i]+' Ω',[70,10],[x,-55,68.2]);
 }
 h.print(root,'R',[16,14],[-205,94,68.2]);
 const red=new THREE.MeshStandardMaterial({color:'#a63d31',roughness:.6}),green=new THREE.MeshStandardMaterial({color:'#214a48',roughness:.6});
 h.housing(root,[224,210,82],[310,55,47],green,9);box(root,[206,188,2],[310,55,89],m.metal);
 const meter=texture(768,512,c=>{
  c.fillStyle='#ede9d7';c.fillRect(0,0,768,512);c.translate(384,430);c.strokeStyle='#28302c';c.fillStyle='#28302c';c.lineWidth=2;c.textAlign='center';c.textBaseline='middle';
  for(let n=-30;n<=30;n+=2){const a=(90-n*1.5)*Math.PI/180,r=306;c.beginPath();c.moveTo((r-(n%10===0?22:12))*Math.cos(a),-(r-(n%10===0?22:12))*Math.sin(a));c.lineTo(r*Math.cos(a),-r*Math.sin(a));c.stroke();if(n%10===0){c.font='30px sans-serif';c.fillText(n,344*Math.cos(a),-344*Math.sin(a));}}
  c.font='30px sans-serif';c.fillText('µA',0,-100);
 });
 box(root,[188,132,4],[310,76,92],m.black);const analogFace=panel(root,[180,120],[310,76,94.1],meter);if(analogFace)analogFace.visible=s.instrument.detector==='analog';
 const pivot=new THREE.Group();pivot.position.set(310,35.2,95.2);root.add(pivot);
 const needle=box(pivot,[.8,73,1],[0,36.5,0],red);cylinder(pivot,5,2,[0,0,0],m.black);
 const digital=texture(768,512,()=>{});const screen=panel(root,[180,120],[310,76,94.1],digital);
 if(screen)screen.visible=s.instrument.detector==='digital';pivot.visible=s.instrument.detector==='analog';
 const zero=h.dialKnob(root,[310,-16,97],12);register('zero',zero,['turn']);
 h.housing(root,[278,112,52],[285,-175,32],m.black,7);box(root,[263,98,2],[285,-175,59],m.metal);
 const switches={};for(const [id,x,label] of [['power',190,'⏻'],['protect',252,'G'],['swap',314,'I / II'],['key',376,'K']]){
  const toggle=h.toggle(root,[x,-173,63]);switches[id]=toggle;register(id,toggle.base,['press']);h.print(root,label,[32,10],[x,-212,60.2]);
 }
 h.print(root,'100 kΩ',[38,8],[252,-138,60.2]);
 h.print(root,'1 : 1',[34,9],[314,-138,60.2]);
 for(const [cx,cy,w,hh,z] of [[-205,5,555,220,69],[310,55,206,188,91],[285,-175,263,98,61],[-380,226,150,81,62]])for(const x of [-w/2+8,w/2-8])for(const y of [-hh/2+8,hh/2-8])stage.bolt(root,[cx+x,cy+y,z],2.4);
 h.housing(root,[170,100,53],[-380,226,32.5],m.black,6);box(root,[150,81,2],[-380,226,60],m.metal);h.print(root,'Rₓ',[28,15],[-380,226,61.2]);
 // Fixed wired network. Each terminal belongs to a real solved circuit node.
 const pR=h.terminal(root,[-450,95,70],red),pR2=h.terminal(root,[40,95,70]);
 const pX=h.terminal(root,[-420,246,63],red),pX2=h.terminal(root,[-340,246,63]);
 const pG=h.terminal(root,[235,144,92],red),pG2=h.terminal(root,[385,144,92]);
 const pV=h.terminal(root,[174,-145,61],red),pV2=h.terminal(root,[397,-145,61]);
 h.cable(root,[pR,[-486,135,75],[-485,278,62],pX],red);
 h.cable(root,[pX2,[-270,288,62],[120,280,34],[218,209,52],pG]);
 h.cable(root,[pR2,[92,128,75],[144,187,42],[410,207,52],pG2],red);
 h.cable(root,[pV,[130,-105,48],[104,-26,29],[54,94,67],pR2],red);
 h.cable(root,[pV2,[446,-112,55],[471,185,30],[80,309,24],[-465,305,37],pX]);
 function update(){
  dials.forEach((k,i)=>h.spin(k,(135-30*s.dials[i])*Math.PI/180));h.spin(zero,-s.zeroAdjust/.2*2*Math.PI);
  for(const [id,t] of Object.entries(switches)){const on=id==='protect'?s.protected:s[id];t.lever.rotation.x=(on?1:-1)*.38;}
  pivot.rotation.z=-s.pointer*Math.PI/4;
  if(digital){const c=digital.canvas.getContext('2d');c.fillStyle='#18281e';c.fillRect(0,0,768,512);c.fillStyle='#bdd8a7';c.font='96px monospace';c.textAlign='center';c.textBaseline='middle';c.fillText(Math.abs(s.pointer)>1?'OL':(s.pointer*30).toFixed(2),384,230);c.font='48px sans-serif';c.fillText('µA',384,360);digital.texture.needsUpdate=true;}
 }
 function audit(){
  update();root.updateWorldMatrix(true,true);
  // Moving dial knobs have a circular swept envelope. The zero screw and
  // needle occupy a separate enclosure; shafts through their bearings are
  // intentional joints, not solid-against-solid collision contacts.
  const gaps=dials.map(k=>new THREE.Box3().setFromObject(k).min.z-69.5);
  const needleTip=new THREE.Vector3(0,73,0).applyMatrix4(pivot.matrixWorld);
  const needleMargin=Math.min(needleTip.x-220,400-needleTip.x,needleTip.y-16,136-needleTip.y);
  const minimumClearance=Math.min(...gaps,s.instrument.detector==='analog'?needleMargin:Infinity);
  return {model:'fixed apparatus with constrained rotary joints',minimumClearance,max_penetration:Math.max(0,-minimumClearance),max_recorded_penetration:Math.max(0,-minimumClearance)};
 }
 return {...stage,render(view){update();stage.render(view);},audit};
}
