import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {clamp, settleField, createModel, historyTarget, rfTransmission} from './physics.js';
import {ATTACHMENT, STATIC_SITE, createAttachment} from './local-field.js';
import {BRIDGE, stageCells, detectorAngle, bridgeZero, bridgeNoise, shimGradientFor, shimVector, referenceMagnetVector} from './bridge.js';

const MAX = Number.MAX_VALUE;

export function createWorld(config) {
 const seed = common(config, 'cw-nmr');
 const instrument = keys(
  config.instrument === undefined ? {} : config.instrument,
  ['variant', 'design'], 'instrument'
 );
 const variant = instrument.variant === undefined
  ? (seed % 2 ? 'absorption' : 'dispersion')
  : instrument.variant;
 if (!['absorption', 'dispersion'].includes(variant))
  throw Error('Invalid variant');

 const hardened = instrument.design === 'history-reference';
 if (instrument.design !== undefined && !hardened) throw Error('Invalid design');
 const initial = keys(
  config.initial === undefined ? {} : config.initial,
  ['power', 'setFieldT', 'frequencyMHz', 'residualFieldT', 'tuneMHz', 'hysteresisT', 'hallGain', 'hallOffsetT', 'detectorTauS', 'stageMM', 'phaseDeg'], 'initial'
 );
 const power = initial.power === undefined ? false : initial.power;
 if (typeof power !== 'boolean') throw Error('Invalid initial power');

 const setFieldT = number(
  initial.setFieldT === undefined ? .32 : initial.setFieldT,
  G.fieldMin, G.fieldMax, 'initial setFieldT'
 );
 const frequencyMHz = number(
  initial.frequencyMHz === undefined ? 8 : initial.frequencyMHz,
  G.frequencyMin, G.frequencyMax, 'initial frequencyMHz'
 );

 const residual = number(initial.residualFieldT === undefined ? 0 : initial.residualFieldT,
  ATTACHMENT.minT, ATTACHMENT.maxT, 'initial residualFieldT');
 const attachment = createAttachment(residual, STATIC_SITE);
 const model = createModel(seed, variant, attachment, false, hardened);
 const standard = createModel(seed + 197, variant, attachment, true);
 const gradient=shimGradientFor(seed);
 const parameter=(key,def,lo,hi)=>number(initial[key]===undefined?def:initial[key],lo,hi,'initial '+key);
 const hysteresisT=parameter('hysteresisT',.02,0,.028), hallGain=parameter('hallGain',1.11,.8,1.2);
 const hallOffsetT=parameter('hallOffsetT',-.009,-.03,.03), detectorTauS=parameter('detectorTauS',.24,.05,2);
 let memory=-.65, commandedTarget=setFieldT;
 let detectorMV = 0, held = false;
 // Uniform coil field and attachment strength stay out of measurement state.
 let uniformFieldT = setFieldT, coilFieldT = setFieldT, destroyed = false;
 const coilConstantTA = .047;
 const state = {
  phase: 'active',
  action_index: 0,
  clicks: [],
  result: null,
  variant, hardened, input: 'SAMPLE',
  stageMM: parameter('stageMM',-18,BRIDGE.stageMinMM,BRIDGE.stageMaxMM),
  phaseDeg: parameter('phaseDeg',68,-180,180),
  tuneMHz: parameter('tuneMHz',19,3,26), rfCurrentMA:0, dcCurrentA:setFieldT/coilConstantTA,
  t: 0,
  power,
  setFieldT,
  fieldT: setFieldT + attachment.hallX,
  trimAttachment: residual !== 0,
  frequencyMHz,
  signalMV: model.signal(setFieldT, frequencyMHz, power),
  // Revolutions relative to each calibrated lower stop.
  winding: {
   field: (setFieldT - G.fieldMin) / G.fieldPitch,
   frequency: (frequencyMHz - G.frequencyMin) / G.frequencyPitch
  }
 };
 let cells = hardened ? stageCells(residual, state.stageMM,gradient) : null;

 function available() {
  if (destroyed) throw Error('World destroyed');
 }
 function active() {
  available();
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function refresh() {
  const hall = uniformFieldT + attachment.hallX + (hardened?
   shimVector(STATIC_SITE.hallOffset,gradient)[0]+referenceMagnetVector(STATIC_SITE.hallOffset,state.stageMM)[0]:0);
  state.fieldT = hardened ? hallGain*hall + hallOffsetT + .65*(hall-.35)**2 : hall;
  const factor=hardened?rfTransmission(state.frequencyMHz,state.tuneMHz):1;
  state.rfCurrentMA = state.power ? 25*factor : 0;
  state.dcCurrentA = coilFieldT/coilConstantTA;
  if (hardened) state.signalMV = detectorMV + bridgeNoise(state.t, seed);
  if (!hardened) state.signalMV = model.signal(uniformFieldT, state.frequencyMHz, state.power);
 }

 function turn(id, turns) {
  active();
  if (id !== 'field' && id !== 'frequency' && !(hardened && ['tune','phase'].includes(id))) return;
  number(turns, -MAX, MAX, 'turns');
  if (id === 'field') {
   const oldCommand=state.setFieldT;
   state.setFieldT = clamp(
    state.setFieldT + turns * G.fieldPitch, G.fieldMin, G.fieldMax
   );
   state.winding.field = (state.setFieldT - G.fieldMin) / G.fieldPitch;
   if(hardened) {const h=historyTarget(state.setFieldT,memory,state.setFieldT-oldCommand,.012,hysteresisT);memory=h.memory;commandedTarget=h.target;}
  } else if (id === 'phase') {
   state.phaseDeg = clamp(state.phaseDeg + turns * BRIDGE.phasePitchDeg, -180, 180);
  } else if(id==='tune') {
   state.tuneMHz=clamp(state.tuneMHz+turns*G.frequencyPitch,3,26);
   state.winding.tune=(state.tuneMHz-3)/G.frequencyPitch;
  } else {
   state.frequencyMHz = clamp(
    state.frequencyMHz + turns * G.frequencyPitch,
    G.frequencyMin, G.frequencyMax
   );
   state.winding.frequency =
    (state.frequencyMHz - G.frequencyMin) / G.frequencyPitch;
  }
  // No implicit elapsed time. RF response is quasistatic at the actual field.
  refresh();
 }

 function press(id) {
  active();
  if(hardened && id==='input') {
   state.input = {SAMPLE:'ZERO', ZERO:'CAL', CAL:'SAMPLE'}[state.input];
   refresh(); return;
  }
  if (id !== 'power') return;
  state.power = !state.power;
  refresh();
 }

 function advance(seconds) {
  active();
  number(seconds, 0, MAX, 'seconds');
  const nextT = number(state.t + seconds, 0, MAX, 'elapsed time');
  if(hardened) {
   // Integrate filtered detector while the pole field settles. No wall-clock use.
   let remaining=seconds;
   while(remaining>1e-10) {
    const dt=Math.min(.01,remaining);
    const midFieldT=settleField(uniformFieldT,commandedTarget,dt/2);
    uniformFieldT=settleField(uniformFieldT,commandedTarget,dt);
    coilFieldT=settleField(coilFieldT,state.setFieldT,dt);
    const f = state.frequencyMHz, factor = rfTransmission(f,state.tuneMHz);
    const angle = detectorAngle(f,state.tuneMHz,state.phaseDeg);
    const specimen = state.input === 'SAMPLE'
     ? model.signal(midFieldT,f,state.power,factor,angle,cells[0]) +
       standard.signal(midFieldT,f,state.power,factor,angle,cells[1])
     : state.input === 'CAL' && state.power ? BRIDGE.calibrationMV * Math.cos(angle) : 0;
    const signal = bridgeZero(f) + specimen;
    detectorMV += (signal-detectorMV)*(-Math.expm1(-dt/detectorTauS));remaining-=dt;
   }
  } else uniformFieldT = settleField(uniformFieldT, state.setFieldT, seconds);
  state.t = nextT;
  refresh();
 }

 function read() {
  available();
  // Only native digital readings and neutral device/control state. Neither
  // the applied-field truth nor the private attachment calibration is exposed.
  return {t: state.t, variant: state.variant, power: state.power,
   setFieldT: state.setFieldT,
   fieldT: Number(state.fieldT.toFixed(G.digits.fieldT)),
   frequencyMHz: Number(state.frequencyMHz.toFixed(G.digits.frequencyMHz)),
   signalMV: Number(state.signalMV.toFixed(G.digits.signalMV)),
   ...(hardened?{hardened:true,input:state.input,standardGamma:42.57748,
    dcCurrentA:Number(state.dcCurrentA.toFixed(4)),
    stageMM:Number(state.stageMM.toFixed(BRIDGE.stageDigits)),
    phaseDeg:Number(state.phaseDeg.toFixed(BRIDGE.phaseDigits)),
    tuneMHz:Number(state.tuneMHz.toFixed(3)),rfCurrentMA:Number(state.rfCurrentMA.toFixed(2))}:{})};
 }

 function pick(id) { active(); held = hardened && id === 'carriage'; }
 function move(delta) {
  active();
  if (!held) return;
  const position = clamp(state.stageMM + delta[2], BRIDGE.stageMinMM, BRIDGE.stageMaxMM);
  state.stageMM = position;
  cells = stageCells(residual, position,gradient);
  refresh();
 }
 function release() { active(); held = false; }

 function answer(action) {
  active();
  keys(action, ['action', 'gamma'], 'answer');
  if (action.action !== undefined && action.action !== 'answer')
   throw Error('Invalid answer action');
  const gamma = number(action.gamma, 0, MAX, 'gamma');
  const success = model.accepts(gamma);
  state.result = {success, submitted: {gamma}, unit: 'MHz/T'};
  state.phase = success ? 'success' : 'failed';
  return structuredClone(state.result);
 }

 function destroy() {
  destroyed = true;
 }

 refresh();
 // action_index and clicks are maintained by shared/bench-task.js.
 return {state, turn, press, advance, read, answer, pick, move, release, destroy};
}
