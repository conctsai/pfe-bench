import {SWITCH,TOPOLOGY_LABELS,topologyName} from './geometry.js';

export function makeWindingSelector(stage,h,s){
 const {root,materials:m,box,cylinder,register,texture,panel,bolt}=stage;
 const [x,y,z]=SWITCH.center,[kx,ky,kz]=SWITCH.knob;
 box(root,[11,51,14],[409,-155,54],m.metal);
 box(root,[11,51,14],[409,-155,108],m.metal);
 box(root,SWITCH.size,SWITCH.center,m.blue);
 box(root,[44,2,76],[x,SWITCH.face+.9,z],m.black);
 for(const a of [-1,1])for(const b of [-1,1])bolt(root,[x+a*19,SWITCH.face-.21,z+b*34],1.8,'y');
 cylinder(root,8.6,2,[kx,SWITCH.face-1,kz],m.metal,'y');
 cylinder(root,3.4,6,[kx,-200.3,kz],m.steel,'y');
 const knob=stage.knob(root,SWITCH.knob,s.instrument.meter==='analog'?8.8:7.2,'y');
 register('winding',knob,['turn']);
 h.print(root,'+ +',[11,4.5],[x+14,SWITCH.face-.27,kz+11],'#e8eee7','y');
 h.print(root,'+ −',[11,4.5],[x-13,SWITCH.face-.27,kz-12],'#e8eee7','y');
 const readout=texture(400,125,()=>{});
 panel(root,[38,12],[x,SWITCH.face-.24,62],readout,'y');
 h.print(root,'UPPER',[28,5],[x,SWITCH.face-.27,49],'#dce7eb','y');
 for(const dx of [-9,9])h.terminal(root,[x+dx,y+17,z+41],dx>0?m.ink:m.blue);
 for(const sign of [-1,1]){
  h.cable(root,[[x+sign*9,y+17,z+53],[463+sign*5,-128,105],[487+sign*5,-89,29],
   [352,38+sign*5,19],[140,109+sign*5,20],[120,111+sign*5,206],[110,55+sign*7,205],
   [101,38+sign*3,205]],sign>0?m.blue:m.rubber,1.45);
  box(root,[8,6,6],[101,38+sign*3,205],m.black);
 }
 for(const sign of [-1,1])for(const z of [115,205]){
  const brace=box(root,[46,14,7],[sign*80,89.5,z],m.metal);
  brace.rotation.z=Math.atan2(19,sign*40);
  bolt(root,[sign*63,82,z+3.95],2.1);
 }
 let prior=null;
 return ()=>{
  h.spin(knob,-s.gradient.selector*Math.PI/2);
  const label=TOPOLOGY_LABELS[topologyName(s.gradient.selector)];
  if(!readout||label===prior)return;
  prior=label;
  const c=readout.canvas.getContext('2d');
  c.fillStyle='#344b4e';c.fillRect(0,0,400,125);
  c.fillStyle='#dcebd7';c.textAlign='center';c.font='52px monospace';c.fillText(label,200,83);
  readout.texture.needsUpdate=true;
 };
}
