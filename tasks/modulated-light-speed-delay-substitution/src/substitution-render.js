import {createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {D} from './substitution-geometry.js';
import {drawSubstitutionScreen} from './substitution-display.js';
import {buildSubstitutionApparatus} from './substitution-apparatus.js';

export function makeSubstitutionRenderer(canvas,state,renderSize,readDisplay) {
 const stage=createStage(canvas,{renderSize});
 const {root,box,cylinder,ring,texture,panel,materials:m}=stage,h=hardware(stage);
 const plum=stage.mat('#625971',.42,.42),cream=stage.mat('#ece6d6',.08,.7);
 const green=stage.mat('#439273',.15,.48),amber=stage.mat('#be813d',.22,.45);
 const label=(s,size,p)=>h.print(root,s,size,p);
 box(root,D.table.size,D.table.center,m.bench);
 for(const x of [65,1125])box(root,[26,602,9],[x,15,-30],m.black);
 h.housing(root,D.meter.size,D.meter.center,plum,10);
 box(root,[382,362,2],[937,15,95],cream);
 const [sx,sy,sz]=D.screen.center,[sw,sh]=D.screen.size;
 box(root,[sw+10,sh+10,6],[sx,sy,sz],m.black);
 const screen=texture(1600,Math.round(1600*sh/sw),()=>{});
 const face=panel(root,[sw,sh],[sx,sy,sz+3.4],screen);if(face)face.castShadow=false;
 const knobs={};
 for(const [id,name,cal] of [['frequency','FREQUENCY f','10 MHz / rev'],['sample','SAMPLE SET y','20 mm / rev']]) {
  const [x,y,z]=D.controls[id];
  cylinder(root,24,2,[x,y,97],m.black);ring(root,20,24,1,[x,y,99.5],m.metal,'z');
  knobs[id]=h.dialKnob(root,[x,y,z],19);stage.register(id,knobs[id],['turn']);
 }
 for(const [id,title,colour] of [['power','EMITTER',green],['zero','REL / ABS',amber]]) {
  const [x,y,z]=D.controls[id];cylinder(root,12,2,[x,y,z-2],m.metal);
  const button=cylinder(root,9,5,[x,y,z+1],colour);stage.register(id,button,['press']);
 }
 const lamp=stage.mat('#244236');
 cylinder(root,3,2,[790,-87,97.1],lamp);
 const apparatus=buildSubstitutionApparatus(stage,state);
 const gold=stage.mat('#b79a4d',.2,.6);
 for(const [x,dy,material,by] of [[801,-15,gold,300],[1073,15,m.rubber,315]]) {
  const socket=h.terminal(root,[x,181,97],material);
  h.cable(root,[socket,[x,by,50],[716,by,24],[113,by,24],[117,180+dy,110],[129,180+dy,110]],material,2.1);
 }
 let maxPenetration=0,clearances={},lastScreen='';
 const baseRender=stage.render;
 function sync() {
  h.spin(knobs.frequency,-2*Math.PI*state.winding.frequency);
  h.spin(knobs.sample,-2*Math.PI*state.winding.sample);
  lamp.color.set(state.power?'#78dca0':'#244236');lamp.emissive.set(state.power?'#17442b':'#000000');
  const r=readDisplay(),key=JSON.stringify(r);
  if(screen&&key!==lastScreen){drawSubstitutionScreen(screen.canvas.getContext('2d'),r);screen.texture.needsUpdate=true;lastScreen=key;}
  clearances={...apparatus.sync(),frequency_mount_mm:knobs.frequency.position.z-3.5-100,sample_encoder_mount_mm:knobs.sample.position.z-3.5-100};
  maxPenetration=Math.max(maxPenetration,0,...Object.values(clearances).map(gap=>-gap));
 }
 sync();
 return {...stage,render(view){sync();baseRender(view);},audit(){return {
  max_recorded_penetration:maxPenetration,clearances:{...clearances},
  scope:'mm; actual cross-slide bushings vs rubber stops; carrier vs motor and base; slab vs fixed head/roof and beam aperture; encoder knobs vs mounts. Captive bearings, screw/nut, saddle/slab seating and fixed bolted contacts are intentional. No full rigid-body or cable solver.'
 };}};
}
