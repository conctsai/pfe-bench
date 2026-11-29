import {createOildropWorld} from './world.js';
import {keys,number} from '../shared/validate.js';
import {opticalSpots,readSpot,readClock,knownReadings} from './geometry.js';
import {capacitance,rcInterval} from './design-physics.js';
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

// Selected only by task.js. Reuse the tested chamber, aerosol, thermal noise,
// objective/stage contacts and final-answer contract, NOT the legacy HV circuit.
export async function createDesignWorld(config,apparatus) {
 const instrument=keys(config.instrument??{},['design','readout'],'instrument');
 if(instrument.design!==apparatus.id)throw Error('Mismatched apparatus');
 if(instrument.readout!==undefined&&instrument.readout!=='digital')throw Error('This supply has a digital differential voltmeter');
 const reversing=apparatus.id==='field-reversal', initial=config.initial??{};
 if(reversing&&initial.field===false)throw Error('The commutator has no maintained neutral contact');
 if(!reversing&&initial.polarity!==undefined&&initial.polarity!==1)throw Error('The null supply is unipolar');
 const base=await createOildropWorld({...config,instrument:{readout:'digital'}}),s=base.state;
 try{number(s.voltage,apparatus.minV,apparatus.maxV,'voltage');}catch(e){base.destroy();throw e;}
 Object.assign(s,{
  instrument:{design:apparatus.id,readout:'digital'}, apparatus:{...apparatus},
  bias:s.voltage, biasEnabled:reversing||s.field, switchPolarity:s.polarity,
  contactPolarity:s.polarity, switchPosition:s.polarity>0?1:0,
  switchFrom:s.polarity, switchTo:s.polarity, transferElapsed:apparatus.transferTime??0,
  capacitorVoltage:(reversing||s.field)?s.polarity*s.voltage:0,
  capacitance:capacitance(s.gap,apparatus), integratedPotential:0, circuitSteps:0,
 });
 function electrodes(U){s.capacitorVoltage=U;s.voltage=Math.abs(U);s.polarity=U<0?-1:1;s.field=U!==0;}
 electrodes(s.capacitorVoltage);
 function turn(id,turns){
  if(id==='voltage:coarse'||id==='voltage:fine'){
   s.bias=clamp(s.bias+turns*(id==='voltage:coarse'?apparatus.coarse:apparatus.fine),apparatus.minV,apparatus.maxV);
  }else base.turn(id,turns);
 }
 function press(id){
  if(reversing&&id==='polarity'){
   if(s.transferElapsed<apparatus.transferTime-1e-9)return; // spring-latched transfer
   s.switchFrom=s.switchPolarity;s.switchPolarity*=-1;s.switchTo=s.switchPolarity;s.transferElapsed=0;
  }else if(!reversing&&id==='field')s.biasEnabled=!s.biasEnabled;
  else if(['lamp','spray','timer:start','timer:reset'].includes(id))base.press(id);
 }
 function advance(seconds){
  for(let elapsed=0;elapsed<seconds-1e-12;){
   let dt=Math.min(.01,seconds-elapsed),drive,R;
   if(reversing){
    const t=s.transferElapsed,a=apparatus;
    let boundary=Infinity;
    if(t<a.contactBreak-1e-10){s.contactPolarity=s.switchFrom;boundary=a.contactBreak;}
    else if(t<a.contactMake-1e-10){s.contactPolarity=0;boundary=a.contactMake;}
    else s.contactPolarity=s.switchTo;
    if(t<a.transferTime-1e-10)boundary=Math.min(boundary,a.transferTime);
    if(Number.isFinite(boundary))dt=Math.min(dt,boundary-t);
    drive=s.contactPolarity*s.bias;R=s.contactPolarity? a.seriesR:a.bleedR;
   }else{drive=s.biasEnabled?s.bias:0;R=s.biasEnabled?apparatus.seriesR:apparatus.groundR;}
   const interval=rcInterval(s.capacitorVoltage,drive,R*s.capacitance,dt);
   // Stokes drift is linear in U, so this mean gives the exact deterministic
   // displacement on this electrical interval. Brownian increments are genuine.
   electrodes(interval.mean);base.advance(dt);electrodes(interval.end);
   s.integratedPotential+=interval.mean*dt;s.circuitSteps++;
   if(reversing){
    s.transferElapsed=Math.min(apparatus.transferTime,s.transferElapsed+dt);
    const f=s.transferElapsed/apparatus.transferTime;
    s.switchPosition=s.switchFrom>0?1-f:f;
    s.contactPolarity=s.transferElapsed<apparatus.contactBreak-1e-10?s.switchFrom:s.transferElapsed<apparatus.contactMake-1e-10?0:s.switchTo;
   }
   elapsed+=dt;
  }
 }
 const quant=x=>Math.round(x/apparatus.resolution)*apparatus.resolution;
 const read={
  apparatus:{...apparatus},
  spots:()=>opticalSpots(s).map(p=>readSpot(s,p.id)).filter(Boolean),
  spot:id=>readSpot(s,id),clock:()=>readClock(s),voltage:()=>quant(s.capacitorVoltage),
  bias:()=>quant(s.bias),known:()=>knownReadings(s),
  controls:()=>({lamp:s.lamp,timerRunning:s.timerRunning,biasEnabled:s.biasEnabled,
   polarity:s.switchPolarity,transferring:reversing&&s.transferElapsed<apparatus.transferTime,
   focus:Math.round(s.focus/1e-7)*1e-7,stage:Math.round(s.stage/1e-7)*1e-7,compression:s.compression}),
 };
 return {...base,state:s,turn,press,advance,read,
  audit(){
   const leverClearance=reversing?31*(Math.sin(.65)-Math.sin(Math.abs((s.switchPosition-.5)*1.3))):null;
   if(reversing)s.maxPenetration=Math.max(s.maxPenetration,-leverClearance);
   return {...base.audit(),commutator_stop_clearance_mm:leverClearance,
   contact_scope:'Objective/stage Rapier solids; commutator handle circle versus fixed end-stop faces. Bearing/shaft and wire-terminal attachments are intentional.',
   circuit:reversing?'isolated differential source, break-before-make commutator':'unipolar guarded source, RC filter and grounding relay',
   capacitance_F:s.capacitance,output_energy_J:.5*s.capacitance*s.capacitorVoltage**2,
   voltage_stop_margin_V:Math.min(s.bias-apparatus.minV,apparatus.maxV-s.bias),
   commutator_travel:reversing?s.switchPosition:null,contact_polarity:reversing?s.contactPolarity:null};},
 };
}
