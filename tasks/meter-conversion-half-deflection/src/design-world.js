import {common, keys, number} from '../shared/validate.js';
import {D, DESIGNS} from './design-geometry.js';
import {clamp, quantize, randomSource, conversionResistance, within} from './physics.js';
import {contactRoute, travel, solveDesignCircuit, movementStep, standardStep} from './design-physics.js';

export function createDesignWorld(config) {
  const seed = common(config, 'meter-conversion');
  const instrument = keys(config.instrument, ['design'], 'instrument');
  const design = instrument.design, apparatus = DESIGNS[design];
  if (!Object.hasOwn(DESIGNS, design)) throw Error('Invalid design');
  const variant = apparatus.variant;
  const initial = keys(config.initial ?? {}, ['drive', 'power', 'route', 'resistanceOhm'], 'initial');
  const drive = number(initial.drive ?? 0, 0, D.driveMax, 'initial.drive');
  const resistanceOhm = quantize(number(initial.resistanceOhm ?? 500, 0, apparatus.resistanceMax,
    'initial.resistanceOhm'), D.resistanceStep);
  const power = initial.power ?? false;
  if (typeof power !== 'boolean') throw Error('Invalid initial.power');
  const initialRoute = initial.route ?? 'direct';
  if (!apparatus.modes.includes(initialRoute)) throw Error('Invalid initial.route');
  const index = apparatus.modes.indexOf(initialRoute);

  // Specimen and source calibration stay closure-private. DRIVE is an uncalibrated
  // rheostat setting, NOT an extra voltmeter from which to infer the coil's U/I.
  const random = randomSource(seed);
  const Rg = Math.round((150 + 700 * random()) * 10) / 10;
  const IgUA = Math.round((50 + 150 * random()) * 10) / 10;
  const sourceSpanV = D.nominalSpanV * (.94 + .12 * random());
  const requiredRx = conversionResistance(variant, Rg, IgUA);
  let destroyed = false;
  const state = {
    design, variant, phase: 'active', action_index: 0, clicks: [], result: null,
    t: 0, drive, power, resistanceOhm, route: initialRoute,
    selectorPosition: index * D.contactSpacing, selectorIndex: index,
    fraction: 0, velocity: 0, currentUA: 0, voltageV: 0,
    zeroAdjust:0,mechanicalZero:design==='half-deflection'?.11:0,springCubic:design==='half-deflection'?.52:0,
    winding: {},
  };
  function shafts() {
    state.winding = {drive: state.drive / D.drivePitch, driveFine: state.drive / D.fineDrivePitch,
      resistance: state.resistanceOhm / apparatus.resistancePitch,
      resistanceFine: state.resistanceOhm / D.fineResistancePitch};
  }
  shafts();
  function live() { if (destroyed) throw Error('World destroyed'); }
  function active() { live(); if (state.phase !== 'active') throw Error('Session ended'); }

  function turn(id, turns) {
    active();
    if(id==='zero'&&design==='half-deflection'){number(turns,-20,20,'turns');state.zeroAdjust=clamp(state.zeroAdjust+turns*.02,-.2,.2);return true;}
    if (!['drive', 'driveFine', 'resistance', 'resistanceFine'].includes(id)) return false;
    number(turns, -20, 20, 'turns');
    if (id === 'drive' || id === 'driveFine') {
      const pitch = id === 'drive' ? D.drivePitch : D.fineDrivePitch;
      state.drive = clamp(state.drive + turns * pitch, 0, D.driveMax);
    } else {
      const pitch = id === 'resistance' ? apparatus.resistancePitch : D.fineResistancePitch;
      state.resistanceOhm = quantize(clamp(state.resistanceOhm + turns * pitch, 0,
        apparatus.resistanceMax), D.resistanceStep);
    }
    shafts();
    return true;
  }
  function press(id) {
    active();
    if (id === 'power') state.power = !state.power;
    else if (id === 'route') {
      if (Math.abs(state.selectorPosition - state.selectorIndex * D.contactSpacing) > 1e-9) return false;
      state.selectorIndex = (state.selectorIndex + 1) % apparatus.modes.length;
    } else return false;
    return true;
  }

  function advance(seconds) {
    active(); number(seconds, 0, 2, 'seconds');
    let remaining = seconds;
    while (remaining > 1e-12) {
      let dt = Math.min(remaining, D.integrationStep);
      // Split exactly at contact edges and the destination detent. Thus both
      // mechanics and standards experience the actual break-before-make interval.
      const target = state.selectorIndex * D.contactSpacing;
      const direction = Math.sign(target - state.selectorPosition);
      if (direction) {
        const reach = D.padRadius + D.shoeRadius;
        const edges = [target, ...apparatus.modes.flatMap((_, i) =>
          [i * D.contactSpacing - reach, i * D.contactSpacing + reach])];
        for (const edge of edges) {
          const distance = (edge - state.selectorPosition) * direction;
          if (distance > 1e-8) dt = Math.min(dt, distance / D.selectorSpeed);
        }
      }
      const middle = travel(state.selectorPosition, state.selectorIndex, dt / 2);
      const route = contactRoute(design, middle);
      const emf = state.power ? sourceSpanV * state.drive / D.driveMax : 0;
      const dc = solveDesignCircuit(design, route, emf, state.resistanceOhm, Rg);
      const motion = movementStep(state.fraction, state.velocity, dc.coilA * 1e6 / IgUA, dt, state.springCubic, state.mechanicalZero+state.zeroAdjust);
      state.fraction = motion.fraction; state.velocity = motion.velocity;
      state.currentUA = standardStep(state.currentUA, dc.totalA * 1e6, dt);
      state.voltageV = standardStep(state.voltageV,
        variant === 'voltmeter' && route === 'converted' ? dc.loadV : 0, dt);
      state.selectorPosition = travel(state.selectorPosition, state.selectorIndex, dt);
      state.route = contactRoute(design, state.selectorPosition);
      remaining -= dt;
    }
    state.t += seconds;
  }

  function read() {
    live();
    return {design, variant, t: state.t, power: state.power, route: state.route,
      requestedRoute: apparatus.modes[state.selectorIndex], drive: quantize(state.drive, .001),
      resistanceOhm: state.resistanceOhm, fraction: state.fraction,
      currentUA: state.currentUA > 1999.95 ? null : quantize(state.currentUA, D.currentStepUA),
      // The voltage standard's two leads are transferred to the complete converted
      // instrument only. It is physically isolated in G and R-ONLY positions.
      voltageV: variant === 'voltmeter' && state.route === 'converted'
        ? quantize(state.voltageV, D.voltageStepV) : null};
  }
  function answer(action) {
    active(); keys(action, ['action', 'Rg', 'Ig', 'Rx'], 'answer');
    if (action.action !== undefined && action.action !== 'answer') throw Error('Invalid answer action');
    const submitted = {Rg: number(action.Rg, 0, Number.MAX_VALUE, 'Rg (ohm)'),
      Ig: number(action.Ig, 0, Number.MAX_VALUE, 'Ig (microamp)'),
      Rx: number(action.Rx, 0, Number.MAX_VALUE, 'Rx (ohm)')};
    const checks = {
      Rg: within(submitted.Rg, Rg, 7, .04), Ig: within(submitted.Ig, IgUA, 2, .04),
      Rx: within(submitted.Rx, requiredRx, 1, .05), route: state.route === 'converted',
      resistance: within(state.resistanceOhm, requiredRx, 1, .05),
    };
    const success = Object.values(checks).every(Boolean);
    state.result = {success, submitted, checks}; state.phase = success ? 'success' : 'failed';
    return structuredClone(state.result);
  }
  return {state, turn, press, advance, read, answer, destroy() { destroyed = true; }};
}
