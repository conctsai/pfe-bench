// thermal-expansion/world.js

import {common, keys, number} from '../shared/validate.js';
import {DIM, layout, mechanicalGeometry} from './geometry.js';
import {
  clamp,
  makeThermalModel,
  thermalState,
  advanceThermal,
  storedEnergyJ,
  targetTemperatureC,
  heaterPowerW,
  expandedLengthMm,
  probeContact,
  gaugeReading,
  quantize,
} from './physics.js';

export const TASK_ID = 'thermal-expansion';
export const ANSWER_UNIT = '10^-6/K';

/*
Config:
{
  task: "thermal-expansion",
  seed: uint32_nonzero,
  instrument: "mechanical" | "digital",
  initial?: {
    power?: boolean,
    target01?: number,             // 0..1
    zeroTurns?: number,            // -0.125..0.125
    bathC?: number,                // seeded ambient..85
    rodC?: number,                 // seeded ambient..85
    thermometerC?: number         // seeded ambient..85
  },
  execution?: {actionBudget?: integer}
}

The renderer/task wrapper receives the resulting state, never the config.
No alpha override exists in this public configuration.
*/

function seededRandom(seed) {
  let x = seed >>> 0;
  return () => {
    x = (x + 0x6D2B79F5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function boolean(value, name) {
  if (typeof value !== 'boolean') throw Error(`Invalid ${name}`);
  return value;
}

function numericText(value, places) {
  // Avoid native displays such as "-0.000".
  const rounded = Number(value.toFixed(places));
  return (Object.is(rounded, -0) ? 0 : rounded).toFixed(places);
}

export function createThermalWorld(config) {
  const seed = common(config, TASK_ID);
  const initial = keys(config.initial ?? {}, [
    'power', 'target01', 'zeroTurns',
    'bathC', 'rodC', 'thermometerC',
  ], 'initial');

  const instrument = config.instrument ?? 'mechanical';
  if (!['mechanical', 'digital'].includes(instrument)) {
    throw Error('Invalid thermal instrument');
  }

  const random = seededRandom(seed);

  // Draw all default values before applying overrides: overrides do not
  // change which specimen a seed selects.
  const alphaMicroPerK = 10 + 20 * random();
  const L0mm = 560 + Math.floor(161 * random());
  const referenceC = 19 + Math.floor(7 * random());
  const nativeOffsetMm = 0.12 + 0.12 * random();
  const volumetricHeatCapacity = 2.4e6 + 1.4e6 * random();
  const defaultTarget = 0.20 + 0.35 * random();
  const defaultZero = -0.01 + 0.02 * random();

  const control = {
    power: initial.power === undefined
      ? false : boolean(initial.power, 'initial power'),
    target01: initial.target01 === undefined
      ? defaultTarget
      : number(initial.target01, 0, 1, 'initial target'),
    zeroTurns: initial.zeroTurns === undefined
      ? defaultZero
      : number(
          initial.zeroTurns,
          DIM.zeroMinTurns,
          DIM.zeroMaxTurns,
          'initial zero bezel',
        ),
  };

  function initialTemperature(name, fallback) {
    return initial[name] === undefined
      ? fallback
      : number(initial[name], referenceC, 85, `initial ${name}`);
  }

  const initialRodC = initialTemperature('rodC', referenceC);
  const model = makeThermalModel({
    ambientC: referenceC,
    L0mm,
    radiusMm: DIM.rodRadius,
    volumetricHeatCapacityJPerM3K: volumetricHeatCapacity,
  });

  let thermal = thermalState({
    bathC: initialTemperature('bathC', referenceC),
    rodC: initialRodC,
    thermometerC: initialTemperature('thermometerC', initialRodC),
  });

  const initialEnergyJ = storedEnergyJ(model, thermal);
  const positions = layout(L0mm);

  // These endpoint guarantees are independent of the particular seed.
  const greatestExpansionMm =
    720 * 30e-6 * (85 - 19);
  if (DIM.probePreload + greatestExpansionMm >= DIM.probeStroke) {
    throw Error('Apparatus design does not cover specimen range');
  }

  const s = {
    task: TASK_ID,
    instrument,
    phase: 'active',
    time: 0,

    // Maintained by the task wrapper, not by individual world methods.
    action_index: 0,
    clicks: [],

    controls: null,
    sample: null,
    probe: null,
    readout: null,
    engraving: null,
    geometry: [],
    result: null,
  };

  let currentContact;
  let currentGauge;
  let destroyed = false;

  function active() {
    if (destroyed) throw Error('World destroyed');
    if (s.phase !== 'active') throw Error('Session ended');
  }

  function synchronize() {
    const actualLengthMm = expandedLengthMm(
      L0mm, alphaMicroPerK, thermal.rodC, referenceC,
    );
    const endX = DIM.anchorX + actualLengthMm;

    currentContact = probeContact({
      rodEndX: endX,
      referenceEndX: positions.referenceEndX,
      preloadMm: DIM.probePreload,
      strokeMm: DIM.probeStroke,
      springNPerMm: DIM.probeSpringNPerMm,
    });

    currentGauge = gaugeReading({
      compressionMm: currentContact.compressionMm,
      preloadMm: DIM.probePreload,
      nativeOffsetMm,
      zeroTurns: control.zeroTurns,
      mmPerTurn: DIM.gaugeMmPerTurn,
      minMm: DIM.gaugeMinMm,
      maxMm: DIM.gaugeMaxMm,
      startAngleRad: DIM.gaugeStartAngleRad,
    });

    if (!currentContact.contact || currentContact.gapMm > 1e-9) {
      throw Error('Unexpected loss of probe contact');
    }
    if (!currentGauge.withinScale) {
      throw Error('Gauge scale does not cover the apparatus state');
    }

    // No temperature clamps: a bounds failure is a model/integrator error.
    for (const value of [
      thermal.bathC, thermal.rodC, thermal.thermometerC,
    ]) {
      if (value < referenceC - 1e-7 || value > 85 + 1e-7) {
        throw Error('Thermal state escaped physical bounds');
      }
    }

    s.controls = {
      power: control.power,
      target01: control.target01,
      targetAngleRad: 2 * Math.PI *
        (-DIM.targetTravelTurns / 2 +
          DIM.targetTravelTurns * control.target01),
      zeroTurns: control.zeroTurns,
      zeroAngleRad: 2 * Math.PI * control.zeroTurns,
    };

    s.sample = {
      anchor: [DIM.anchorX, DIM.sampleY, DIM.sampleZ],
      referenceLengthMm: L0mm,
      referenceTemperatureC: referenceC,
      actualLengthMm,
      end: [endX, DIM.sampleY, DIM.sampleZ],
      radiusMm: DIM.rodRadius,
    };

    s.probe = {...currentContact};

    // Only native readout information is supplied. The mechanical needle
    // remains continuous; read() offers a resolution-limited transcription.
    s.readout = {
      gauge: {
        kind: instrument === 'mechanical' ? 'sector-dial' : 'lcd',
        unit: 'mm',
        minMm: DIM.gaugeMinMm,
        maxMm: DIM.gaugeMaxMm,
        majorDivisionMm: 0.1,
        minorDivisionMm: 0.01,
        needleAngleRad: currentGauge.needleAngleRad,
        scaleRotationRad: currentGauge.scaleRotationRad,
        digitalText: instrument === 'digital'
          ? numericText(currentGauge.indicatedMm, 3)
          : null,
      },
      thermometer: {
        kind: instrument === 'mechanical' ? 'pointer' : 'lcd',
        unit: '°C',
        minC: 0,
        maxC: 100,
        majorDivisionC: 10,
        minorDivisionC: 1,
        pointerAngleRad:
          (-135 + 270 * thermal.thermometerC / 100) * Math.PI / 180,
        digitalText: instrument === 'digital'
          ? numericText(thermal.thermometerC, 1)
          : null,
      },
      heaterOn: heaterPowerW(model, thermal, control) > 0.1,
    };

    // Native labels only: no operating directions, formulas, or hidden alpha.
    s.engraving = {
      length: `L₀ ${L0mm.toFixed(1)} mm`,
      reference: `T₀ ${referenceC.toFixed(1)} °C`,
      frame: 'AMBIENT DATUM',
      gauge: 'mm',
      bezel: 'ZERO',
      thermometer: '°C',
      target: 'SET °C',
      targetTicks: Array.from({length: 6}, (_, i) => ({
        position01: i / 5,
        temperatureC: referenceC + (85 - referenceC) * i / 5,
      })),
      heaterRating: '180 W',
      power: ['O', 'I'],
    };

    s.geometry = mechanicalGeometry({
      L0mm,
      actualLengthMm,
      probeTipX: currentContact.tipX,
      target01: control.target01,
      zeroTurns: control.zeroTurns,
      power: control.power,
      instrument,
    });
  }

  /*
  turn/press are instantaneous mechanical actions. Only advance() elapses
  simulated time; the wrapper should not secretly advance during look/front.
  Unknown or non-actuatable image hits produce false, without moving anything.
  */
  function turn(id, turns) {
    active();
    number(turns, -1000, 1000, 'turn amount');

    if (id === 'target') {
      control.target01 = clamp(
        control.target01 + turns / DIM.targetTravelTurns,
        0, 1,
      );
    } else if (id === 'zero') {
      control.zeroTurns = clamp(
        control.zeroTurns + turns,
        DIM.zeroMinTurns,
        DIM.zeroMaxTurns,
      );
    } else {
      return false;
    }

    synchronize();
    return true;
  }

  function press(id) {
    active();
    if (id !== 'power') return false;
    control.power = !control.power;
    synchronize();
    return true;
  }

  function advance(seconds) {
    active();
    number(seconds, 0, 600, 'wait time');
    thermal = advanceThermal(model, thermal, control, seconds);
    s.time += seconds;
    synchronize();
    return true;
  }

  /*
  Runner-private transcription helper. Never expose its numeric result as an
  agent observation. An image agent sees only the corresponding native face.
  */
  function read() {
    if (destroyed) throw Error('World destroyed');

    return {
      instrument,
      gaugeMm: quantize(
        currentGauge.indicatedMm,
        instrument === 'mechanical' ? 0.01 : 0.001,
      ),
      temperatureC: quantize(
        thermal.thermometerC,
        instrument === 'mechanical' ? 1 : 0.1,
      ),
      L0mm,
      referenceC,
    };
  }

  /*
  Answer convention:
    {action: "answer", alpha: 23.1}
  where alpha is in 10^-6/K.
  */
  function answer(a) {
    active();
    keys(a, ['action', 'alpha'], 'answer');
    if (a.action !== undefined && a.action !== 'answer') {
      throw Error('Invalid answer action');
    }
    const submitted = number(a.alpha, -1e6, 1e6, 'alpha answer');

    // Allows native analogue reading uncertainty without publishing error
    // magnitude, the target, or a directional grading hint.
    const tolerance = Math.max(0.8, 0.05 * alphaMicroPerK);
    const correct = Math.abs(submitted - alphaMicroPerK) <= tolerance;

    s.result = {submittedAlpha: submitted, unit: ANSWER_UNIT, correct};
    s.phase = correct ? 'success' : 'failed';
    return {correct};
  }

  function audit() {
    if (destroyed) throw Error('World destroyed');
    const energyJ = storedEnergyJ(model, thermal);

    return {
      // Private diagnostics; not an observation or an alternative readout.
      elapsedSeconds: s.time,
      bathC: thermal.bathC,
      rodC: thermal.rodC,
      thermometerC: thermal.thermometerC,
      targetC: targetTemperatureC(model, control),
      heaterW: heaterPowerW(model, thermal, control),
      storedEnergyJ: energyJ,
      electricalJ: thermal.electricalJ,
      ambientJ: thermal.ambientJ,
      bathToRodJ: thermal.bathToRodJ,
      energyResidualJ:
        energyJ - initialEnergyJ -
        thermal.electricalJ + thermal.ambientJ,
      contact: {...currentContact},
      fixtureTemperatureC: referenceC,
      fixtureDatumShiftMm: 0,
    };
  }

  // The assembly is bolted down. It has no free objects to pick or reposition.
  // The runner may instead handle these fixed-apparatus rejections itself.
  function fixedAction() {
    active();
    return false;
  }

  function destroy() {
    destroyed = true;
  }

  synchronize();

  return {
    state: s,
    turn,
    press,
    advance,
    read,
    answer,
    audit,
    pick: fixedAction,
    move: fixedAction,
    rotate: fixedAction,
    release: fixedAction,
    destroy,
  };
}
