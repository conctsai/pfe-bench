import {common, keys, number, integer} from '../shared/validate.js';
import {clamp, makeThermalModel, thermalState, advanceThermal, storedEnergyJ,
 targetTemperatureC, heaterPowerW, expandedLengthMm, quantize} from './physics.js';
import {OPT, opticalLayout, opticalGeometry} from './optical-geometry.js';
import {leverContact, reflectedSpot} from './optical-physics.js';
import {makeArrayModel,arrayState,arrayHeaterW} from './optical-array-physics.js';
import {ARRAY_GEOMETRY,channelAngle,channelFromAngle,detentedAngle} from './optical-array-geometry.js';
import {makeSupportedArrayModel,supportedArrayState,advanceSupportedArray,supportedArrayEnergy,supportedDiagnostics} from './optical-support-thermal.js';
import {supportedOpticalGeometry} from './optical-support-geometry.js';
import {METROLOGY,intersectReceiver,footRuleGeometry} from './optical-metrology.js';

export function createOpticalWorld(config) {
 const seed = common(config, 'thermal-expansion');
 keys(config.instrument, ['variant','thermalMode'], 'instrument');
 if (config.instrument.variant !== 'optical-lever') throw Error('Invalid optical instrument');
 const isArray=config.instrument.thermalMode==='end-sink-array';
 if ('thermalMode' in config.instrument && !isArray) throw Error('Invalid optical thermal mode');
 const initial = keys(config.initial ?? {},
  ['power','target01','distanceMm','furnaceC','rodC','thermometerC',
   ...(isArray?['sinkC','temperatureChannel']:[])], 'initial');
 let randomState = seed >>> 0;
 function random() {
  randomState = (randomState + 0x6D2B79F5) >>> 0;
  let t = randomState;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
 }
 // Exactly the original seven draws, in the original order, in all modes.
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
 if (isArray) {
  control.selectorAngleRad=channelAngle(initial.temperatureChannel===undefined?3
   :integer(initial.temperatureChannel,0,6,'temperature channel'));
  control.receiverPitchDeg=METROLOGY.pitchDefaultDeg;
 }
 function initialC(name, fallback) {
  return initial[name] === undefined ? fallback : number(initial[name], referenceC, 85, name);
 }
 const initialRodC = initialC('rodC', referenceC);
 const baseModel = (isArray?makeArrayModel:makeThermalModel)({ambientC: referenceC, L0mm, radiusMm: OPT.rodRadiusMm,
  volumetricHeatCapacityJPerM3K: heatCapacity});
 const model=isArray?makeSupportedArrayModel(baseModel,baselineMm):baseModel;
 if(isArray)model.personalCurvature=.075; // local d(alpha)/dT, in microstrain/K^2; not a display parameter
 const temperatures={bathC:initialC('furnaceC',referenceC),rodC:initialRodC,
  thermometerC:initialC('thermometerC',initialRodC)};
 let thermal = isArray?supportedArrayState(model,arrayState(model,{...temperatures,sinkC:initialC('sinkC',referenceC)}))
  :thermalState(temperatures);
 const energy=()=>isArray?supportedArrayEnergy(model,thermal):storedEnergyJ(model,thermal);
 const initialEnergyJ = energy();
 const p = opticalLayout(L0mm, baselineMm, control.distanceMm);
 const state = {
  task: 'thermal-expansion', instrument: {variant: 'optical-lever',...(isArray?{thermalMode:'end-sink-array'}:{})}, variant: 'optical-lever',
  phase: 'active', time: 0, action_index: 0, clicks: [], result: null,
  controls: null, sample: null, contact: null, readout: null, geometry: null,
  calibration: {baselineMm, footSeparationMm: isArray?ARRAY_GEOMETRY.rearFootSeparationMm:OPT.footSeparationMm},
  engraving: {
   length: `L₀ ${L0mm.toFixed(1)} mm`, reference: `T₀ ${referenceC.toFixed(1)} °C`,
   ...(isArray?{tripod:'A · B · C / mm'}:{baseline:`b ${baselineMm.toFixed(1)} mm`}), distance: 'D / mm',
   targetTicks: Array.from({length: 6}, (_, i) => ({position01: i / 5,
    temperatureC: Math.round(referenceC + (85 - referenceC) * i / 5)})),
   ...(isArray?{channels:model.sensorPositionsMm.map((x,i)=>({channelText:String(i+1),xText:String(x)}))}:{}),
  },
 };
 let contact, ray, dynamicSupport, destroyed = false;
 function active() {
  if (destroyed) throw Error('World destroyed');
  if (state.phase !== 'active') throw Error('Session ended');
 }
 function synchronize() {
  if(isArray)dynamicSupport=supportedOpticalGeometry(model,thermal,alphaMicroPerK,baselineMm,control.distanceMm);
  const actualLengthMm = isArray?dynamicSupport.geometry.rod.length
   :expandedLengthMm(L0mm, alphaMicroPerK, thermal.rodC, referenceC);
  const rodTopZ = isArray?dynamicSupport.geometry.end[2]:OPT.anchorZ+actualLengthMm;
  contact = isArray?dynamicSupport.contact:leverContact({rodTopZ, pivotZ: p.pivotZ, baselineMm, rodX: -baselineMm,
   capRadiusMm: OPT.capRadiusMm, minLiftMm: OPT.minLiftMm, maxLiftMm: OPT.maxLiftMm,
   weightN: OPT.leverWeightN});
  // The recessed emitter lies on the identical fixed incident line used by
  // the support model. A longitudinal source shift leaves its mirror-plane
  // intersection/reflection unchanged; it makes the clear bore path explicit.
  const emitted=isArray?{...dynamicSupport.ray,source:dynamicSupport.ray.source.map((v,i)=>v+(i===0?METROLOGY.laserSetbackMm:0))}:null;
  ray = isArray?intersectReceiver(emitted,dynamicSupport.geometry.screen.centre,control.receiverPitchDeg)
   :reflectedSpot(contact.thetaRad, control.distanceMm);
  if(isArray) {
   dynamicSupport.geometry.ray=ray;
   dynamicSupport.geometry.screen={...dynamicSupport.geometry.screen,pitchDeg:control.receiverPitchDeg,basis:ray.receiverBasis};
   dynamicSupport.geometry.footRules=footRuleGeometry(baselineMm,state.calibration.footSeparationMm);
  }
  if (!contact.contact || contact.gapMm > 1e-9) throw Error('Unexpected loss of third-foot contact');
  if (ray.scaleMm < OPT.scaleMinMm || ray.scaleMm > OPT.scaleMaxMm)
   throw Error('Optical ruler out of range');
  const allC=isArray?Array.from(thermal.T)
   :[thermal.bathC,thermal.rodC,thermal.thermometerC];
  for (const t of allC)
   if (t < referenceC - 1e-7 || t > 85 + 1e-7) throw Error('Thermal state escaped bounds');
  const channel=isArray?channelFromAngle(control.selectorAngleRad):null;
  state.controls = {...control,
   targetAngleRad: 2 * Math.PI * OPT.targetTravelTurns * (control.target01 - .5),
   distanceAngleRad: 2 * Math.PI * (control.distanceMm - OPT.distanceMinMm) / OPT.distancePerTurnMm,
   ...(isArray?{temperatureChannel:channel}:{})};
  state.sample = {referenceLengthMm: L0mm, referenceTemperatureC: referenceC,
   actualLengthMm, anchor: isArray?[...dynamicSupport.geometry.anchor]:[p.rodX, OPT.mirrorY, OPT.anchorZ],
   end: isArray?[...dynamicSupport.geometry.end]:[p.rodX, OPT.mirrorY, rodTopZ], radiusMm: OPT.rodRadiusMm};
  state.contact = {...contact};
  state.readout = {
   // A physical spot, not a numeric displacement display.
   scale: {spotMm: ray.scaleMm, minMm: OPT.scaleMinMm, maxMm: OPT.scaleMaxMm,
    minorDivisionMm: OPT.scaleMinorMm, unit: 'mm'},
   thermometer: {digitalText: quantize(isArray?thermal.probes[channel]:thermal.thermometerC,.1).toFixed(1),unit:'°C',
    ...(isArray?{channelText:String(channel+1)}:{})},
   heaterOn: (isArray?arrayHeaterW(model,thermal,control):heaterPowerW(model, thermal, control)) > .1,
  };
  state.geometry = isArray?dynamicSupport.geometry:opticalGeometry(L0mm, baselineMm, control.distanceMm, actualLengthMm, contact,state.calibration.footSeparationMm);
 }
 function turn(id, turns) {
  active(); number(turns, -1000, 1000, 'turn amount');
  if (id === 'target') control.target01 = clamp(control.target01 + turns / OPT.targetTravelTurns, 0, 1);
  else if (id === 'distance') control.distanceMm = clamp(control.distanceMm + turns * OPT.distancePerTurnMm,
   OPT.distanceMinMm, OPT.distanceMaxMm);
  else if (isArray && id==='temperatureSelector')control.selectorAngleRad=detentedAngle(control.selectorAngleRad,turns);
  else if (isArray && id==='receiverPitch')control.receiverPitchDeg=clamp(control.receiverPitchDeg+turns*METROLOGY.pitchPerTurnDeg,
   METROLOGY.pitchMinDeg,METROLOGY.pitchMaxDeg);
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
  thermal = isArray?advanceSupportedArray(model,thermal,control,seconds):advanceThermal(model, thermal, control, seconds);
  state.time += seconds;
  synchronize(); return true;
 }
 // Runner-only transcription of visible marks. Resolution matches the ruler,
 // rail and selected native display. The array positions come from exactly
 // the neutral x/mm engraving rendered on the selector, not source-only data.
 function read() {
  if (destroyed) throw Error('World destroyed');
  return {L0mm, referenceC,
   ...(isArray?{footSidesMm:Object.fromEntries(state.geometry.footRules.map(r=>[r.id+'mm',quantize(r.lengthMm,METROLOGY.footRuleReadMm)])),
    receiverPitchDeg:quantize(control.receiverPitchDeg,METROLOGY.pitchReadDeg)}:{baselineMm}),
   distanceMm: quantize(control.distanceMm, OPT.distanceReadMm),
   scaleMm: quantize(ray.scaleMm, OPT.scaleReadMm),
   temperatureC: Number(state.readout.thermometer.digitalText),
   ...(isArray?{temperatureChannel:Number(state.readout.thermometer.channelText)-1,
    channelPositionsMm:state.engraving.channels.map(mark=>Number(mark.xText))}:{}),
  };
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
  const energyJ = energy();
  if(isArray)return {...supportedDiagnostics(model,thermal),supportMotion:dynamicSupport.diagnostics,elapsedSeconds:state.time,
   targetC:referenceC+control.target01*(85-referenceC),heaterW:arrayHeaterW(model,thermal,control),
   energyResidualJ:energyJ-initialEnergyJ-thermal.electricalJ+thermal.ambientJ,
   contact:{...contact},reflectedDirection:[...ray.direction],
   axialConstraints:['original fixed anchor'],freeEndForceN:contact.forceN};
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
