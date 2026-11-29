import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {readoutView,sourceView,calibrationView,travelView,rotorView} from './render.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{
  const m=readDisplay();
  if(m.overload||![m.angleDeg,m.powerUW,m.fieldMT].every(Number.isFinite))
   throw Error('Valid instrument readings within the measurement range are required.');
  return m;
 };
 const setAngle=a=>turnTo('analyzer',a,()=>read().angleDeg,G.analyzer.perTurn);
 const setCurrent=a=>turnTo('current',a,()=>read().setA,G.current.perTurn);
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* extinction(label){
  const samples=[];
  // Actual angle/power settings, never an automatic null or a private target.
  for(const a of [0,45,90,135]){
   yield* setAngle(a);yield wait(1.9);
   const m=read();samples.push({angleDeg:m.angleDeg,powerUW:m.powerUW});
  }
  const p=samples.map(s=>s.powerUW);
  const beta=Math.atan2(p[1]-p[3],p[0]-p[2])*90/Math.PI;
  const alpha=nearest(90+beta,G.analyzer.resolution);
  if(alpha<0||alpha>180)throw Error('The extinction angle lies outside the analyzer’s travel.');
  yield* setAngle(alpha);yield wait(1.9);
  const m=read();
  if(m.powerUW>Math.min(...p)+.005)throw Error('Extinction check failed.');
  const result={label,samples,angleDeg:m.angleDeg,powerUW:m.powerUW,
   fieldMT:m.fieldMT,currentA:m.currentA,lengthMM:m.lengthMM};
  summary.readings.push(result);return result;
 }
 function* actions(){
  note('overview','Measure the Verdet constant of glass from the change in extinction angle when the magnetic field reverses.',false,4);
  const constants=read();
  yield* photo('calibration',`The nameplate gives a glass length of ${constants.lengthMM.toFixed(1)} mm and a mean-field calibration of ${constants.calibrationMTperA.toFixed(4)} mT/A. B̄ is the longitudinal field averaged over the glass.`,calibrationView(state));
  yield front();
  if(read().power)yield camera.hit('power','press');
  yield wait(3);
  // Exercise both real end stops with the coil disabled. These public actions
  // also leave a reproducible extreme-to-extreme mechanical trajectory.
  yield camera.hit('current','turn',-20);yield camera.hit('analyzer','turn',-20);yield wait(1.9);
  yield* photo('limits-zero','With the output off, check the lower limits. Set the current to 0.000 A and the encoder to 0.00°. Both controls are at their lower stops.',travelView(state));
  yield front();
  yield camera.hit('current','turn',20);yield camera.hit('analyzer','turn',20);yield wait(1.9);
  yield* photo('limits-high','Keep the output off and check the upper limits. The current setting reaches 5.000 A and the encoder reads 180.00°. The measured current is still zero.',travelView(state));
  yield* photo('rotor','Inspect the analyzer rotor, stator, and drive coupling at the 180° stop. Return to the overview before continuing.',rotorView(state));
  yield front();
  const zero=yield* extinction('zero field');
  yield* photo('zero',`With zero field, measure optical power at 0°, 45°, 90°, and 135°. Fit the readings and check the extinction minimum. The zero-field angle of ${zero.angleDeg.toFixed(2)}° includes the fixed reciprocal offset.`,readoutView(state));
  yield front();yield* setCurrent(4.5);
  if(read().polarity<0)yield camera.hit('reverse','press');
  yield camera.hit('power','press');yield wait(3);
  const plus=yield* extinction('positive field');
  yield* photo('plus',`At extinction in the forward field, α₊ = ${plus.angleDeg.toFixed(2)}° and the optical power is ${plus.powerUW.toFixed(3)} µW. One turn of the analyzer knob moves it 10°. Read the angle to 0.01°.`,readoutView(state));
  yield* photo('field-plus',`Read the forward-field current I = ${plus.currentA.toFixed(3)} A and mean field B̄₊ = ${plus.fieldMT.toFixed(2)} mT. Use the field averaged along the glass.`,sourceView(state));
  yield front();yield camera.hit('reverse','press');yield wait(3);
  const minus=yield* extinction('reverse field');
  yield* photo('minus',`Reverse the field at the same current magnitude. Scan the analyzer again and check extinction at α₋ = ${minus.angleDeg.toFixed(2)}° and optical power ${minus.powerUW.toFixed(3)} µW.`,readoutView(state));
  yield* photo('field-minus',`The reverse field is B̄₋ = ${minus.fieldMT.toFixed(2)} mT. The midpoint of the extinction angles, ${((plus.angleDeg+minus.angleDeg)/2).toFixed(2)}°, agrees with the zero-field reading of ${zero.angleDeg.toFixed(2)}°. Taking the difference cancels the fixed offset.`,sourceView(state));
  const deltaRad=(plus.angleDeg-minus.angleDeg)*Math.PI/180;
  const deltaBL=(plus.fieldMT-minus.fieldMT)*1e-3*plus.lengthMM*1e-3;
  const verdet=deltaRad/deltaBL;
  yield front();
  note('result',`Convert the angle difference of ${(plus.angleDeg-minus.angleDeg).toFixed(2)}° to radians. Submit V = (α₊−α₋)/[(B̄₊−B̄₋)L] = ${verdet.toFixed(2)} rad/(T·m).`,true,6);
  yield {action:'answer',verdet};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
