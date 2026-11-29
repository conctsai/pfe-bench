// Public-action policy. Numeric inputs are the displayed standard thermometer,
// displayed coil RTD and magnified ruled-screen readings (or digital mV).
import {referenceTools} from '../shared/bench-metrology.js';
import {calibratedTemperature} from './physics.js';
import {BATHS,RACK} from './geometry.js';
import {GALV} from './galvanometer.js';

export function createThermocouplePolicy(s,renderer,getView,readDisplay){
 const {camera,summary,note,front,wait}=referenceTools(s,renderer,getView);
 const rows=[],locations=Object.fromEntries(Object.entries(RACK).map(([id,p])=>[id,[...p]]));
 let sampledCoil=null,specs=null;
 const bath=id=>BATHS.find(b=>b.id===id);
 const readTemperature=id=>{const t=readDisplay().standards?.[id];if(!Number.isFinite(t))throw Error('Standard thermometer is not currently readable: '+id);return t;};
 const read=()=>{
  const n=readDisplay();
  if(!s.power)throw Error('A powered native reading is required');
  if(s.optical){
   if(!Number.isFinite(n.x)||!Number.isFinite(sampledCoil)||!specs)throw Error('A visible screen reading and previously read coil/certificate are required');
   const theta=.5*Math.atan(n.x/specs.L_mm),beta=specs.field_deg*Math.PI/180;
   const signal=theta*(1+specs.alpha_Kinv*(sampledCoil-specs.Tref_C))/Math.cos(theta-beta);
   return {signal,x_mm:n.x,coil_C:sampledCoil};
  }
  const v=typeof n==='number'?n:n.mV;
  if(!Number.isFinite(v)||Math.abs(v)>5.5)throw Error('In-range native voltage required');
  return {signal:v,V_mV:v};
 };
 function* settle(seconds){for(let t=0;t<seconds;t+=2)yield wait(Math.min(2,seconds-t));}
 function* photo(name,caption,point,horizontal,vertical,zoom){note(name,caption);yield camera.lookAt(point,horizontal,vertical,zoom);}
 function* transfer(id,bathId){
  const b=bath(bathId),from=locations[id];
  if(!s.optical||id==='cold')yield front();yield camera.hit(id,'pick');
  yield {action:'move',right:0,down:0,lift:150,frame:'world'};
  yield {action:'move',right:b.x-from[0],down:b.y-from[1],lift:0,frame:'world'};
  yield {action:'release'};locations[id]=[b.x,b.y];
 }
 function* coilPhoto(name,caption){
  yield* photo(name,caption,GALV.card,0,0,2.6);
  const native=readDisplay();sampledCoil=native.coilC;
  if(!Number.isFinite(sampledCoil))throw Error('Coil thermometer is not currently readable');
  if(native.calibration){if(!specs)summary.readings.push({state:'visible detector calibration plate',...native.calibration});specs={...native.calibration};}
  if(!specs)throw Error('Detector calibration plate has not been read');
  summary.chapters.at(-1).caption='Cu sense thermometer '+sampledCoil.toFixed(1)+' °C; detector calibration plate';
 }
 function* meterPhoto(name,caption){
  if(!s.optical){yield* photo(name,caption,[45,-178,98],0,0,4.05);return;}
  yield* coilPhoto(name+'-coil','Native Cu sense thermometer and detector calibration plate');
  yield front();
  // Only a visible feature's image coordinate is used to focus; no metric
  // spot coordinate or private mirror angle is used for targeting/reduction.
  const p=renderer.controlPoint('galvo:spot',getView());
  if(!p)throw Error('The light spot is outside the observed screen');
  yield {action:'look',focus_x:p.x,focus_y:p.y,horizontal:-getView().horizontal,vertical:-getView().vertical,zoom:10};
  note(name,'Magnified ruled screen, in mm; '+caption);
  yield {action:'look',focus_x:.5,focus_y:.625,zoom:35/getView().zoom};
  summary.chapters.at(-1).caption='Ruled screen '+readDisplay().x.toFixed(2)+' mm; '+caption;
 }
 function* standardPhoto(id){const b=bath(id);yield* photo(id+'-thermometer','Calibrated reference thermometer and bath '+(id==='ice'?'0':id),[b.x,b.y-57.2,93],0,55,6.75);}
 const settling=s.optical?28:s.instrument.probe==='bead'?24:32;
 function* actions(){
  note('overview','Thermocouple probes, three temperature standards and '+(s.optical?'mirror galvanometer':'DC millivoltmeter'),false);
  if(!s.power)yield camera.hit('power','press');yield wait(2);
  if(s.optical)yield* coilPhoto('detector-nameplate','Detector calibration plate and native COIL thermometer');
  else{
   yield* meterPhoto('meter-nameplate','DC millivoltmeter and its POWER and ZERO controls; both probes are in the rack');
   summary.readings.push({state:'both probes in rack',...read()});
  }
  yield front();
  yield* transfer('cold','ice');yield* settle(12);yield* standardPhoto('ice');
  summary.readings.push({standard:'ice',T_C:readTemperature('ice')});
  const ice=bath('ice');yield* photo('ice-support','Reference junction in bath 0; the blue grip rests on the guide',[ice.x,ice.y-41.2,44],-35,25,3.3);yield front();
  for(const id of ['A','B','C']){
   yield* transfer('hot',id);yield* settle(settling);yield* standardPhoto(id);
   const T=readTemperature(id);yield front();
   yield* meterPhoto(id+'-signal','hot junction in standard '+id+', cold junction in bath 0');
   const sample=read();rows.push({T,V:sample.signal});summary.readings.push({standard:id,T_C:T,...sample});yield front();
  }
  // Determine the offset with independent C-A junctions; two probes cannot
  // occupy the same central support. This is a measured closure relation.
  yield* transfer('cold','A');yield* settle(settling);
  yield* meterPhoto('C-A-signal','Hot junction in C and cold junction in A');
  const closure=read(),zeroSignal=closure.signal-rows[2].V+rows[0].V;
  summary.readings.push({standard:'C-A',...closure,inferred_zero_signal:zeroSignal});
  rows.unshift({T:0,V:zeroSignal});
  yield front();yield* transfer('cold','ice');yield* settle(settling);
  yield* transfer('hot','X');const x=bath('X');
  yield* photo('X-immersion','Hot junction immersed in X; the red grip is supported by the central guide',[x.x,x.y-41.2,44],s.optical?-30:35,s.optical?40:25,3.3);
  yield* photo('X-support','Oblique view of the X guide support, shaft and immersed junction',[x.x+(s.optical?-8:8),x.y,125],s.optical?-65:65,s.optical?50:40,5);yield front();
  yield* settle(settling);yield* meterPhoto('X-signal','same hot junction in X, cold junction in bath 0');
  const sample=read(),T=calibratedTemperature(rows,sample.signal);
  summary.readings.push({standard:'X',...sample,inferred_T_C:Number(T.toFixed(2))});
  note('result',s.optical?'Final ruled-screen position for X; result submitted from native calibration readings':'Final millivoltmeter reading for X; result submitted from native calibration readings',true,5);
  yield {action:'answer',T:Number(T.toFixed(2))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
