import { common, keys, number } from '../shared/validate.js';
import {
  geometries as G,
  cartLimits,
  contactPenetration,
} from './geometry.js';
import {
  MODEL,
  advancePhysics,
  makeGates,
  parkLauncher,
  readInstrument,
  resetGates,
  synchronizeGateOccupancy,
} from './physics.js';

export const TASK = 'cart-collision';

const TOLERANCE = 0.035;
const CONTACT_EPS_MM = 1e-8;
const REST_EPS_MMPS = 1e-8;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

/**
 * Configuration schema:
 *
 * {
 *   task: 'cart-collision',
 *   seed?: integer in [1, 4294967295],       // default 1
 *   instrument?: { type?: 'timer'|'velocity' },
 *   initial?: {
 *     aX?: number,                         // mm; default -315
 *     bX?: number,                         // mm; default 20
 *     compressionMM?: number               // [0,75]; default 60
 *   },
 *   execution?: { actionBudget?: integer } // shared validator; omitted means unlimited
 * }
 *
 * Both carts start stationary. Initial configurations must satisfy the rail,
 * cart-cart and cocked-launcher contact envelopes.
 *
 * Public physical extensions:
 *   pick('cart-a'|'cart-b')
 *   move(dxMM) or move([dxMM, dyMM, dzMM])
 *   release()
 *
 * The vector form is projected onto the constrained world X rail. Movement
 * is relative, is clamped at actual contact, and requires a held cart.
 * Pick/turn/press IDs must come from the wrapper's actual rendered ray hit.
 *
 * Answer form:
 *   answer({action:'answer', e:number})
 * A direct numeric argument is also accepted for private author tooling.
 *
 * JSON state schema:
 * {
 *   task, seed, instrument, phase, action_index, clicks, result,
 *   execution:{actionBudget},
 *   timeS, held:null|string, timerResetCount,
 *   model:{...MODEL},
 *   air:{enabled,supplyGaugeKPa,gapMM},
 *   controls:{
 *     launch,reset,spring,cartA,cartB,
 *     compressionPerClockwiseTurnMM,maxCompressionMM
 *   },
 *   carts:[{
 *     id,label,massKg,x,v,held
 *   }, ...],
 *   launch:{
 *     phase:'cocked'|'contact'|'spent',
 *     compressionMM,equilibriumX,padX,padY,
 *     knobTurns,shots
 *   },
 *   gates:[{
 *     id,x,blocked:[null|string,null|string],
 *     cycle:null|{cart,direction,next,entryS},
 *     records:[{
 *       serial,value,direction,unit,cart,entryS,exitS
 *     }],
 *     full
 *   }, ...],
 *   diagnostics:{
 *     max_recorded_penetration,cartImpulses,stopImpulses
 *   }
 * }
 *
 * x/padX/equilibriumX are millimetres; v is mm/s; masses are kg.
 * State is private to the operator/renderer. The agent-facing wrapper should
 * expose only its rendered image and generic phase status.
 */
export function createWorld(config) {
  const seed = common(config, TASK);

  const instrumentConfig = keys(
    config.instrument ?? {},
    ['type'],
    'instrument',
  );
  const instrument = instrumentConfig.type ?? 'timer';
  if (!['timer', 'velocity'].includes(instrument)) {
    throw Error('Invalid instrument type');
  }

  const initial = keys(
    config.initial ?? {},
    ['aX', 'bX', 'compressionMM'],
    'initial',
  );

  const [railLo, railHi] = G.cart.centerLimits;
  const aX = number(
    initial.aX ?? G.launcher.seatCenterX,
    G.launcher.seatCenterX,
    railHi,
    'initial.aX',
  );
  const bX = number(initial.bX ?? 20, railLo, railHi, 'initial.bX');
  const compressionMM = number(
    initial.compressionMM ?? G.launcher.defaultCompressionMM,
    0,
    G.launcher.maxCompressionMM,
    'initial.compressionMM',
  );

  if (bX - aX < G.cart.centerSeparation) {
    throw Error('Initial carts overlap or are in reversed order');
  }

  // Local deterministic PRNG. No global random state or external I/O.
  let randomState = seed >>> 0;
  function random() {
    randomState = (randomState + 0x6D2B79F5) >>> 0;
    let t = randomState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Private specimen parameter: never copied into state, readouts or results.
  const restitution = 0.47 + 0.38 * random();

  // Quantized physical masses permit truthful, exact printed mass labels.
  const massA = (118 + Math.floor(random() * 5)) / 1000;
  const massB = (386 + Math.floor(random() * 9)) / 1000;

  const state = {
    task: TASK,
    instrument,
    phase: 'active',
    action_index: 0,
    clicks: [],
    result: null,
    execution: {
      actionBudget: config.execution?.actionBudget ?? null,
    },

    timeS: 0,
    held: null,
    timerResetCount: 0,

    model: { ...MODEL },
    air: {
      enabled: G.air.enabled,
      supplyGaugeKPa: G.air.supplyGaugeKPa,
      gapMM: G.cart.airGapMM,
    },
    controls: {
      launch: 'launch',
      reset: 'reset',
      spring: 'spring',
      cartA: 'cart-a',
      cartB: 'cart-b',
      compressionPerClockwiseTurnMM:
        G.launcher.compressionPerClockwiseTurnMM,
      maxCompressionMM: G.launcher.maxCompressionMM,
    },

    carts: [
      {
        id: 'cart-a',
        label: 'A',
        massKg: massA,
        x: aX,
        v: 0,
        held: false,
      },
      {
        id: 'cart-b',
        label: 'B',
        massKg: massB,
        x: bX,
        v: 0,
        held: false,
      },
    ],

    launch: {
      phase: 'cocked',
      compressionMM,
      equilibriumX: G.launcher.seatCenterX + compressionMM,
      padX: G.launcher.seatedRearFaceX,
      padY: 0,
      knobTurns:
        compressionMM / G.launcher.compressionPerClockwiseTurnMM,
      shots: 0,
    },

    gates: [],
    diagnostics: {
      max_recorded_penetration: 0,
      cartImpulses: 0,
      stopImpulses: 0,
    },
  };

  state.gates = makeGates(state);
  if (contactPenetration(state) > 0) {
    throw Error('Invalid initial contact geometry');
  }

  let destroyed = false;

  /*
   * action_index and click provenance belong to the shared wrapper. World
   * methods intentionally do not increment or fabricate either.
   */
  function active() {
    if (destroyed) throw Error('World destroyed');
    if (state.phase !== 'active') return false;

    if ((state.execution.actionBudget != null && state.action_index > state.execution.actionBudget)) {
      state.phase = 'failed';
      state.result = {
        success: false,
        reason: 'action-budget',
      };
      return false;
    }
    return true;
  }

  function anyHeld() {
    return state.carts.some(cart => cart.held);
  }

  function turn(id, turns) {
    if (!active()) return false;
    number(turns, -100, 100, 'turns');

    if (id !== 'spring' || anyHeld()) return false;
    if (state.launch.phase === 'contact' || turns === 0) return false;

    /*
     * Clockwise, facing the handle, increases spring compression.
     *
     * This is a manually powered preload/recocking cam. The follower is
     * unloaded and parked after firing. Positive winding retracts that
     * unloaded follower into its fixed seat and then compresses the spring.
     * Recocking is physically blocked if A occupies the insertion envelope.
     * Neither this operation nor timer reset moves a cart.
     */
    const a = state.carts[0];
    if (state.launch.phase === 'spent') {
      if (turns <= 0) return false;
      if (a.x < G.launcher.seatCenterX - CONTACT_EPS_MM) return false;
    }

    const oldCompression = state.launch.phase === 'spent'
      ? 0
      : state.launch.compressionMM;

    const next = clamp(
      oldCompression +
        turns * G.launcher.compressionPerClockwiseTurnMM,
      0,
      G.launcher.maxCompressionMM,
    );

    if (next === oldCompression && state.launch.phase === 'cocked') {
      return false;
    }

    state.launch.phase = 'cocked';
    state.launch.compressionMM = next;
    state.launch.equilibriumX = G.launcher.seatCenterX + next;
    state.launch.padX = G.launcher.seatedRearFaceX;
    state.launch.padY = 0;
    state.launch.knobTurns +=
      (next - oldCompression) / G.launcher.compressionPerClockwiseTurnMM;

    if (contactPenetration(state) > CONTACT_EPS_MM) {
      throw Error('Recocking would intersect a cart');
    }
    return true;
  }

  function press(id) {
    if (!active()) return false;
    if (anyHeld()) return false;

    if (id === 'reset') {
      // Electronics only: no launch, recocking, velocity or position reset.
      resetGates(state);
      return true;
    }

    if (id !== 'launch') return false;
    if (state.launch.phase !== 'cocked') return false;
    if (state.launch.compressionMM <= 0) return false;

    const a = state.carts[0];

    /*
     * A mechanical presence/seating interlock inhibits an empty discharge.
     * A can be seated exactly by dragging left against the visible pad.
     * The interlock does not seek, attract, teleport or automatically launch
     * a cart that is elsewhere on the rail.
     */
    if (
      Math.abs(a.x - G.launcher.seatCenterX) > CONTACT_EPS_MM ||
      Math.abs(a.v) > REST_EPS_MMPS
    ) {
      return false;
    }

    state.launch.phase = 'contact';
    state.launch.equilibriumX = a.x + state.launch.compressionMM;
    state.launch.padX = a.x - G.cart.halfContactLength;
    state.launch.padY = 0;
    state.launch.shots++;

    // No assigned launch velocity: subsequent elapsed time integrates F=kq.
    return true;
  }

  function pick(id) {
    if (!active() || anyHeld()) return false;
    const cart = state.carts.find(item => item.id === id);
    if (!cart) return false;

    // The hand supplies the braking impulse; it is not a cart-cart impulse.
    cart.held = true;
    cart.v = 0;
    state.held = cart.id;

    if (cart.id === 'cart-a' && state.launch.phase === 'contact') {
      // Safety catch dissipates remaining spring energy inside the launcher.
      parkLauncher(state);
    }

    // A passage interrupted by grasping is not a valid full-flag interval.
    synchronizeGateOccupancy(state);
    return true;
  }

  function move(delta) {
    if (!active() || !state.held) return false;

    let dx;
    if (Array.isArray(delta)) {
      if (delta.length !== 3) throw Error('Expected a world-space 3-vector');
      delta.forEach((value, i) => number(value, -2000, 2000, `delta[${i}]`));
      dx = delta[0];
    } else {
      dx = number(delta, -2000, 2000, 'world X displacement');
    }

    const index = state.carts.findIndex(cart => cart.id === state.held);
    const cart = state.carts[index];
    const other = state.carts[1 - index];
    let [lo, hi] = cartLimits(state, index);

    if (index === 0) hi = Math.min(hi, other.x - G.cart.centerSeparation);
    else lo = Math.max(lo, other.x + G.cart.centerSeparation);

    const oldX = cart.x;
    cart.x = clamp(oldX + dx, lo, hi);
    cart.v = 0;

    // Hand transport has no invented duration and produces no speed sample.
    synchronizeGateOccupancy(state);

    const penetration = contactPenetration(state);
    state.diagnostics.max_recorded_penetration = Math.max(
      state.diagnostics.max_recorded_penetration,
      penetration,
    );
    if (penetration > CONTACT_EPS_MM) {
      throw Error('Manual transport violated a contact envelope');
    }

    return cart.x !== oldX;
  }

  function release() {
    if (!active() || !state.held) return false;
    const cart = state.carts.find(item => item.id === state.held);
    cart.held = false;
    cart.v = 0;
    state.held = null;
    synchronizeGateOccupancy(state);
    return true;
  }

  function advance(seconds) {
    if (!active()) return false;
    number(seconds, 0, 2, 'wait seconds');
    advancePhysics(state, seconds, restitution);
    return true;
  }

  function read() {
    if (destroyed) throw Error('World destroyed');
    return readInstrument(state);
  }

  function answer(action) {
    if (!active()) return false;
    const value = typeof action === 'number' ? action : action?.e;
    number(value, -1e12, 1e12, 'numeric answer');

    // Numeric grading only: no mandatory procedure, gate-count condition,
    // automatic trial, hidden simulated measurement or evidence requirement.
    const success = Math.abs(value - restitution) <= TOLERANCE;
    state.phase = success ? 'success' : 'failed';
    state.result = {
      success,
      reason: 'numeric-answer',
      value,
      tolerance: TOLERANCE,
    };
    return success;
  }

  function destroy() {
    destroyed = true;
  }

  return {
    state,
    turn,
    press,
    advance,
    read,
    answer,
    pick,
    move,
    release,
    destroy,
  };
}
