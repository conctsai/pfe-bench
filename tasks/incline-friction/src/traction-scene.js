import {THREE,createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';
import {H,scopePosition,scopeTop,railPoint} from './traction-geometry.js';

export function tractionScene(canvas,state,renderSize,read) {
 const stage=createStage(canvas,{renderSize}),h=hardware(stage);
 const {root,materials:m,box,cylinder,texture,panel}=stage;
 const teal=stage.mat('#286167',.5,.4),cream=stage.mat('#e7e1cb',.1,.68);
 const red=stage.mat('#bd4734',.25,.45),oak=stage.mat('#a77a46',.1,.8),blue=stage.mat('#285880',.5,.4);
 const colors={teal,cream,red,oak,blue};
 box(root,[1090,660,28],[565,0,226],m.bench);
 box(root,[1090,12,36],[565,324,232],m.black);
 for(const x of [115,1035])for(const y of [-258,258]){
  box(root,[36,36,470],[x,y,-9],m.metal);box(root,[70,65,12],[x,y,-250],m.rubber);
 }
 box(root,[1620,1030,18],[645,15,-271],m.bench);
 h.housing(root,[1010,310,22],[600,55,257],teal,5);
 for(const x of [160,1040])box(root,[36,290,8],[x,55,272],m.black);
 const track=new THREE.Group();track.position.set(...railPoint(0));root.add(track);
 box(track,[H.length,G.trackWidth,G.trackDepth],[H.length/2,0,-8],m.metal);
 for(const y of [-62,62])box(track,[H.length,3,17],[H.length/2,y,-8.5],m.metal);
 for(const s of [8,H.length-8]) {
  box(track,[8,118,17],[s,0,8.5],m.rubber);
  for(const y of [-49,49])stage.bolt(track,[s,y,17.7],2.5);
 }
 // The actual hinge and TR16x4 saddle remain. A steel pin locks the zero-height
 // saddle to its short support bracket; there is no hidden adjustable incline.
 for(const y of [-30,120]) {
  cylinder(root,13,8,[990,y,278],m.metal);
  box(root,[36,20,54],[990,y,309],teal);
  cylinder(root,15,24,[990,y,340],m.metal,'y');
 }
 cylinder(root,6,168,[990,45,340],m.steel,'y');
 cylinder(root,15,8,[460,156,278],m.metal);
 for(const x of [429,491])box(root,[12,42,80],[x,156,322],teal);
 cylinder(root,8,72,[460,156,320],m.steel);
 for(let z=286;z<357;z+=4)cylinder(root,8.6,.9,[460,156,z],m.metal);
 box(root,[88,42,16],[460,156,316],teal);
 cylinder(root,4,111,[460,100.5,316],m.steel,'y');
 cylinder(root,8,98,[460,45,316],m.black,'y');
 cylinder(root,4,94,[460,156,316],red,'x');
 h.print(root,'ZERO LOCK PIN',[103,10],[460,155,367]);
 h.print(root,'SAME CONTACT TRACK  /  820 mm',[265,12],[280,173,269]);
 const ruler=texture(4096,128,c=>{
  c.fillStyle='#e8e5d4';c.fillRect(0,0,4096,128);c.fillStyle=c.strokeStyle='#263944';
  for(let s=14;s<=H.length-14;s++) {
   const x=(s-14)/(H.length-28)*4096;c.lineWidth=s%10===0?2.3:1.1;
   c.beginPath();c.moveTo(x,0);c.lineTo(x,s%10===0?58:s%5===0?40:23);c.stroke();
   if(s%50===0){c.font='34px sans-serif';c.textAlign='center';c.fillText(String(s),x,104);}
  }
 });
 panel(track,[H.length-28,18],[H.length/2,-52,.3],ruler);
 h.print(track,'x  /  mm',[65,9],[60,-64,-7],'#263944','y');
 const code=texture(4096,32,c=>{c.fillStyle='#d4d7cc';c.fillRect(0,0,4096,32);c.fillStyle='#17272b';for(let i=0;i<4096;i+=4)c.fillRect(i,0,2,32);});
 panel(track,[792,8],[410,52,.35],code);
 const block=new THREE.Group();track.add(block);
 box(block,[72,48,3],[0,0,1.5],state.specimen==='A'?oak:m.rubber);
 box(block,[64,44,19],[0,0,12.5],state.specimen==='A'?oak:blue);
 box(block,[56,38,3],[0,0,23.5],cream);
 box(block,[G.flagWidth,2,G.flagHeight],[0,0,G.blockHeight+G.flagHeight/2],m.ink);
 h.print(block,'40.00 mm',[35,8],[0,-1.15,41],'#eeeedd','y');
 h.print(block,state.specimen+'  /  M = 500.0 g',[63,8],[0,-24.3,12],'#172c32','y');
 for(const x of [-23,23])for(const y of [-13,13])stage.bolt(block,[x,y,25.5],2);
 box(block,[2,34,1],[0,-39,1.2],red);
 box(block,[10,29,7],[0,34,12],m.black);
 box(block,[14,12,7],[0,48,7],m.black);
 box(block,[7,12,19],[32,0,24],m.metal);
 const towEye=stage.ring(block,2.2,4.2,3,[H.nose,0,H.pullHeight],m.steel,'z');towEye.rotation.x=Math.PI/2;
 stage.register('block',block,['pick']);
 // Fixed level window and lock, not a friction/critical-angle indicator.
 box(root,[156,39,10],[870,-44,352],cream);
 h.print(root,'0.00°   LOCKED',[135,13],[870,-44,357.2]);
 cylinder(root,4,12,[946,-44,354],red);
 h.print(root,'g = 9.80665 m/s²',[160,10],[695,168,269]);
 h.print(root,'M: balance ±0.1 g',[155,9],[900,168,269]);

 const displays=[];
 function screen(size,pos,draw,resolution=2000) {
  const tex=texture(resolution,Math.round(resolution*size[1]/size[0]),()=>{});
  if(tex){const p=panel(root,size,pos,tex);p.castShadow=false;displays.push({tex,draw});}
 }
 h.housing(root,[438,252,64],scopePosition,teal,9);
 box(root,[430,244,2],[557,-225,scopeTop-1],cream);
 box(root,[406,189,2],[557,-204,scopeTop+1],m.black);
 function button(id,label,x,y,z=scopeTop+5) {
  cylinder(root,11,3,[x,y,z-2],m.metal);
  const b=cylinder(root,8.5,5,[x,y,z],red);stage.register(id,b,['press']);
  h.print(root,label,[70,8],[x,y-17,z-3]);return b;
 }
 button('record','REC / HOLD',403,-323);
 button('clear','CLEAR',487,-323);
 const cursor=h.dialKnob(root,[701,-324,scopeTop+5],17);stage.register('cursor',cursor,['turn']);
 h.print(root,'CURSOR   0.100 s / rev',[135,8],[626,-337,scopeTop+.2]);
 h.print(root,'200 Hz  /  8 s MEMORY',[150,8],[557,-108,scopeTop+.2]);
 function syncCommon() {
  block.position.x=state.sMm;
  h.spin(cursor,-2*Math.PI*state.cursorIndex*H.sampleDt/.1);
  const r=read();for(const d of displays){d.draw(d.tex.canvas.getContext('2d'),r);d.tex.texture.needsUpdate=true;}
 }
 return {stage,h,m,colors,track,block,screen,button,syncCommon};
}
