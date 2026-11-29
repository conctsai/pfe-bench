import {G} from './geometry.js';
import {quantize} from './physics.js';
export const INPUT_MODES=Object.freeze(['signal','gnd']);

// AC RMS front end; permanent buffer load remains in the actual nodal solve.
export function detectorEnergyMV2(differenceV,power,inputMode) {
 if(!INPUT_MODES.includes(inputMode))throw Error('Invalid detector input mode');
 if(!power||inputMode==='gnd')return 0;
 return 1e6*(differenceV[0]**2+differenceV[1]**2);
}
export function settleEnergy(previousMV2,targetMV2,seconds,tau=G.detectorTauS) {
 return Math.max(0,targetMV2+(previousMV2-targetMV2)*Math.exp(-seconds/tau));
}

// Existing input-referred ADC steps, followed by a calibrated log-level display.
// There is no second linear-voltage channel. 0 dB microvolt means 1 microvolt.
// A zero ADC count is censored below half a count, never displayed as log(0).
export function detectorDisplay(filteredMV2,power,range) {
 const spec=G.ranges[range],rms=Math.sqrt(Math.max(0,filteredMV2));
 const overload=power&&rms>spec.fullScaleMV,adc=quantize(rms,spec.quantumMV);
 const underRange=power&&!overload&&adc===0;
 const levelDB=!power||overload||underRange?null:quantize(20*Math.log10(adc*1000),G.levelQuantumDB);
 return {levelDB,underRange,overload,fullScaleMV:spec.fullScaleMV,quantumMV:spec.quantumMV,
  fullScaleDB:quantize(20*Math.log10(spec.fullScaleMV*1000),.1),
  lowLimitDB:quantize(20*Math.log10(.5*spec.quantumMV*1000),.1),levelQuantumDB:G.levelQuantumDB};
}
