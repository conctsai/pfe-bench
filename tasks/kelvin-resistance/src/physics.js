import {probeContact} from './contacts.js';
const clamp=(value,limit)=>Math.max(-limit,Math.min(limit,value));
export const BALLAST=.74;
export const SUPPLY=.74;

// V is the physical voltage across the selected segment. The voltage input
// branch contains the contact EMF and the finite resistance of both sense leads.
export function solveKelvin(s){
 const four=s.mode==='4W',lead=s.leadPlus+s.leadMinus;
 const sample=(s.reference ? .05 : s.resistance*(1+(s.sampleAlpha??0)*((s.sampleTemperatureC??20)-20)));
 const hotLead=lead*(1+(s.leadAlpha??0)*((s.leadTemperatureC??20)-20));
 let segment=four?sample:sample+hotLead,orientation=1,connected=true,contactOhm=0;
 if(four&&s.manualContacts){
  const p=probeContact(s.probes.plus),n=probeContact(s.probes.minus);
  connected=p.index!==null&&n.index!==null;
  contactOhm=connected?p.resistance+n.resistance:0;
  const node=[sample+hotLead,sample+s.leadMinus*(1+(s.leadAlpha??0)*((s.leadTemperatureC??20)-20)),s.leadMinus*(1+(s.leadAlpha??0)*((s.leadTemperatureC??20)-20)),0];
  if(connected){const difference=node[p.index]-node[n.index];orientation=Math.sign(difference)||1;segment=Math.max(1e-10,Math.abs(difference));}
 }
 const series=BALLAST+sample+hotLead-segment,input=s.inputOhm??(s.instrument.kind==='analog'?8200:1e7);
 const branch=input+(four?s.sensePlus+s.senseMinus+contactOhm:.022);
 const emf=orientation*((four?s.emf4:s.emf2)+(s.emfDriftMVperS??0)*s.time/1000+(s.seebeckMVperC??0)*((s.sampleTemperatureC??20)-(s.leadTemperatureC??20))/1000);
 const supply=s.polarity*SUPPLY*s.level;
 if(!connected){const current=s.power?s.polarity*SUPPLY*s.level/(BALLAST+sample+hotLead):0;return {current,segmentCurrent:current,senseCurrent:0,millivolts:0,voltage:0,sample,hotLead,connected:false};}
 const voltage=s.power?(supply-series*emf/branch)/(1+series*(1/segment+1/branch)):-emf*segment/(branch+segment);
 const senseCurrent=(voltage+emf)/branch,segmentCurrent=voltage/segment;
 return {current:s.power?segmentCurrent+senseCurrent:0,voltage:voltage*1000,
  senseCurrent,segmentCurrent,millivolts:orientation*1000*input*senseCurrent,sample,hotLead,connected};
}

export function advanceMeters(s,seconds){
 const steps=Math.max(1,Math.ceil(seconds/.025)),dt=seconds/steps;
 for(let n=0;n<steps;n++){
  const x=solveKelvin(s),i=x.current;
  const heat=s.reference?0:x.segmentCurrent*x.segmentCurrent*x.sample;
  const transfer=(s.thermalCouplingWperK??0)*(s.sampleTemperatureC-s.leadTemperatureC);
  const sampleTarget=20+(s.thermalOhm??0)*(heat-transfer),leadTarget=20+(s.leadThermalOhm??0)*(i*i*x.hotLead+transfer);
  s.sampleTemperatureC=sampleTarget+(s.sampleTemperatureC-sampleTarget)*Math.exp(-dt/(s.thermalTauS??20));
  s.leadTemperatureC=leadTarget+(s.leadTemperatureC-leadTarget)*Math.exp(-dt/(s.leadThermalTauS??30));
  s.time+=dt;
 const solved=solveKelvin(s);
 const phase=s.noisePhase??0;
 const pickup=.6*Math.sin(2*Math.PI*7.1*s.time+phase)+.4*Math.sin(2*Math.PI*11.3*s.time+phase*1.7);
 const targets={current:solved.current+(s.noiseA??0)*pickup,voltage:((s.voltageGain??1)*solved.millivolts+s.zero+(s.noiseMV??0)*pickup)/s.range};
 for(const key of ['current','voltage']){
  const meter=s.meters[key],target=clamp(targets[key],1.03),offset=meter.position-target;
  if(s.instrument.kind==='digital'){
   meter.position=target+offset*Math.exp(-dt/(key==='current'?.11:.16));
  }else{
   // Critically damped moving coil with a mechanical stop.
   const omega=key==='current'?12:10;
   const ramp=meter.velocity+omega*offset,decay=Math.exp(-omega*dt);
   meter.position=target+(offset+ramp*dt)*decay;
   meter.velocity=(meter.velocity-omega*ramp*dt)*decay;
   if(Math.abs(meter.position)>1.03){meter.position=clamp(meter.position,1.03);meter.velocity=0;}
  }
 }
 }
}

export function meterReading(s){
 const analog=s.instrument.kind==='analog',i=s.meters.current.position,v=s.meters.voltage.position;
 const round=(x,q)=>Math.round(x/q)*q;
 return {current:Math.abs(i)>1?null:round(i,analog?.004:.0001),
  voltage:(!solveKelvin(s).connected||Math.abs(v)>1)?null:round(v*s.range,analog?s.range/250:.01),
  sampleTemperatureC:round(s.sampleTemperatureC,.01),leadTemperatureC:round(s.leadTemperatureC,.01)};
}

export function resistanceFromReversal(positive,negative){
 if([positive,negative].some(row=>row.current===null||row.voltage===null))throw Error('Meter out of range');
 const delta=positive.current-negative.current;
 if(!(delta>.1))throw Error('Insufficient current change');
 return (positive.voltage-negative.voltage)/delta;
}
