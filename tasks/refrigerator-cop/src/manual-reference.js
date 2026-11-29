import {referenceTools} from '../shared/bench-metrology.js';
import {G,meterView,calibrationView,standardsView,contactView,linkView} from './geometry.js';

const rawKeys=['rawTecV','rawTecA','rawHeaterV','rawHeaterA'];
export function quadraticCalibration(z,a,b,x,y){
 const q=((b-z)/y-(a-z)/x)/(y-x);
 return [z,(a-z)/x-q*x,q];
}
export function inverseMeter(value,[z,g,q]){
 const v=value-z;
 return Math.abs(q)<1e-12?v/g:2*v/(g+Math.sqrt(g*g+4*q*v));
}
export function pairedCalibration(refs,offset){
 return [0,1].map(i=>{
  const key=rawKeys[offset+i],z=refs[0][key];
  const cross=(refs[i?3:4][key]-z)/(i?10:2);
  return [...quadraticCalibration(z,refs[1][key]-cross*(i?2.5:.5),
   refs[2][key]-cross*(i?10:2),i?.5:2.5,i?2:10),cross];
 });
}
export function inversePair(raw,cal){
 let v=inverseMeter(raw[0],cal[0]),a=inverseMeter(raw[1],cal[1]);
 for(let n=0;n<8;n++){
  const [u,i]=cal,f=u[0]+u[1]*v+u[2]*v*v+u[3]*a-raw[0],
   g=i[0]+i[1]*a+i[2]*a*a+i[3]*v-raw[1];
  const du=u[1]+2*u[2]*v,di=i[1]+2*i[2]*a,det=du*di-u[3]*i[3];
  v-=(di*f-u[3]*g)/det;a-=(du*g-i[3]*f)/det;
 }
 return [v,a];
}
export function bridgeTemperature(raw,z,g){
 const r=(raw-z)/g/100-1,a=.0039083,b=-.0000005775;
 return 2*r/(a+Math.sqrt(a*a+4*b*r));
}
export function createManualPolicy(state,renderer,view,read){
 const {camera,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 let meters,bridgeZero,bridgeGain;
 const select=i=>turnTo('selector',i,()=>read().sensorChannel,10);
 const mode=i=>turnTo('meterMode',i,()=>read().meterMode,10);
 const setHeater=v=>turnTo('heater',Math.round(v*100)/100,()=>read().heaterSetV,G.heater.pitch);
 function* photograph(name,caption,pose){
  yield front();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  note(name,caption,false);
 }
 function* latch(i){
  yield* select(i);yield camera.hit('sample','press');
  return read();
 }
 const electrical=d=>[...inversePair(rawKeys.slice(0,2).map(k=>d[k]),meters[0]),
  ...inversePair(rawKeys.slice(2).map(k=>d[k]),meters[1])];
 function* temperatures(channels=['c','h']){
  const result={};
  for(const key of channels){
   const i=['c','h','a','f','j','l','x','m','y'].indexOf(key);
   const d=yield* latch(i);result[key]=bridgeTemperature(d.rawR,bridgeZero,bridgeGain);
   result.t=d.capturedS;
   const [v,a,hv,ha]=electrical(d);
   Object.assign(result,{v,current:a,power:hv*ha,setting:d.heaterSetV});
  }
  return result;
 }
 function* settle(){
  let previous=yield* temperatures(),stable=0;
  for(let i=0;i<45;i++){
   yield wait(120);
   const d=yield* temperatures();
   stable=Math.abs(d.c-previous.c)<=.013&&Math.abs(d.h-previous.h)<=.013?stable+1:0;
   if(stable>=2)return d;
   previous=d;
  }
  throw Error('Raw finite-time readings did not settle');
 }
 function* actions(){
  note('overview','The apparatus has eight thermal storage nodes, segmented thermoelectric transport, and physical contacts. Trigger each meter reading manually.',false,4);
  yield* photograph('calibration','Reading the reference temperature and current markings on the instrument.',calibrationView(state));
  const spec=read();
  yield* photograph('standards','Read the values marked on the resistor and electrical-port standards. Use the standards to determine the response and corrections.',standardsView());
  yield* photograph('thermal','Read the 4.000 W/K marking on the series thermal standard and locate the Pt100 contacts on both sides.',linkView(state));
  yield* photograph('thermal','The contact knob drives the real cold end slide table, with a mechanical scale for setting the gap.',contactView(state));
  yield* turnTo('contact',12,()=>read().contactSetMm,G.contact.pitch);
  note('thermal','The lead screw separates the cold-side stage. The flexible leads follow the contacts as the gap opens.',false,4);
  yield* turnTo('contact',spec.markContactMm,()=>read().contactSetMm,G.contact.pitch);
  yield* photograph('controls','The selector and READ button are separate controls. The meter holds the most recent triggered measurement.',meterView(state));
  const r0=yield* latch(9),r1=yield* latch(10);
  bridgeGain=(r1.rawR-r0.rawR)/15;bridgeZero=r0.rawR-100*bridgeGain;
  const refs=[];
  for(const i of [2,3,4,5,6]){
   yield* mode(i);yield camera.hit('sample','press');refs.push(read());
  }
  meters=[pairedCalibration(refs,0),pairedCalibration(refs,2)];
  yield* mode(1);
  if(!read().heaterOn)yield camera.hit('heaterPower','press');
  if(!read().coolerOn)yield camera.hit('coolerPower','press');
  yield* turnTo('drive',Math.round(spec.markA*100)/100,()=>read().driveSetA,G.drive.pitch);
  for(let i=0;i<3;i++){
   const d=yield* latch(0),actual=electrical(d)[1];
   if(Math.abs(actual-spec.markA)<=.004)break;
   yield* turnTo('drive',Math.round((read().driveSetA+spec.markA-actual)*100)/100,()=>read().driveSetA,G.drive.pitch);
  }
  yield* photograph('controls','The display holds one manually triggered measurement at a time.',meterView(state));
  yield* setHeater(6);
  const low=yield* settle();
  note('low',`Low heating equilibrium: Measured cold core temperature of ${low.c.toFixed(3)} °C, electric heating power of ${low.power.toFixed(3)} W.`,false);
  yield* setHeater(12);
  const high=yield* settle();
  note('high',`High heating equilibrium: Measured cold core temperature of ${high.c.toFixed(3)} °C, electric heating power of ${high.power.toFixed(3)} W.`,false);
  let slope=(high.setting**2-low.setting**2)/(high.c-low.c);
  let d=high;
  for(let i=0;i<5;i++){
   const square=d.setting**2+slope*(spec.markC-d.c);
   if(!(square>=0&&square<=400))throw Error('Measured operating point exceeds heater travel');
   const previous=d;
   yield* setHeater(Math.sqrt(square));d=yield* settle();
   if(Math.abs(d.c-previous.c)>.1)slope=(d.setting**2-previous.setting**2)/(d.c-previous.c);
   if(Math.abs(d.c-spec.markC)<.035)break;
  }
  if(Math.abs(d.c-spec.markC)>=.07)throw Error('Measured cold core is outside reference condition');
  const final=yield* temperatures(['c','h','l']);
  // The known conductance is the visible physical standard, not a private
  // specimen parameter. At steady state its heat equals module cold input.
  const load=4.000*(final.c-final.l);
  const cop=Number((load/(final.v*final.current)).toFixed(3));
  note('final',`Cold core ${final.c.toFixed(3)} °C, hot standard downstream ${final.l.toFixed(3)} °C; device terminal ${final.v.toFixed(3)} V × ${final.current.toFixed(4)} A.`,false,6);
  note('result',`After manually calibrating the original bridge and electrical ports, the thermal standard temperature difference corresponds to ${load.toFixed(3)} W, electrical input ${(final.v*final.current).toFixed(3)} W, and COP=${cop.toFixed(3)}. Private thermoelectric parameters were not read.`,true,7);
  yield {action:'answer',cop};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
