import {G} from './geometry.js';
import {clamp} from './physics.js';
import {platinumOhm} from './metrology.js';

// Native calibrated instrument inputs. Temperature metrology is four-wire Pt100
// resistance, not a worked Celsius inverse printed on an instrument display.
export const METER_SCALES=Object.freeze({
 temperature:Object.freeze({min:100,max:132,minor:.2,major:4,places:2}),
 mV:Object.freeze({min:-G.meterFullScaleMV,max:G.meterFullScaleMV,minor:2,major:100,places:1})
});
export function scaleAngle(value,scale) {
 const position=clamp(value,scale.min,scale.max);
 return (165-150*(position-scale.min)/(scale.max-scale.min))*Math.PI/180;
}
function indication(raw,scale,analog,signed=false) {
 if(!analog) {
  const text=(signed&&raw>=0?'+':'')+raw.toFixed(scale.places);
  return {value:Number(text),text};
 }
 const position=clamp(raw,scale.min,scale.max);
 return {value:scale.min+Math.round((position-scale.min)/scale.minor)*scale.minor,
  angle:scaleAngle(position,scale)};
}
export function meterReadings(state) {
 const analog=state.variant==='analog';
 return {
  // Retain the internal channel name; its physical face and units are now ohms.
  temperature:indication(platinumOhm(state.rtdTemperatureC ?? state.temperatureC),METER_SCALES.temperature,analog),
  mV:indication(state.voltageMV,METER_SCALES.mV,analog,true)
 };
}
