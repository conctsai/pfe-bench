import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,controlsView,pendulumView,gapView,constantsView,cassetteView} from './geometry.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* measurement(plate,magnet,chapter) {
  yield front();
  yield camera.hit('reset','press');
  if(readDisplay().plate!==plate) yield camera.hit('plate','press');
  if(readDisplay().magnet!==magnet) yield camera.hit('magnet','press');
  yield wait(4);
  yield camera.hit('release','press');
  if(!readDisplay().running) throw Error('Release interlock has not cleared');
  yield wait(15);
  // These are exactly the quantized FIRST and LAST rows printed on the LCD.
  const r=readDisplay(), a=r.first, b=r.last;
  if(!a || !b || b.time<=a.time || a.amplitude>G.amplitudeMaxDeg || b.amplitude<G.amplitudeMinDeg)
   throw Error('Two displayed positive peaks inside the engraved window are required');
  if(Math.abs(r.fieldMT-(magnet?r.prescribedFieldMT:0))>G.fieldQuantumMT)
   throw Error('Measurement field does not match the public field specification');
  const gamma=Math.log(a.amplitude/b.amplitude)/(b.time-a.time);
  const title=plate.toUpperCase()+(magnet?' at B*':' at zero field');
  summary.readings.push({chapter,plate,fieldMT:r.fieldMT,first:a,last:b,gamma});
  yield* photo(chapter,title+': read FIRST and LAST positive peaks; gamma = ln(A1/A2)/(t2-t1).',meterView(state));
  return gamma;
 }
 function* actions() {
  note('overview',(state.variant==='bench'?'Open bench frame, separate recorder, '
   :'Guarded module, integrated recorder, ')+readDisplay().plate.toUpperCase()+' cassette installed.',false);
  yield* photo('structure','Pivot, encoder scale and interchangeable mass-balanced cassettes.',pendulumView(state));
  yield front();
  yield* photo('gap','N and S pole shoes, real 16 mm air gap, continuous return yoke and both field coils.',gapView(state));
  yield front();
  yield* photo('calibration','Read B* on the calibration plate. Ceramic trim compensates the six open-ended slots.',constantsView(state));
  yield front();
  yield* photo('cassette','Parked alternate cassette: matching outline and clamps; the slotted sheet uses isolated ceramic trim.',cassetteView(state));
  yield front();
  yield camera.hit('reset','press');
  yield* turnTo('launch',G.amplitudeMaxDeg,()=>readDisplay().launchDeg,G.launchPitchDeg);
  yield* turnTo('field',readDisplay().prescribedFieldMT,()=>readDisplay().setpointMT,G.fieldPitchMT);
  yield* photo('controls','Set LAUNCH to 12 degrees and FIELD to B*. RESET clears memory and releases the adjustment interlock.',controlsView(state));
  const solid0=yield* measurement('solid',false,'solidZero');
  const slot0=yield* measurement('slotted',false,'slotZero');
  const solidB=yield* measurement('solid',true,'solidField');
  const slotB=yield* measurement('slotted',true,'slotField');
  const decay=(solidB-solid0)-(slotB-slot0);
  note('result','Subtract each zero-field background, then compare magnetic increments: decay = '+decay.toFixed(4)+' s^-1.',true,6);
  yield {action:'answer',decay};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
