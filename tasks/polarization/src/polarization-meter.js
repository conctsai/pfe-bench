// Detector electronics, after optical propagation. All readings are in mW.
// The native moving-coil dial has 60 divisions over 0..3. Range switching
// changes electrical gain, not optical power, and never auto-subtracts dark.
import {detectorPower,clamp,mod180,rad} from './physics.js';
export const METER = Object.freeze({
 fullScale:3,divisions:60,multipliers:Object.freeze([1,.1,.01]),
 position:Object.freeze([1010,-170,38]),face:Object.freeze([1010,-211.1,41]),
});

export function meterIndication(input,detector='digital',range=0){
 if(!Number.isFinite(input))throw Error('Non-finite detector input');
 if(!['analog','digital'].includes(detector)||!Number.isInteger(range)||range<0||range>=METER.multipliers.length)throw Error('Invalid detector setting');
 const multiplier=METER.multipliers[range],fullScale=METER.fullScale*multiplier;
 // Analog: one native division, no invisible sub-division readback. Digital:
 // the original 0.0001 mW least digit on x1, with the same ADC at higher gain.
 const quantum=(detector==='analog'?METER.fullScale/METER.divisions:.0001)*multiplier;
 const digits=(detector==='analog'?2:4)+range,overrange=input>fullScale;
 const indicated=Number((Math.round(clamp(input,0,fullScale)/quantum)*quantum).toFixed(digits));
 return {power:overrange?null:indicated,overrange,range,multiplier,fullScale,quantum,
  fraction:overrange?1:indicated/fullScale,indication:overrange?'OL':indicated.toFixed(digits)};
}
export const detectorReading=s=>meterIndication(detectorPower(s),s.instrument.detector,s.detectorRange??0);

// Metrology uses only readable samples. An OL is a censored observation, not
// a numeric full-scale reading; there is deliberately no raw-power field.
export function subtractDark(power,dark){
 if(!Number.isFinite(power)||!dark||dark.overrange||!Number.isFinite(dark.power))throw Error('Unreadable light or dark measurement');
 return power-dark.power;
}
export function fitMalus(samples){
 const matrix=Array.from({length:3},()=>[0,0,0,0]);let count=0;
 for(const sample of samples){
  if(sample.overrange||sample.power===null)continue;
  if(!Number.isFinite(sample.power)||!Number.isFinite(sample.angle)||!(sample.quantum>0))throw Error('Invalid meter sample');
  const basis=[1,Math.cos(2*rad(sample.angle)),Math.sin(2*rad(sample.angle))],weight=1/sample.quantum**2;
  for(let i=0;i<3;i++){
   for(let j=0;j<3;j++)matrix[i][j]+=weight*basis[i]*basis[j];
   matrix[i][3]+=weight*basis[i]*sample.power;
  }
  count++;
 }
 if(count<3)throw Error('Insufficient in-range meter readings');
 // Weighted least squares for B + C cos(2a) + S sin(2a). Weight is determined
 // by the visible division/least digit, never by a hidden intensity residual.
 const norm=Math.max(...matrix.map(row=>Math.max(...row.slice(0,3).map(Math.abs))));
 for(let i=0;i<3;i++){
  let pivot=i;for(let j=i+1;j<3;j++)if(Math.abs(matrix[j][i])>Math.abs(matrix[pivot][i]))pivot=j;
  [matrix[i],matrix[pivot]]=[matrix[pivot],matrix[i]];
  const divisor=matrix[i][i];if(Math.abs(divisor)<norm*1e-12)throw Error('Degenerate angular scan');
  for(let k=i;k<4;k++)matrix[i][k]/=divisor;
  for(let j=0;j<3;j++)if(j!==i){const factor=matrix[j][i];for(let k=i;k<4;k++)matrix[j][k]-=factor*matrix[i][k];}
 }
 const [B,C,S]=matrix.map(row=>row[3]),amplitude=Math.hypot(C,S);
 if(!(amplitude>0))throw Error('No resolved angular modulation');
 return {theta0:mod180(Math.atan2(S,C)*90/Math.PI),maximum:B+amplitude,minimum:B-amplitude,count};
}
export function extinctionFromFit(fit,dark){
 const high=subtractDark(fit.maximum,dark),low=subtractDark(fit.minimum,dark);
 if(!(high>low&&low>0))throw Error('Extinction is not resolved above measured dark');
 return high/low;
}
