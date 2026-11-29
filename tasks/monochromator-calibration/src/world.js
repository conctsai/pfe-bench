import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {
 makeRNG, clamp, round, passbandAngle, playPosition,
 bindGratingAngle, nativeScan,
} from './physics.js';
import {raySignalMV, beamHeightMM, bindOpticalFlux} from './ray-optics.js';

export function createWorld(config) {
 const seed = common(config, 'monochromator-calibration');
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant'], 'instrument',
 );
 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['source', 'power', 'scanMM', 'slitMM', 'heightMM'], 'initial',
 );
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'micrometer' : 'encoder') : instrument.variant;
 if (!['micrometer', 'encoder'].includes(variant)) throw Error('Invalid variant');

 const source = initial.source === undefined ? 'reference' : initial.source;
 const power = initial.power === undefined ? false : initial.power;
 if (!['reference', 'unknown'].includes(source)) throw Error('Invalid source');
 if (typeof power !== 'boolean') throw Error('Invalid power');
 const scanMM = number(
  initial.scanMM === undefined ? 12.37 : initial.scanMM,
  G.scanMin, G.scanMax, 'scanMM',
 );
 const slitMM = number(
  initial.slitMM === undefined ? .060 : initial.slitMM,
  G.slitMin, G.slitMax, 'slitMM',
 );

 const heightMM = number(initial.heightMM ?? 0, G.launch.minMM, G.launch.maxMM, 'heightMM');

 // All sampled physical unknowns remain closure-private.
 // Sampling order is unchanged by instrument overrides.
 const random = makeRNG(seed);
 const lambdaAtSix = 380 + 16 * random();
 const slope = .010 + .002 * random();
 const sampledBacklash = .04 + .06 * random();
 const sigmaMM = .010 + .015 * random();
 const unknownNM = 495 + 70 * random();
 const backlash = variant === 'micrometer' ? sampledBacklash : 0;
 // Define the seeded dial-six passband on ascending contact.
 const offset = passbandAngle(lambdaAtSix) + slope * backlash / 2;
 // Parked after a partial reversal: follower is inside the existing play gap.
 // An engaged ascending scan still has exactly the original seeded calibration.
 let actualScanMM = scanMM;
 const unknownLines = [{lambdaNM: unknownNM, strength: 1}];
 let destroyed = false;

 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null,
  variant, t: 0, source, power, scanMM, slitMM, heightMM, signalMV: 0,
  winding: {
   scan: (scanMM - G.scanMin) / G.scanPitch,
   slit: (slitMM - G.slitMin) / G.slitPitch,
   height: heightMM / G.launch.pitchMM,
  },
 };
 const angle = () => offset + slope * (actualScanMM - 6);
 const unbindAngle = bindGratingAngle(state, angle);
 let incidentMV = 0, detectorMV = 0, opticalKey = '';
 const unbindFlux = bindOpticalFlux(state, () => incidentMV);

 function alive() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  alive();
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function refresh() {
  // Rays respond to the actual mechanical/optical state. The photometer stores
  // charge and evolves only under explicit wait time, never wall-clock time.
  const key = [angle(),state.slitMM,state.heightMM,state.source,state.power].join(':');
  if (key !== opticalKey) {
   incidentMV = state.power ? raySignalMV(angle(), state.slitMM,
    state.source === 'reference' ? G.hgLines : unknownLines,
    sigmaMM, beamHeightMM(state)) : 0;
   opticalKey = key;
  }
  state.signalMV = state.power ? round(detectorMV, 1) : 0;
 }

 function turn(id, turns) {
  active();
  number(turns, -Number.MAX_VALUE, Number.MAX_VALUE, 'turns');
  if (id === 'scan') {
   state.scanMM = clamp(
    state.scanMM + turns * G.scanPitch, G.scanMin, G.scanMax,
   );
   actualScanMM = playPosition(actualScanMM, state.scanMM, backlash);
   state.winding.scan = (state.scanMM - G.scanMin) / G.scanPitch;
  } else if (id === 'slit') {
   state.slitMM = clamp(
    state.slitMM + turns * G.slitPitch, G.slitMin, G.slitMax,
   );
   state.winding.slit = (state.slitMM - G.slitMin) / G.slitPitch;
  } else if (id === 'height') {
   state.heightMM = clamp(state.heightMM + turns * G.launch.pitchMM,
    G.launch.minMM, G.launch.maxMM);
   state.winding.height = state.heightMM / G.launch.pitchMM;
  } else return; // A missed hit is not a physical operation.
  refresh();
 }

 function press(id) {
  active();
  if (id === 'source') {
   state.source = state.source === 'reference' ? 'unknown' : 'reference';
  } else if (id === 'power') {
   state.power = !state.power;
   if (!state.power) detectorMV = 0; // power relay discharges the filter
  } else return;
  refresh();
 }

 function advance(seconds) {
  active();
  number(seconds, 0, Number.MAX_SAFE_INTEGER, 'seconds');
  const next = number(
   state.t + seconds, 0, Number.MAX_SAFE_INTEGER, 'elapsed time',
  );
  state.t = next;
  refresh();
  detectorMV = incidentMV + (detectorMV - incidentMV) * Math.exp(-seconds / G.detectorTauS);
  state.signalMV = state.power ? round(detectorMV, 1) : 0;
 }

 function read() {
  alive();
  // Legacy human-operator summary, not the reference acquisition interface.
  // task.js supplies the renderer-visible channel facade instead. No clock
  // reading or artificial numeric zero is supplied for an OFF detector.
  const scan = nativeScan(state.scanMM);
  return {
   variant: state.variant,
   source: state.source, power: state.power,
   scanMM: state.variant === 'encoder' ? round(state.scanMM, 2)
    : round(G.scanMin + scan.turns * G.scanPitch + scan.drumMM, 2),
   ...(state.variant === 'micrometer' ? {turns: scan.turns, drumMM: scan.drumMM} : {}),
   slitMM: round(state.slitMM, 3), heightMM: round(state.heightMM, 2),
   signalMV: state.power ? state.signalMV : null,
  };
 }

 function answer(action) {
  active();
  keys(action, ['action', 'lambda'], 'answer');
  if (action.action !== undefined && action.action !== 'answer') {
   throw Error('Invalid answer action');
  }
  const lambda = number(
   action.lambda, Number.MIN_VALUE, Number.MAX_VALUE, 'lambda (nm)',
  );
  const success = Math.abs(lambda - unknownNM) <=
   Math.max(1.2, .0028 * unknownNM);
  // Do not publish exact error or numerical tolerance: either could leak target.
  state.result = {
   success, submitted: {lambda},
   criterion: 'Absolute error <= max(1.2 nm, 0.28% of true wavelength)',
  };
  state.phase = success ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() {
  if (destroyed) return;
  unbindAngle(); unbindFlux();
  destroyed = true;
 }

 refresh();
 return {state, turn, press, advance, read, answer, destroy};
}
