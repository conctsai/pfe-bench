import {common, keys, number} from '../shared/validate.js';
import {clamp, makeThermalModel, thermalState, advanceThermal, storedEnergyJ,
 targetTemperatureC, heaterPowerW, expandedLengthMm, quantize} from './physics.js';
import {OPT, opticalLayout, opticalGeometry} from './optical-geometry.js';
import {leverContact, reflectedSpot} from './optical-physics.js';

export function createOpticalWorld(config) {
 const seed = common(config, 'thermal-expansion');
 keys(config.instrument, ['variant'], 'instrument');
 if (config.instrument.variant !== 'optical-lever') throw Error('Invalid optical instrument');
 const initial = keys(config.initial ?? {},
  ['power','target01','distanceMm','furnaceC','rodC','thermometerC'], 'initial');
 let randomState = seed >>> 0;
 function random() {
  randomState = (randomState + 0x6D2B79F5) >>> 0;
  let t = randomState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
 }
 // Specimen property stays in this closure; neither read nor audit reveals it.
 const alphaMicroPerK = 16 + 3 * random();
 const L0mm = 430 + Math.floor(91 * random());
 const referenceC = 19 + Math.floor(7 * random());
 const baselineMm = 30 + Math.floor(16 * random());
 const defaultDistanceMm = 900 + 10 * Math.floor(21 * random());
 const defaultTarget = .25 + .25 * random();
 const heatCapacity = 3.2e6 + .4e6 * random();
 const control = {
  power: initial.power === undefined ? false : initial.power,
  target01: initial.target01 === undefined ? defaultTarget : number(initial.target01, 0, 1, 'target'),
  distanceMm: initial.distanceMm === undefined ? defaultDistanceMm
   : number(initial.distanceMm, OPT.distanceMinMm, OPT.distanceMaxMm, 'distance'),
 };
 if (typeof control.power !== 'boolean') throw Error('Invalid power');
 function initialC(name, fallback) {
  return initial[name] === undefined ? fallback : number(initial[name], referenceC, 85, name);
 }
 const initialRodC = initialC('rodC', referenceC);
 const model = makeThermalModel({ambientC: referenceC, L0mm, radiusMm: OPT.rodRadiusMm,
  volumetricHeatCapacityJPerM3K: heatCapacity});
 let thermal = thermalState({bathC: initialC('furnaceC', referenceC),
  rodC: initialRodC, thermometerC: initialC('thermometerC', initialRodC)});
 const initialEnergyJ = storedEnergyJ(model, thermal);
 const p = opticalLayout(L0mm, baselineMm, control.distanceMm);
 const state = {
  task: 'thermal-expansion', instrument: {variant: 'optical-lever'}, variant: 'optical-lever',
  phase: 'active', time: 0, action_index: 0, clicks: [], result: null,
  controls: null, sample: null, contact: null, readout: null, geometry: null,
  calibration: {baselineMm, footSeparationMm: OPT.footSeparationMm},
  engraving: {
   length: `L₀ ${L0mm.toFixed(1)} mm`, reference: `T₀ ${referenceC.toFixed(1)} °C`,
   baseline: `b ${baselineMm.toFixed(1)} mm`, distance: 'D / mm',
   targetTicks: Array.from({length: 6}, (_, i) => ({position01: i / 5,
    temperatureC: Math.round(referenceC + (85 - referenceC) * i / 5)})),
  },
 };
 let contact, ray, destroyed = false;
 function active() {
  if (destroyed) throw Error('World destroyed');
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function synchronize() {
  const actualLengthMm = expandedLengthMm(L0mm, alphaMicroPerK, thermal.rodC, referenceC);
  const rodTopZ = OPT.anchorZ + actualLengthMm;
  contact = leverContact({rodTopZ, pivotZ: p.pivotZ, baselineMm, rodX: -baselineMm,
   capRadiusMm: OPT.capRadiusMm, minLiftMm: OPT.minLiftMm, maxLiftMm: OPT.maxLiftMm,
   weightN: OPT.leverWeightN});
  ray = reflectedSpot(contact.thetaRad, control.distanceMm);
  if (!contact.contact || contact.gapMm > 1e-9) throw Error('Unexpected loss of third-foot contact');
  if (ray.scaleMm < OPT.scaleMinMm || ray.scaleMm > OPT.scaleMaxMm)
   throw Error('Optical ruler out of range');
  for (const t of [thermal.bathC, thermal.rodC, thermal.thermometerC])
   if (t < referenceC - 1e-7 || t > 85 + 1e-7) throw Error('Thermal state escaped bounds');
  state.controls = {...control,
   targetAngleRad: 2 * Math.PI * OPT.targetTravelTurns * (control.target01 - .5),
   distanceAngleRad: 2 * Math.PI * (control.distanceMm - OPT.distanceMinMm) / OPT.distancePerTurnMm};
  state.sample = {referenceLengthMm: L0mm, referenceTemperatureC: referenceC,
   actualLengthMm, anchor: [p.rodX, OPT.mirrorY, OPT.anchorZ],
   end: [p.rodX, OPT.mirrorY, rodTopZ], radiusMm: OPT.rodRadiusMm};
  state.contact = {...contact};
  state.readout = {
   // A physical spot, not a numeric displacement display.
   scale: {spotMm: ray.scaleMm, minMm: OPT.scaleMinMm, maxMm: OPT.scaleMaxMm,
    minorDivisionMm: OPT.scaleMinorMm, unit: 'mm'},
   thermometer: {digitalText: quantize(thermal.thermometerC, .1).toFixed(1), unit: '°C'},
   heaterOn: heaterPowerW(model, thermal, control) > .1,
  };
  state.geometry = opticalGeometry(L0mm, baselineMm, control.distanceMm, actualLengthMm, contact);
 }
 function turn(id, turns) {
  active(); number(turns, -1000, 1000, 'turn amount');
  if (id === 'target') control.target01 = clamp(control.target01 + turns / OPT.targetTravelTurns, 0, 1);
  else if (id === 'distance') control.distanceMm = clamp(control.distanceMm + turns * OPT.distancePerTurnMm,
   OPT.distanceMinMm, OPT.distanceMaxMm);
  else return false;
  synchronize(); return true;
 }
 function press(id) {
  active();
  if (id !== 'power') return false;
  control.power = !control.power;
  synchronize(); return true;
 }
 function advance(seconds) {
  active(); number(seconds, 0, 600, 'wait time');
  thermal = advanceThermal(model, thermal, control, seconds);
  state.time += seconds;
  synchronize(); return true;
 }
 // Runner-only transcription of visible marks. Resolution matches the ruler
 // (1 mm divisions, interpolation to 0.2 mm), rail and temperature display.
 function read() {
  if (destroyed) throw Error('World destroyed');
  return {L0mm, referenceC, baselineMm,
   distanceMm: quantize(control.distanceMm, OPT.distanceReadMm),
   scaleMm: quantize(ray.scaleMm, OPT.scaleReadMm),
   temperatureC: Number(state.readout.thermometer.digitalText)};
 }
 function answer(a) {
  active(); keys(a, ['action','alpha'], 'answer');
  if (a.action !== undefined && a.action !== 'answer') throw Error('Invalid answer action');
  const submitted = number(a.alpha, -1e6, 1e6, 'alpha answer');
  // Identical acceptance rule to the released variants, NOT widened.
  const correct = Math.abs(submitted - alphaMicroPerK) <= Math.max(.8, .05 * alphaMicroPerK);
  state.result = {submittedAlpha: submitted, unit: '10^-6/K', correct};
  state.phase = correct ? 'success' : 'failed';
  return {correct};
 }
 function audit() {
  if (destroyed) throw Error('World destroyed');
  const energyJ = storedEnergyJ(model, thermal);
  return {elapsedSeconds: state.time, furnaceC: thermal.bathC, rodC: thermal.rodC,
   thermometerC: thermal.thermometerC, targetC: targetTemperatureC(model, control),
   heaterW: heaterPowerW(model, thermal, control), storedEnergyJ: energyJ,
   electricalJ: thermal.electricalJ, ambientJ: thermal.ambientJ,
   energyResidualJ: energyJ - initialEnergyJ - thermal.electricalJ + thermal.ambientJ,
   contact: {...contact}, reflectedDirection: [...ray.direction],
   fixtureTemperatureC: referenceC, fixtureDatumShiftMm: 0};
 }
 function fixedAction() {active(); return false;}
 synchronize();
 return {state, turn, press, advance, read, answer, audit,
  pick: fixedAction, move: fixedAction, rotate: fixedAction, release: fixedAction,
  destroy() {destroyed = true;}};
}
