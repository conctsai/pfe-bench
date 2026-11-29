import {common, keys, number, integer} from '../shared/validate.js';
import {G, setAperture, forgetAperture} from './geometry.js';
import {clamp, seededRandom, filteredPattern,cameraResponse,sourcePattern} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'fourier-spatial-filter');
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant'], 'instrument'
 );
 // Default golden variants: seed 1 iris, seed 4 slit.
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'iris' : 'slit') : instrument.variant;
 if (!['iris', 'slit'].includes(variant)) throw Error('Invalid variant');

 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['power', 'freqPerMM', 'centerMM','heightMM'], 'initial'
 );
 const power = initial.power === undefined ? false : initial.power;
 if (typeof power !== 'boolean') throw Error('Invalid power');
 const startFrequency = integer(
  initial.freqPerMM === undefined ? G.freqMin : initial.freqPerMM,
  G.freqMin, G.freqMax, 'freqPerMM'
 );
 const startCenter = number(
  initial.centerMM === undefined ? 0 : initial.centerMM,
  G.centerMin, G.centerMax, 'centerMM'
 );

 const random = seededRandom(seed);
 const r = G.radiusMinMM + random() * (G.radiusMaxMM - G.radiusMinMM);
 const sigmaMM = G.sigmaMinMM + random() * (G.sigmaMaxMM - G.sigmaMinMM);
 const aperture = Object.freeze(variant === 'iris'
  ? {variant,radiusMM:r,verticalRadiusMM:r*.72,offsetYMM:.8+.4*random(),offsetZMM:-.8+.2*random()}
  : {variant, halfWidthMM: r, halfHeightMM: G.slitHalfHeightMM});
 const camera=Object.freeze({dark:.06+.03*random(),gain:.72+.08*random(),gamma:.58+.2*random()});

 // Physical unknowns and the fractional encoder command remain closure-private.
 const cutoff = r / (G.wavelengthNM * 1e-6 * G.focalMM);
 let frequencyCommand = startFrequency, destroyed = false;

 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null,
  variant, t: 0, power, freqPerMM: startFrequency, centerMM: startCenter,
  heightMM:number(initial.heightMM??-.4,G.centerMin,G.centerMax,'heightMM'),
  pattern: [],sourceImage:[],referenceImage:[],
  winding: {grating: 0, center: 0,height:0}
 };
 setAperture(state, aperture);

 function alive() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  alive();
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function refresh() {
  state.pattern=filteredPattern(state,aperture,sigmaMM).map(v=>cameraResponse(v,camera));
  state.sourceImage=(state.power&&state.freqPerMM===0?Array(G.patternSamples).fill(1):sourcePattern(state.power)).map(v=>cameraResponse(v,camera));
  // Independently exposed radiometric reference chips, not fitted readings.
  state.referenceImage=[0,.25,.5,.75,1].map(v=>cameraResponse(v,camera));
 }
 refresh();

 function turn(id, turns) {
  active();
  if (!['grating','center','height'].includes(id)) return false;
  number(turns, -Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER, 'turns');
  if (id === 'grating') {
   frequencyCommand = clamp(
    frequencyCommand + turns * G.gratingPitch, G.freqMin, G.freqMax
   );
   state.freqPerMM = Math.round(frequencyCommand);
   state.winding.grating = (frequencyCommand - startFrequency) / G.gratingPitch;
  } else if(id==='center') {
   state.centerMM = clamp(
    state.centerMM + turns * G.centerPitch, G.centerMin, G.centerMax
   );
   state.winding.center = (state.centerMM - startCenter) / G.centerPitch;
  } else {
   state.heightMM=clamp(state.heightMM+turns*G.heightPitch,G.centerMin,G.centerMax);
   state.winding.height=(state.heightMM-(initial.heightMM??-.4))/G.heightPitch;
  }
  refresh();
  return true;
 }

 function press(id) {
  active();
  if (id !== 'power') return false;
  state.power = !state.power;
  refresh();
  return true;
 }

 function advance(seconds) {
  active();
  number(seconds, 0, Number.MAX_SAFE_INTEGER - state.t, 'seconds');
  state.t += seconds;
  // Stationary coherent optics: waiting advances time, not the optical settings.
  return true;
 }

 function read() {
  alive();
  // No mesh dimensions, spot width, transmission coefficients, or target value.
  return structuredClone(state);
 }

 function answer(action) {
  active();
  keys(action, ['action', 'fc'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const fc = number(action.fc, -Number.MAX_VALUE, Number.MAX_VALUE, 'fc');
  const success = Math.abs(fc - cutoff) <= Math.max(1.2, .04 * cutoff);
  state.result = {
   success, fc, unit: 'cycles/mm',
   tolerance: 'max(1.2 cycles/mm, 4%)'
  };
  state.phase = success ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() {
  if (destroyed) return;
  forgetAperture(state);
  destroyed = true;
 }

 // action_index and clicks are maintained by shared/bench-task.js.
 return {state, turn, press, advance, read, answer, destroy};
}
