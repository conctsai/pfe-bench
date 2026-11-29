import {referenceTools} from '../shared/bench-metrology.js';
import {REFERENCES,recoverMeasuredWinding} from './hay-substitution.js';
import {hayMeterView,haySourceView,hayFixtureView,hayBathView,hayCarriageView} from './hay-render.js';
import {createLegacyHayPolicy} from './hay-reference-legacy.js';

export function createHayPolicy(s,renderer,view,readDisplay){
 if(!s.hardening)return createLegacyHayPolicy(s,renderer,view,readDisplay);
 const {camera,note,wait,turnTo}=referenceTools(s,renderer,view);
 const read=()=>readDisplay();
 function* pose(p){yield {action:'front'};yield camera.lookAt(p.target,p.horizontal,p.vertical,p.zoom);}
 function* photo(name,text,p){yield* pose(p);note(name,text,false);}
 function* select(id,index){
  const current=id==='range'?[1000,100,10,1].indexOf(read().rangeMV):read()[id];
  if(current!==index)yield camera.hit(id,'turn',index-current);
 }
 function* complex(name,index){
  yield* pose(hayFixtureView());yield* select('specimen',index);
  yield* pose(hayMeterView());
  const values=[];
  for(const [channel,label]of [[3,'I'],[4,'Q']]){
   yield* select('range',0);yield* select('input',channel);yield wait(2);
   if(read().overload)throw Error('Raw '+label+' reading overloaded');
   const amplitude=Math.abs(read().signedMV);
   yield* select('range',amplitude<.9?3:amplitude<9?2:amplitude<90?1:0);
   values.push(read().signedMV);
   note(name+'-'+label,'Read the '+label+' voltage display directly.',false);
  }
  const [re,im]=values;
  return {re,im};
 }
 function* actions(){
  note('overview','Substitute standards manually and measure the voltages at several frequencies.',false);
  yield* pose(hayCarriageView());yield camera.hit('collar','pick');
  yield {action:'move',right:180,down:0,lift:0,frame:'world'};
  yield {action:'release'};
  if(read().collarMM!==180)throw Error('Carriage endpoint not observed');
  yield* pose(hayMeterView());yield* select('range',0);
  yield* select('input',3);
  yield* pose(haySourceView());
  if(!read().power)yield camera.hit('power','press');
  yield* pose(hayBathView());
  yield* turnTo('coolant',20,()=>read().bathC,2);
  if(!read().bath)yield camera.hit('bath','press');
  for(let i=0;read().thermometerC!==20;i++){
   if(i===40)throw Error('Thermometer not at reference temperature');
   yield wait(2);
  }
  yield* photo('fixture','Read the nominal resistance and capacitance scales.',hayFixtureView());
  const observations=[];
  for(const [band,dial]of [[0,800],[0,1200],[0,2000],[1,2000]]){
   yield* pose(haySourceView());
   if(read().band!==band)yield camera.hit('band','press');
   yield* turnTo('frequency',dial,()=>read().frequencyHz,100);
   note('source-'+band+'-'+dial,'Set the frequency band and dial manually.',false);
   const name=band+'-'+dial;
   const open=yield* complex(name+'-open',2);
   const short=yield* complex(name+'-short',1);
   const resistor=yield* complex(name+'-R',3);
   const capacitor=yield* complex(name+'-C',4);
   const sample=yield* complex(name+'-X',0);
   if(band===1)yield* pose(hayBathView());
   if(read().thermometerC!==20)throw Error('Winding not at observed reference temperature');
   observations.push({open,short,resistor,capacitor,sample,
    nominalHz:read().frequencyHz*(read().band?10:1)});
  }
  const {L,R}=recoverMeasuredWinding(observations,REFERENCES.resistanceOhm,REFERENCES.capacitanceNF);
  note('result',`The measured substitution voltages give L = ${L.toFixed(2)} mH and R = ${R.toFixed(2)} ohm.`,false);
  yield {action:'answer',L,R};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
