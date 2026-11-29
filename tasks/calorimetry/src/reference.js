// Public-control witness, not an image-agent. Geometry is used ONLY for rays
// and collision-safe routes; calculation inputs are rounded native instruments.
import {referenceTools} from '../shared/bench-metrology.js';
import {estimateSpecificHeat} from './physics.js';
import {HOT,CUP,PLAQUE} from './geometry.js';
import {createBathStartPolicy} from './mixing-legacy-reference.js';
import {measureSpecimenMass} from './mass-balance-reference.js';
import {RTD_CERT} from './rtd-circuit.js';
import {calibrateDivider,voltageTemperature,calibrationTemperatureBound} from './rtd-reduction.js';
export function createCalorimetryPolicy(s,renderer,getView,readDisplay) {
 // A visible starting placement selects the handling plan, never a material or k.
 if(!readDisplay().balance&&Math.hypot(s.specimen.pose.x-HOT.x,s.specimen.pose.y-HOT.y)<.1&&Math.abs(s.specimen.pose.z-HOT.rack-16)<.1)return createBathStartPolicy(s,renderer,getView,readDisplay);
 const {camera,summary,note,front,wait}=referenceTools(s,renderer,getView),rows=[];
 const analog=s.instrument.thermometer==='analog';
 let rtd=false,rtdSpec,calibration,calibrationRaw,maxTemperatureError=0;
 function thermalRead(){
  const r=readDisplay();if(!rtd)return r;
  if(r.hotMode!=='PT'||r.cupMode!=='PT')throw Error('Thermal acquisition requires the visible PT load');
  const hot=voltageTemperature(r.hotVoltage,calibration.hot),T=voltageTemperature(r.cupVoltage,calibration.cup);
  maxTemperatureError=Math.max(maxTemperatureError,calibrationTemperatureBound(calibrationRaw.hot,r.hotVoltage,rtdSpec),calibrationTemperatureBound(calibrationRaw.cup,r.cupVoltage,rtdSpec));
  summary.readings.push({kind:'native-voltage',t:r.t,H:r.hotVoltage,C:r.cupVoltage,unit:'mV',Hmode:r.hotMode,Cmode:r.cupMode});
  return {hot,T,t:r.t,resolution:2*maxTemperatureError+.00072};
 }
 const meter=()=>camera.lookAt([0,-158.1,42],0,analog?14:0,4.2);
 const thermometer=()=>analog?camera.lookAt([CUP.x+46,CUP.y+1.6,95],0,0,25):meter();
 note('mix-overview','Inspect the initial setup for the method of mixtures. Identify specimen X, thermostatic bath H, water calorimeter C, thermometers, and stopwatch.',false,4);
 function* photo(name,caption,point,vertical=45,zoom=4) {
  if(name==='mix-calibration'||name==='rtd-nameplate'){yield front();note(name,caption);yield camera.lookAt(point,0,vertical,zoom);}else note(name,caption);
 }
 function* moveTo(to) {
  for(let n=0;n<12;n++) {
   const p=s.specimen.pose,d=to.map((v,i)=>v===null?0:v-p[['x','y','z'][i]]),L=Math.hypot(...d);
   if(L<.015)return;
   const f=Math.min(1,220/L);yield {action:'move',right:d[0]*f,down:d[1]*f,lift:d[2]*f,frame:'world'};
  }
  throw Error('Public transfer blocked; no pose correction is permitted');
 }
 function* sample() {
  let t;
  if(analog){yield front();yield meter();t=readDisplay().t;yield thermometer();}
  const r=thermalRead();rows.push({t:t??r.t,T:r.T});
 }
 function* actions() {
  yield front();yield meter();const roomNative=readDisplay().ambient;rtd=Object.hasOwn(readDisplay(),'hotVoltage');
  yield* photo('mix-calibration',readDisplay().balance?'Calibration Chart: Hanging Pole Mass, Water Mass, Calorific Capacity of Calorimeter, and Specific Heat Capacity of Water.':'Calibration Chart: X net mass, water mass, known heat capacity of the calorimeter cup and water\'s specific heat capacity.',PLAQUE.face,68,5.6);
  const cert=readDisplay(),inputs={tailSpan:160,mass:cert.mass,waterMass:cert.waterMass,cupCapacity:cert.cupCapacity,ambient:roomNative};
  if(rtd){
   yield* photo('rtd-nameplate','Pt100 Calibration Chart: Sensor coefficients, remote standard resistor, two-wire circuit, and digital voltage range instructions.',RTD_CERT.face,70,5.6);
   rtdSpec={...readDisplay().rtdSpec};calibrationRaw={hot:{},cup:{}};
   yield front();yield meter();
   for(const [mode,turns]of [['OPEN',.75],['100',-.25],['SHORT',-.25]]){
    yield camera.hit('hotSelect','turn',turns);yield camera.hit('cupSelect','turn',turns);
    note('rtd-'+mode,'For channels H and C, read the '+mode+' load state and the measured voltage in mV.',false,4);
    const r=readDisplay();if(r.hotMode!==mode||r.cupMode!==mode)throw Error('Visible selector did not reach calibration detent');
    calibrationRaw.hot[mode]=r.hotVoltage;calibrationRaw.cup[mode]=r.cupVoltage;
    summary.readings.push({kind:'divider calibration',mode,H:r.hotVoltage,C:r.cupVoltage,unit:'mV'});
   }
   yield camera.hit('hotSelect','turn',-.25);yield camera.hit('cupSelect','turn',-.25);
   calibration={hot:calibrateDivider(calibrationRaw.hot,rtdSpec),cup:calibrateDivider(calibrationRaw.cup,rtdSpec)};
   summary.readings.push({kind:'printed Pt100 specification',...rtdSpec});
   yield* photo('rtd-PT-readout','Set the H and C selectors to PT. Each display shows the voltage across its two-wire sensor circuit.',[0,-158.1,35],0,4.2);
  }
  if(cert.balance)Object.assign(inputs,yield* measureSpecimenMass({camera,front,note,readDisplay,moveTo,summary,holderMass:cert.holderMass,checkView:kind=>renderer.checkMassView(kind,getView())}));
  summary.readings.push({kind:'calibration',...inputs});yield front();
  const p=s.specimen.pose;
  if(Math.hypot(p.x-HOT.x,p.y-HOT.y)>.1||p.z>HOT.rack+17||p.z<HOT.rack+15) {
   note('mix-lift-bench','Lift the same specimen X from the support surface; the displacement operation itself does not advance the thermal time.');yield camera.hit('specimen','pick');
   yield* moveTo([null,null,150]);yield* moveTo([HOT.x,HOT.y,150]);yield {action:'release'};
  }
  yield front();yield meter();const controls=readDisplay();
  yield camera.hit('speed','turn',(600-controls.rpm)/100);
  if(!controls.motorOn)yield camera.hit('motor','press');
  yield* photo('mix-bath-contact','X is actually submerged on a heat bath support; heat must be transferred through surface contact and conduction within the sample.',[HOT.x,HOT.y,62],58,4.6);
  // Observe after 100 s of prewarming; every public wait remains <= 2 s.
  for(let i=0;i<50;i++)yield wait(2);
  yield front();note('mix-hot-reading',rtd?'The PT circuit voltage of H and C, along with the room temperature in Celsius; H measures the temperature of the thermal bath, not the temperature inside the metal.':'Read the bath thermometer. It measures the temperature of the bath surrounding the metal.');
  yield analog?camera.lookAt([HOT.x+46,HOT.y+1.6,174],0,0,13.5):meter();
  if(analog)yield camera.lookAt([HOT.x+46,HOT.y+1.6,174],0,0,25);
  const hotReading=thermalRead();inputs.hot=hotReading.hot;inputs.resolution=hotReading.resolution;
  yield front();if(analog)yield meter();yield thermometer();inputs.initial=thermalRead().T;
  summary.readings.push({kind:'transfer initial',...inputs});
  yield front();note('mix-transfer','Lift the object over the support, move it above the calorimeter cup, and then release it onto the actual support surface.');yield camera.hit('specimen','pick');
  yield* moveTo([null,null,150]);yield* moveTo([null,-55,150]);yield* moveTo([CUP.x,-55,150]);yield* moveTo([CUP.x,CUP.y,150]);yield {action:'release'};
  yield* photo('mix-cup-contact','The X bottom is supported by a platform inside the cup, ensuring that the stirring rod at the bottom of the cup and the side-mounted low-temperature measuring end are avoided.',[CUP.x,CUP.y,59],61,5.5);
  yield front();yield camera.hit('resetClock','press');yield camera.hit('clock','press');yield meter();
  if(analog)yield thermometer();
  rows.push({t:0,T:inputs.initial});
  const stride=analog?3:1;
  for(let i=0;i<120;i+=stride) {
   for(let j=0;j<stride;j++)yield wait(2);
   yield* sample();
   if(i=== (analog?3:5))note('mix-local-rise',rtd?'Observe the changing PT circuit voltage on C alongside the stopwatch and room thermometer.':'Read the calorimeter thermometer. Its low-mounted probe has a finite response time, so early readings are local and precede thermal equilibrium.',false,4);
  }
  if(rtd)inputs.resolution=2*maxTemperatureError+.00072;
  const fit=estimateSpecificHeat(rows,inputs);
  summary.readings.push(...rows.map(r=>({kind:'time-series',...r})));
  summary.calculation={...fit,...inputs};
  note('mix-settled-reading',rtd?'After stirring, record the final PT voltage and stopwatch reading. Observe the continuing cooling.':'The actual final reading after stirring; the cup and the sample continue to dissipate heat at room temperature, and the peak value cannot be used to represent the energy balance.',false,4);
  if(analog){yield front();yield meter();}yield camera.hit('clock','press');
  note('mix-result',analog?'Read the stopped stopwatch.':rtd?'Record the H and C PT voltages, room temperature in degrees Celsius, and final stopwatch reading.':'Read the calorimeter, thermostatic bath, and room temperature displays. The stopwatch has stopped.',true,6);
  yield {action:'answer',c:Number(fit.c.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
