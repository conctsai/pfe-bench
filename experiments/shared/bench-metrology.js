import {referenceCamera} from './bench-reference.js';

export function referenceTools(state, renderer, view) {
 const camera = referenceCamera(renderer, view);
 const summary = {chapters:[],readings:[]};
 state.referenceSummary = summary;

 function note(name,caption,after=true,duration=3.4) {
  summary.chapters.push({name,caption,step:state.action_index+Number(after),duration});
 }

 function* turnTo(id, position, current, pitch) {
  for (let i=0; Math.abs(position-current())>1e-6; i++) {
   if (i===6) throw Error('Reference control could not reach requested position: '+id);
   const turns=Math.max(-20,Math.min(20,(position-current())/pitch));
   yield camera.hit(id,'turn',turns);
  }
 }

 return {
  camera, summary, note, turnTo,
  front:()=>({action:'front'}),
  wait:seconds=>({action:'wait',seconds}),
 };
}

export function nearest(value, quantum) {
 return Math.round(value/quantum)*quantum;
}
