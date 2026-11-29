import {makeZeemanRenderer,FRONT,ocularPoint} from '../zeeman/render.js';import {hardware} from '../shared/hardware.js';import {scopeImage,NATIVE,hallReading,hallSensitivity} from './physics.js';
export {FRONT,ocularPoint};
export const FIELD_POINT=[245,89.8,72];
function extra(stage,s){const {root,materials:m,box,cylinder,panel,texture}=stage,h=hardware(stage);
 // Fixed calibrated Hall bar shares the ideal uniform pole-gap cross section.
 box(root,[3,5,.5],[8,250,65],m.blue);cylinder(root,1.2,52,[35.5,250,65],m.metal,'x');box(root,[8,12,47],[65,250,41.5],m.black);box(root,[32,28,6],[65,250,15],m.blue);
 box(root,[108,60,90],[245,120,57],m.black);for(const x of [202,288])for(const y of [98,142])cylinder(root,5,12,[x,y,6],m.rubber);
 const screen=texture(768,256,()=>{});panel(root,[94,30],FIELD_POINT,screen,'y');h.print(root,'Hall probe · mV',[91,12],[245,89.7,43],'#d6e0d3','y');h.print(root,'fixed +Z normal',[91,9],[245,89.7,27],'#d6e0d3','y');
 h.cable(root,[[65,250,65],[85,270,24],[190,250,20],[245,150,24]],m.rubber,1.2);let last='';
 return {update(){const v=hallReading(s).toFixed(3);if(v!==last&&screen){last=v;const c=screen.canvas.getContext('2d');c.fillStyle='#b3c4ac';c.fillRect(0,0,768,256);c.fillStyle='#19342a';c.font='150px monospace';c.textAlign='center';c.fillText(v,384,185);screen.texture.needsUpdate=true;}}};
}
export function makeZeemanemRenderer(canvas,s,renderSize){return {...makeZeemanRenderer(canvas,s,{renderSize,nativeSize:NATIVE,scopeImage,channels:[.15,1,.25],emissionColor:'#54e64a',sourceLabel:'Hg 546.075 nm · LS',imageKey:s=>s.em,tagLines:['SIMULATED Hg 3S1 → 3P2 · n_air = 1.000277','Hall S = '+hallSensitivity(s).toFixed(5)+' mV/T','d = '+s.nominalGap.toFixed(3)+' mm · enriched I = 0 source'],extra}),hallReading:()=>hallReading(s),hallSensitivity:()=>Number(hallSensitivity(s).toFixed(5))};}
