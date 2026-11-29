// Task-local capability boundary for ALL golden policies. It is deliberately
// stricter than the author snapshot: reference inference gets only printed
// channels, native buttons/camera geometry, and chapter bookkeeping.
const channels={
 pressure:['pressurePa','setpointPa','volumeML','elapsedS','collecting','draining','full','timerOver','stable'],
 efflux:['fluid','mode','gate','bathC','liquidC','bathSetC','vacuumKPa','stable','at20','elapsedS','temperatureOK','massG','cellFull','charged'],
 air:['rateMLMin','deliveredML','clockS','remainingML','xMM','gasML','gasSetML','barometerKPa','temperatureC','ventOpen','gasMoving','mode','motorMoving','endGuard','forceLimit']
};
function only(object,allowed,where,writable=[]) {
 const permit=k=>{if(typeof k!=='string'||!allowed.includes(k))throw Error(`Reference access denied: ${where}.${String(k)}`);};
 return new Proxy(object,{
  get(o,k){permit(k);return Reflect.get(o,k);},
  has(o,k){permit(k);return Reflect.has(o,k);},
  set(o,k,v){if(!writable.includes(k))throw Error(`Reference write denied: ${where}.${String(k)}`);return Reflect.set(o,k,v);},
  ownKeys(o){return Reflect.ownKeys(o).filter(k=>allowed.includes(k));},
  getOwnPropertyDescriptor(o,k){permit(k);return Reflect.getOwnPropertyDescriptor(o,k);}
 });
}
export function referenceAccess(state,renderer,readDisplay,kind) {
 if(!channels[kind])throw Error('Unknown reference display');
 const read=()=>{
  const r=readDisplay();
  // The liquid channel is a dash on an empty efflux instrument, not a hidden
  // numeric thermometer. Keep the legacy read object but do not infer from it.
  const allowed=kind==='efflux'&&!r.fluid?channels[kind].filter(k=>k!=='liquidC'):channels[kind];
  return only(r,allowed,'display');
 };
 return {
  state:only(state,['variant','action_index','referenceSummary'],'state',['referenceSummary']),
  renderer:only({controlPoint:(...args)=>renderer.controlPoint(...args)},['controlPoint'],'renderer'),
  read,
  // This helper is NOT a new tool, LCD, or automatic calibration. It is the
  // quantized reading of the independently engraved glass scale in a look.
  glass:()=>{
   if(kind!=='efflux'||typeof readDisplay.glass!=='function')throw Error('No visible glass scale');
   return only(readDisplay.glass(),['temperatureC','offScale'],'glass');
  }
 };
}
