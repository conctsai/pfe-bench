import {referenceTools,nearest} from '../shared/bench-metrology.js';
import {G,meterView,calibrationView,controlsView,thermalView} from './geometry.js';
import {createManualPolicy} from './manual-reference.js';

export function createPolicy(state,renderer,view,readDisplay){
 if(readDisplay().hardening)return createManualPolicy(state,renderer,view,readDisplay);
 const {camera,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // This channel is the SAME quantized data painted on the LCDs/plate. No
 // specimen coefficients, equilibrium solver or raw temperature state here.
 const read=()=>readDisplay();
 const setDrive=a=>turnTo('drive',nearest(a,G.drive.step),()=>read().driveSetA,G.drive.pitch);
 const setHeater=v=>turnTo('heater',nearest(v,G.heater.step),()=>read().heaterSetV,G.heater.pitch);
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* settle(){
  let previous=read(),stable=0;
  for(let i=0;i<50;i++){
   yield wait(120);
   const d=read();
   stable=Math.abs(d.coldC-previous.coldC)<=.01&&Math.abs(d.hotC-previous.hotC)<=.01?stable+1:0;
   if(stable>=2)return d;
   previous=d;
  }
  throw Error('The cold and hot heat storage bodies did not stabilize within the allowable waiting time.');
 }
 const power=d=>d.heaterV*d.heaterA;
 function* actions(){
  note('overview','Replace the cold-side heat load with a measured electrical heater input. Determine the refrigerator’s coefficient of performance at the marked temperature.',false,4);
  yield* photo('calibration','Read the nameplate first: cold end marked temperature, refrigeration current, and ambient heat leakage coefficient.',calibrationView(state));
  const mark=read();
  yield* photo('thermal','The blue cold end is an adiabatic dry calorimeter block; the copper heat conduction arm is connected to the hot end via a white thermoelectric chip, which is equipped with a fan.',thermalView(state));
  yield* photo('controls','Two outputs are enabled. The refrigeration current is set according to the panel specifications. The heating voltage is initially set to 10.00 V. The knob has a hard stop.',controlsView(state));
  if(!read().coolerOn)yield camera.hit('coolerPower','press');
  if(!read().heaterOn)yield camera.hit('heaterPower','press');
  yield* setDrive(mark.markA);
  yield* setHeater(10);
  yield* photo('settling','Compare successive temperature readings to check that the hot and cold sides have reached thermal equilibrium.',meterView(state));
  const a=yield* settle();
  note('low',`First equilibrium point: Cold end ${a.coldC.toFixed(2)} °C, heating ${a.heaterV.toFixed(2)} V × ${a.heaterA.toFixed(3)} A.`,false,5);
  yield front();yield* setHeater(16);
  yield* photo('highWait','Heating set to 16.00 V, wait for the second thermal equilibrium; the cooling current remains constant.',meterView(state));
  const b=yield* settle();
  note('high',`Second equilibrium point: Cold end ${b.coldC.toFixed(2)} °C, heating ${b.heaterV.toFixed(2)} V × ${b.heaterA.toFixed(3)} A.`,false,5);
  const slope=(power(b)-power(a))/(b.coldC-a.coldC);
  if(!(slope>0))throw Error('It is not possible to establish a heating adjustment slope from two measured equilibrium points.');
  let d=b;
  for(let i=0;i<4;i++){
   // Secant interpolation of OBSERVED steady temperatures, not a hidden
   // refrigerator model. Confirm at the new setting; correct any residual.
   const heaterW=power(d)+slope*(mark.markC-d.coldC);
   const voltage=Math.sqrt(heaterW*d.heaterOhm);
   if(!Number.isFinite(voltage)||voltage<0||voltage>G.heater.max)
    throw Error('The measured operating point exceeds the heater\'s range.');
   yield front();yield* setHeater(voltage);
   yield* photo(i===0?'balance':'trim','Adjust the voltage based on the temperature-heating power relationship at two equilibrium points, and then wait for the marked temperature to stabilize.',meterView(state));
   d=yield* settle();
   if(Math.abs(d.coldC-mark.markC)<=.04)break;
  }
  if(Math.abs(d.coldC-mark.markC)>.07||Math.abs(d.coolerA-mark.markA)>.01)
   throw Error('The final raw readings do not meet the specified temperature and current conditions.');
  const heaterW=power(d),leakW=d.leakWPerK*(d.ambientC-d.coldC);
  const inputW=d.coolerV*d.coolerA,removedW=heaterW+leakW;
  const cop=Number((removedW/inputW).toFixed(3));
  note('final',`Cold end: ${d.coldC.toFixed(2)} °C; Refrigeration: ${d.coolerV.toFixed(2)} V × ${d.coolerA.toFixed(3)} A; Heating: ${d.heaterV.toFixed(2)} V × ${d.heaterA.toFixed(3)} A.`,false,6);
  note('result',`Refrigeration capacity = Heating power ${heaterW.toFixed(2)} W + Environmental heat loss ${leakW.toFixed(2)} W. Divided by the input power at the refrigerator port ${inputW.toFixed(2)} W, the COP is obtained as ${cop.toFixed(3)} (dimensionless).`,true,7);
  yield {action:'answer',cop};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
