import {referenceTools} from '../shared/bench-metrology.js';
import {D,contactView,meterView,sourceView,sheetView,labelView,controllerView} from './differential-geometry.js';

// Reads only native, quantized indications and labels/knob positions. No PDE,
// internal sensor reading, zero-error parameter or verifier field is available.
export function createDifferentialPolicy(s,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(s,renderer,view);
 note('overview','Fixed-distance double probe: Both the red and blue ends move with the probe, and the floating meter only measures the potential difference between the two ends.',false);
 const set=(axis,value)=>turnTo('stage:'+axis,value,()=>s.command[axis],D.pitch[axis]);
 function read(){
  const m=readDisplay();
  if(!m.power||!m.valid||m.status!=='ok'||!Number.isFinite(m.display))throw Error('Differential reference needs a powered, in-range native reading');
  return m;
 }
 function capture(name){
  const m=read();
  if(m.shorted||m.contacts.length!==2||m.contacts.some(c=>c?.kind!=='sheet')||m.moving)throw Error('Both stationary tips must contact the conducting sheet');
  const r={name,deltaV:m.display,spacing_mm:m.spacing,axes:{...m.axes},contacts:m.contacts.map(c=>({kind:c.kind,x:Number(c.x.toFixed(3)),y:Number(c.y.toFixed(3))})),time:s.time};
  summary.readings.push(r);return r;
 }
 function* photo(name,caption,pose){
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* meterPhoto(name,caption){yield front();yield* photo(name,caption,meterView(s));yield front();}
 function* orient(angle){
  yield* set('z',14);yield wait(1.4);
  yield* set('angle',angle);yield wait(2);yield wait(1);
  yield* set('z',-.4);yield wait(2);
 }
 function* actions(){
  yield* photo('fork','Observe two independent metal tips and an insulating stand; the fixed distance s = 20.00 mm.',contactView(s));
  yield front();
  if(!s.meterPower)yield camera.hit('meter:power','press');
  if(!s.shorted)yield camera.hit('meter:short','press');
  yield wait(1.5);
  yield camera.hit('meter:zero','turn',-read().display/.1);
  yield wait(1.5);
  yield* meterPhoto('zero','Short the differential inputs, and after zeroing, the reading should be close to 0.000 V.');
  yield camera.hit('meter:short','press');
  if(!s.power)yield camera.hit('source:power','press');
  if(s.reverse)yield camera.hit('source:reverse','press');
  const marked=Number(s.targetVoltage.toFixed(3)),shown=readDisplay().sourceVoltage;
  yield camera.hit('source:voltage','turn',(marked-shown)/16);
  yield* photo('excitation','Set the power supply to the electrode voltage indicated beside P. Do not change the conditions being considered.',sourceView(s));
  yield front();
  yield* photo('point','Read the coordinates on the paper. Center the midpoint between the two probe tips on P.',sheetView(s));
  yield front();
  yield* photo('condition','Read the coordinates of point P and the specified U_AB. The voltage condition at P is fixed independently of the power switch.',labelView(s));
  yield front();
  yield* set('z',50);yield wait(2);
  yield* set('x',s.point[0]);yield* set('y',s.point[1]);yield* set('angle',0);
  yield wait(2);yield wait(1);
  yield* photo('centering','The controller displays the actual X, Y, height h from the paper, and azimuth θ; it does not display the field strength.',controllerView(s));
  yield front();
  yield* set('z',-.4);yield wait(1);yield wait(1);yield wait(1);
  const axes=[];
  for(const angle of [0,90]) {
   if(angle)yield* orient(angle);
   const rows=[];
   for(const voltage of [1,2,3]) {
    if(s.reverse)yield camera.hit('source:reverse','press');
    yield camera.hit('source:voltage','turn',(voltage-readDisplay().sourceVoltage)/16);
    yield wait(1.5);const plus=capture('positive-'+angle+'-'+voltage);
    yield* meterPhoto('p-'+angle+'-'+voltage,'Read the steady voltage with forward excitation.');
    yield camera.hit('source:reverse','press');yield wait(1.5);
    const minus=capture('negative-'+angle+'-'+voltage);
    yield* meterPhoto('m-'+angle+'-'+voltage,'Reverse the excitation and read the voltage at the same contact position.');
    rows.push({voltage,positive:plus.deltaV,negative:minus.deltaV,normalized:(plus.deltaV-minus.deltaV)/(2*voltage)});
   }
   // Interpolation of y/U versus U^2 to the small-signal intercept. This uses
   // six actual native voltage readings, no input-scale or field parameters.
   const x=rows.map(r=>r.voltage**2);
   const q=rows.reduce((a,r,i)=>a+r.normalized*x.reduce((w,v,j)=>j===i?w:w*(-v)/(x[i]-v),1),0);
   axes.push({angle,rows,smallSignalVoltsPerSourceVolt:q});
  }
  const span=readDisplay().spacing/1000;
  const Ex=Number((-axes[0].smallSignalVoltsPerSourceVolt*marked/span).toFixed(3));
  const Ey=Number((-axes[1].smallSignalVoltsPerSourceVolt*marked/span).toFixed(3));
  summary.axes=axes;summary.calculationCalls=18;
  summary.answer={Ex,Ey};
  summary.method='electrical reversal at each fixed probe orientation; polynomial extrapolation of differential transfer to zero excitation, then scale to the specified field';
  note('result',`Based on measured potential differences, the following calculations are made: Ex ≈ ${Ex.toFixed(3)} V/m, Ey ≈ ${Ey.toFixed(3)} V/m. s = 0.02000 m, note the negative sign.`,true,7);
  yield {action:'answer',Ex,Ey};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
