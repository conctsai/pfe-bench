import {common, keys, number} from '../shared/validate.js';
import {G} from './geometry.js';
import {OPTICS, SPECTRUM, clamp, rotationDeg, halfShade, stackFields, ternaryFlow,
 relax, integrateLight, quantize, wormPlay, photometerMV, circularAperture} from './physics.js';

export function createWorld(config) {
 const seed = common(config, 'sugar-polarimetry');
 const instrument = config.instrument === undefined ? {} : config.instrument;
 keys(instrument, ['variant', 'windowCalibration'], 'instrument');
 const variant = instrument.variant === undefined ? (seed % 2 ? 'bench' : 'module') : instrument.variant;
 if (!['bench', 'module'].includes(variant)) throw Error('Invalid instrument.variant');
 const hardened = instrument.windowCalibration ?? false;
 if (typeof hardened !== 'boolean') throw Error('Invalid windowCalibration');
 const initial = config.initial === undefined ? {} : config.initial;
 keys(initial, ['angleDeg', 'cell', 'power', 'jacketC'], 'initial');
 const jacketC = initial.jacketC === undefined ? 24 : number(initial.jacketC, 10, 50, 'initial.jacketC');
 const angleDeg = initial.angleDeg === undefined ? 0 : number(initial.angleDeg, G.angleMin, G.angleMax, 'initial.angleDeg');
 const cell = initial.cell === undefined ? 'blank' : initial.cell;
 if (!G.cells.includes(cell)) throw Error('Invalid initial.cell');
 const power = initial.power === undefined ? false : initial.power;
 if (typeof power !== 'boolean') throw Error('Invalid initial.power');
 let randomState = seed >>> 0;
 function random() {
  randomState = (randomState + 0x6d2b79f5) >>> 0;
  let x = randomState;
  x = Math.imul(x ^ (x >>> 15), x | 1);
  x ^= x + Math.imul(x ^ (x >>> 7), x | 61);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
 }
 const specimen = Object.freeze({concentrationGL: 55 + 125 * random(), zeroDeg: -2.4 + 4.8 * random()});
 const fructoseFraction=.25+.30*random();
 const windows = G.cells.map((_, i) => [
  {axisDeg: 12 + 5 * i, retardanceDeg: 15 + 2 * i},
  {axisDeg: -27 + 7 * i, retardanceDeg: 22 + 3 * i}
 ]);
 const diaphragms = G.cells.map((_, i) => [
  {axisDeg:43+i, thicknessMM:G.stackThicknessMM[0]},
  {axisDeg:-23+2*i, thicknessMM:G.stackThicknessMM[1]}
 ]);
 const electronics = [0, 1].map(i => ({
  offset: (i ? -1 : 1) * (0.8 + random()),
  gain: 2.5 + 1.8 * random(), quadratic: 0.035 + 0.035 * random()
 }));
 const slack = 0.14 + 0.08 * random();
 const L = G.layouts[variant], selected = G.cells.indexOf(cell);
 const native = [0, 100, specimen.concentrationGL];
 const solutionLengthDM=(L.lengthMM-(hardened?G.stackThicknessMM.reduce((s,t)=>s+t,0):0))/100;
 const volumeML = Math.PI * 8.9 ** 2 * solutionLengthDM / 10;
 const nativeComposition=native.map((c,i)=>i===2?
  [c*(1-fructoseFraction),c*fructoseFraction]:[c,0]);
 const fluids = nativeComposition.map((c, i) => ({volumes:Array.from({length:3},()=>[...c]),
  inlet:[...c], mixer:[...c],
  temperaturesC:Array(3).fill(hardened ? [18,27,39][i] : 20)}));
 const state = {
  phase: 'active', action_index: 0, clicks: [], result: null,
  variant, power, cell, angleDeg, t: 0, hardened, fillMode: 5, jacketC,
  temperatureC: fluids[selected].temperaturesC[1], pump: false, detectorMode: 1,
  blendOpening:0.43, compositionOpening:.5, spectrumMode:0,
  waterFlowMLS:0, stockFlowMLS:0, fructoseFlowMLS:0,
  carriageIndex: selected, shaftDeg: angleDeg,
  winding: {coarse: angleDeg / G.coarseDegPerTurn, fine: angleDeg / G.fineDegPerTurn}
 };
 let lamp = 0, detectorLeft = 0, detectorRight = 0, settledFor = 0;
 let spectralLamps = SPECTRUM.map(()=>0);
 let spectralLeft = SPECTRUM.map(()=>0), spectralRight = SPECTRUM.map(()=>0);
 let worm = angleDeg, noise = [0, 0], adcTick = 0, destroyed = false;
 const alive = () => { if (destroyed) throw Error('World destroyed'); };
 const active = () => { alive(); if (state.phase !== 'active') throw Error('Session ended'); };
 function turn(id, turns) {
  active(); number(turns, -20, 20, 'turns');
  if (id === 'fill' && hardened) {
   state.fillMode = Math.round(clamp(state.fillMode + turns, 0, 6));
   settledFor = 0; return true;
  }
  if (id === 'blend' && hardened) {
   state.blendOpening=clamp(state.blendOpening+G.blendDegPerTurn*turns,0,1);
   settledFor=0;return true;
  }
  if(id==='composition'&&hardened) {
   state.compositionOpening=clamp(state.compositionOpening+G.blendDegPerTurn*turns,0,1);
   settledFor=0;return true;
  }
  if(id==='spectrum'&&hardened) {
   state.spectrumMode=Math.round(clamp(state.spectrumMode+turns,0,3));
   settledFor=0;return true;
  }
  if (id === 'detector' && hardened) {
   state.detectorMode = Math.round(clamp(state.detectorMode + turns, 0, 4));
   settledFor = 0; return true;
  }
  if (id === 'temperature' && hardened) {
   state.jacketC = clamp(state.jacketC + 2 * turns, 10, 50);
   settledFor = 0; return true;
  }
  if (!['coarse', 'fine'].includes(id)) return false;
  const pitch = id === 'coarse' ? G.coarseDegPerTurn : G.fineDegPerTurn;
  const next = clamp(state.angleDeg + turns * pitch, G.angleMin, G.angleMax);
  if (next !== state.angleDeg) settledFor = 0;
  worm = hardened ? wormPlay(worm, next, slack) : next;
  state.angleDeg = next;
  state.winding.coarse = next / G.coarseDegPerTurn;
  state.winding.fine = next / G.fineDegPerTurn;
  if (!hardened) state.shaftDeg = next;
  return true;
 }
 function press(id) {
  active();
  if (id === 'power') state.power = !state.power;
  else if (id === 'pump' && hardened) state.pump = !state.pump;
  else if (G.cells.includes(id)) {
   state.cell = id;
   if (!hardened) state.carriageIndex = G.cells.indexOf(id);
  } else return false;
  settledFor = 0; return true;
 }
 function advance(seconds) {
  active(); number(seconds, 0, 120, 'seconds');
  const k = G.cells.indexOf(state.cell), lampTarget = state.power ? 1 : 0;
  if (!hardened) {
   const transmission = halfShade(state.angleDeg, specimen.zeroDeg, rotationDeg(native[k], L.lengthDM));
   detectorLeft = integrateLight(detectorLeft, transmission.left, lamp, lampTarget, seconds);
   detectorRight = integrateLight(detectorRight, transmission.right, lamp, lampTarget, seconds);
   lamp = relax(lamp, lampTarget, seconds, OPTICS.lampTauS);
  } else {
   // Advection through feed dead volumes and three optical volumes is coupled
   // to jacket heat exchange, actual shaft motion and aperture clipping.
   const steps = Math.max(1, Math.ceil(seconds / 0.025)), dt = seconds / steps;
   for (let i = 0; i < steps; i++) {
    state.carriageIndex += clamp(k - state.carriageIndex, -0.75 * dt, 0.75 * dt);
    state.shaftDeg = relax(state.shaftDeg, worm + 0.035 * Math.sin(worm * Math.PI / 10), dt, 0.08);
    const seated = Math.abs(k - state.carriageIndex) < 0.001;
    const flowing=state.pump&&seated;
    const branches=ternaryFlow(state.blendOpening,state.compositionOpening);
    const blending=flowing&&state.fillMode===6;
    const water=blending?branches.water:0,stock=blending?branches.sucrose:0;
    const fructose=blending?branches.fructose:0;
    const q=flowing?(state.fillMode===6?water+stock+fructose:4):0;
    state.waterFlowMLS=relax(state.waterFlowMLS,water,dt,.9);
    state.stockFlowMLS=relax(state.stockFlowMLS,stock,dt,1.1);
    state.fructoseFlowMLS=relax(state.fructoseFlowMLS,fructose,dt,1.3);
    const total=branches.water+branches.sucrose+branches.fructose;
    const feed=state.fillMode===5?nativeComposition[k]:state.fillMode===6?
     [G.stockGL*branches.sucrose/total,G.stockGL*branches.fructose/total]:
     [G.fillGL[state.fillMode],0];
    const mix=(a,b,time,tau)=>a.map((v,j)=>relax(v,b[j],time,tau));
    const fluid=fluids[k],mixed=mix(fluid.mixer,feed,q*dt/2,6);
    const inlet=mix(fluid.inlet,mixed,q*dt/2,2);
    // Midpoint advection through the mixer, tubing and each diaphragm port.
    const midpoint=fluid.volumes.map((c,j)=>mix(c,j?fluid.volumes[j-1]:inlet,
     q*dt/2,volumeML*G.stackFractions[j]));
    fluid.volumes=fluid.volumes.map((c,j)=>mix(c,j?midpoint[j-1]:inlet,
     q*dt,volumeML*G.stackFractions[j]));
    fluid.inlet=mix(fluid.inlet,mixed,q*dt,2);
    fluid.mixer=mix(fluid.mixer,feed,q*dt,6);
    for (let j = 0; j < fluids.length; j++) {
     const f=fluids[j],old=[...f.temperaturesC];
     f.temperaturesC=old.map((t,z)=>{
      const flow=j===k?q/(volumeML*G.stackFractions[z]):0,exchange=1/[11,27,19][z];
      const coupling=.018,upstream=z?old[z-1]:18;
      const neighbor=old[(z+1)%3],rate=flow+exchange+coupling;
      const equilibrium=(exchange*state.jacketC+flow*upstream+coupling*neighbor)/rate;
      return relax(t,equilibrium,dt,1/rate);
     });
    }
    let left = SPECTRUM.map(()=>0), right = SPECTRUM.map(()=>0);
    for (let j = 0; j < fluids.length; j++) {
     const offset = variant === 'bench' ? (j - state.carriageIndex) * L.rowSpacing :
      2 * L.turretRadius * Math.sin((j - state.carriageIndex) * Math.PI / 3);
     const aperture = circularAperture(offset, G.beamRadius, G.windowRadius);
     if(aperture===0)continue;
     const transmission = stackFields(state.shaftDeg,specimen.zeroDeg,
      fluids[j].volumes,G.stackFractions,solutionLengthDM,fluids[j].temperaturesC,
      windows[j],diaphragms[j],variant==='module'?(j-state.carriageIndex)*120:0,
      SPECTRUM.map(()=>1));
     for(let n=0;n<SPECTRUM.length;n++) {
      left[n]+=aperture*transmission.spectral[n].left;
      right[n]+=aperture*transmission.spectral[n].right;
     }
    }
    const reference = [0, null, 0.01, 0.04, 0.10][state.detectorMode];
    for(let n=0;n<SPECTRUM.length;n++) {
     const s=SPECTRUM[n],target=state.power?s.power:0;
     const pass=state.spectrumMode===0||state.spectrumMode===n+1?1:0;
     spectralLeft[n]=integrateLight(spectralLeft[n],reference??left[n]*pass,spectralLamps[n],target,dt,s.tauS);
     spectralRight[n]=integrateLight(spectralRight[n],reference??right[n]*pass,spectralLamps[n],target,dt,s.tauS);
     spectralLamps[n]=relax(spectralLamps[n],target,dt,s.tauS);
    }
    detectorLeft=spectralLeft.reduce((sum,p)=>sum+p,0);
    detectorRight=spectralRight.reduce((sum,p)=>sum+p,0);
    lamp=spectralLamps.reduce((sum,p)=>sum+p,0);
    const tick = Math.floor((state.t + (i + 1) * dt + 1e-9) * 5);
    if (tick > adcTick) {
     // Finite triangular electronic noise, held by the 5 Hz ADC. Reading or
     // rendering does not consume randomness or refresh the displayed sample.
     noise = [0, 1].map(() => (random() + random() - 1) * 0.002);
     adcTick = tick;
    }
   }
  }
  state.temperatureC = fluids[k].temperaturesC[1];
  settledFor += seconds; state.t += seconds;
 }
 function read() {
  alive();
  const k = G.cells.indexOf(state.cell);
  const moving = Math.abs(k - state.carriageIndex) > 0.001;
  const status = !state.power ? 'OFF' : lamp < 0.98 ? 'WARMING' : moving ? 'MOVING' :
   settledFor < 1.6 ? 'SETTLING' : 'READY';
  const d = {
   power: state.power, status, cell: state.cell,
   angleDeg: state.power ? quantize(state.angleDeg, OPTICS.angleQuantumDeg) : null,
   leftPct: state.power ? quantize(100 * detectorLeft, OPTICS.intensityQuantumPct) : null,
   rightPct: state.power ? quantize(100 * detectorRight, OPTICS.intensityQuantumPct) : null,
   lampPct: state.power ? quantize(100 * lamp, 1) : 0,
   lengthDM: L.lengthDM, standardGL: OPTICS.standardGL, wavelengthNm: OPTICS.wavelengthNm,
   temperatureC: quantize(state.temperatureC, 0.01), jacketC: quantize(state.jacketC, 0.1),
   fillMode: state.fillMode, fillLabel: G.fillNames[state.fillMode]
  };
  if (hardened) Object.assign(d, {
   leftMV: state.power ? quantize(photometerMV(100 * detectorLeft, electronics[0]) + noise[0], 0.001) : null,
   rightMV: state.power ? quantize(photometerMV(100 * detectorRight, electronics[1]) + noise[1], 0.001) : null,
   detectorMode: state.detectorMode, detectorLabel: ['DARK', 'PHOTO', '1%', '4%', '10%'][state.detectorMode],
   pump: state.pump, flowMLS: state.pump && !moving ? quantize(state.fillMode===6?
    Object.values(ternaryFlow(state.blendOpening,state.compositionOpening)).reduce((s,q)=>s+q,0):4,0.01):0,
   waterFlowMLS:quantize(state.waterFlowMLS,0.001),
   stockFlowMLS:quantize(state.stockFlowMLS,0.001),
   fructoseFlowMLS:quantize(state.fructoseFlowMLS,0.001),
   compositionReading:quantize(state.compositionOpening*100,.1),
   spectrumMode:state.spectrumMode,
   spectrumLabel:['ALL','589.3 nm','365.0 nm','253.7 nm'][state.spectrumMode],
   blendReading:quantize(state.blendOpening*100,0.1),
   temperaturesC:fluids[k].temperaturesC.map(t=>quantize(t,0.01)),
   leftSpectralPct:spectralLeft.map(p=>quantize(100*p,0.001)),
   rightSpectralPct:spectralRight.map(p=>quantize(100*p,0.001)),
   carriageReading: quantize(state.carriageIndex * (variant === 'bench' ? L.rowSpacing : 120), 0.1)
  });
  return d;
 }
 function answer(action) {
  active(); keys(action, ['action', 'concentration'], 'answer');
  if (action.action !== 'answer') throw Error('Invalid answer.action');
  const concentration = number(action.concentration, -Number.MAX_VALUE, Number.MAX_VALUE, 'concentration');
  const correct = Math.abs(concentration - specimen.concentrationGL) <= OPTICS.concentrationToleranceGL;
  state.result = {correct, submitted: {concentration}, checks: {concentration: correct}};
  state.phase = correct ? 'success' : 'failed'; return structuredClone(state.result);
 }
 return {state, turn, press, advance, read, answer, destroy() { destroyed = true; }};
}
