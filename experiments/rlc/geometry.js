export {SCOPE,SOURCE_A,SOURCE_B} from '../oscilloscope/geometry.js';
import {KNOBS as BASE} from '../oscilloscope/geometry.js';
export const KNOBS={...BASE,frequency:{...BASE.frequency,min:40,max:2500},frequencyFine:{...BASE.frequencyFine,min:40,max:2500},resistance:{p:[-95,25],r:6,label:'R ADD',min:0,max:1800,rate:100}};
delete KNOBS.phase;
export const SWITCHES={triggerSource:{p:[7,141],label:'TRIG SOURCE',values:['CH1','CH2']},coupling1:{p:[50,141],label:'CH1 CPL',values:['DC','GND']},coupling2:{p:[95,141],label:'CH2 CPL',values:['DC','GND']},trace:{p:[140,141],label:'TRACE',values:['CH1','CH2','DUAL']},triggerMode:{p:[7,111],label:'TRIGGER',values:['AUTO','NORMAL']},mode:{p:[50,111],label:'DISPLAY',values:['TIME','XY']},slope:{p:[95,111],label:'SLOPE',values:['+','−']},wave:{p:[140,25],label:'WAVE',values:['SINE','SQUARE']},channel2:{p:[-50,25],label:'CH2 POINT',values:['SENSE','CAP']}};
export function clearanceAudit(){
 const k=Object.entries(KNOBS).map(([id,v])=>({id,x:v.p[0],z:v.p[1],r:v.r+.7}));let minimum=Infinity;
 for(let i=0;i<k.length;i++)for(let j=i+1;j<k.length;j++)minimum=Math.min(minimum,Math.hypot(k[i].x-k[j].x,k[i].z-k[j].z)-k[i].r-k[j].r);
 const rects=[...Object.values(SWITCHES).map(v=>({p:v.p,half:[10.5,5]})),{p:[-95,180],half:[58,47]},{p:[80,55],half:[71.5,6.5]},{p:[-95,55],half:[62,6.5]},{p:[140,111],half:[12.5,5]},{p:[-26,170],half:[12.5,5]},{p:[-145,25],half:[10,5]}];
 for(const a of k)for(const b of rects)minimum=Math.min(minimum,Math.hypot(Math.max(0,Math.abs(a.x-b.p[0])-b.half[0]),Math.max(0,Math.abs(a.z-b.p[1])-b.half[1]))-a.r);
 return {minimum_control_clearance:minimum,max_penetration:Math.max(0,-minimum),max_recorded_penetration:Math.max(0,-minimum),mode:'fixed-fixtures-disjoint-rotating-envelopes',scope:'full rotating knob envelopes versus neighboring knobs, switches and screen; rigid mounts and wires fixed'};
}
