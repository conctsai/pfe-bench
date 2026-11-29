import {
  geometries as G,
  cartLimits,
  contactPenetration,
} from './geometry.js';

/**
 * Physical model:
 * - Horizontal, rotation-constrained rigid carts; x in mm and v in mm/s.
 * - The legacy air-supported branch has zero longitudinal drag.
 * - The video wheel branch may opt into passive Coulomb journal resistance;
 *   its force opposes motion, with static hold and explicit zero-speed events.
 * - Cart contact is a single Newton restitution impulse at each incoming TOI.
 * - Rail/latched-launcher stops are perfectly inelastic.
 * - Held carts are externally constrained, with zero velocity.
 * - A massless, unilateral Hooke spring drives A while in contact.
 *   With q in metres: F = k*q and stored energy = k*q*q/2.
 * - The unloaded follower drops sideways at zero compression. A manual
 *   recocking cam retracts it without relocating either cart.
 * - Grabbing A trips that follower into an internal dissipative catch.
 *
 * The specimen restitution coefficient is supplied to advancePhysics by the
 * world closure. It is deliberately not part of MODEL or serializable state.
 */
export const MODEL = Object.freeze({
  name: 'guided-rigid-carts / unilateral-Hooke-launcher',
  positionUnit: 'mm',
  velocityUnit: 'mm/s',
  timeUnit: 's',
  massUnit: 'kg',
  gravityMPS2: 9.80665,
  longitudinalDragN: 0,
  springNPerM: 6,
  stopRestitution: 0,
  rotationsConstrained: true,
  directionDetection: 'ordered edges of two optical beams',
  manualTransport: 'zero simulated duration; interrupted passages discarded',
});

const N = Object.freeze({
  x: 1e-8,
  v: 1e-8,
  a: 1e-6, // mm/s²; numerical unilateral-force sign tolerance
  time: 1e-11,
  simultaneous: 5e-10,
  maxRepair: 1e-5,
});

import {dampedFree, dampedSpring, termValue, termDerivative, combineTerms, exponentialRoots} from './brake-path.js';

const TAU = 2 * Math.PI;
const D = G.cart.centerSeparation;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const rounded = (x, step) => Number((Math.round(x / step) * step).toFixed(9));

/*
 * Analytic trajectory on one force-sign interval:
 *   x(t) = a + b*t + q*t² + c*cos(w*t) + d*sin(w*t)
 * Free Coulomb rolling has constant acceleration. Spring drive with a fixed
 * friction sign is an oscillator about a force-shifted equilibrium. Events
 * end the interval before velocity/friction sign or unilateral contact changes.
 */
function line(x, v = 0, a = 0) {
  return { a: x, b: v, q: a / 2, c: 0, d: 0, w: 0 };
}

function oscillator(x, v, equilibrium, w) {
  return {
    a: equilibrium,
    b: 0,
    q: 0,
    c: x - equilibrium,
    d: v / w,
    w,
  };
}

function at(f, t) {
  return f.a + f.b * t + (f.q || 0) * t * t +
    (f.w ? f.c * Math.cos(f.w * t) + f.d * Math.sin(f.w * t) : 0) + termValue(f.terms,t);
}

function velocity(f, t) { return at(derivative(f),t); }
function acceleration(f, t) { return at(derivative(derivative(f)),t); }
function derivative(f) {
  return {a: f.b, b: 2 * (f.q || 0), q: 0,
    c: f.w * f.d, d: -f.w * f.c, w: f.w, terms:termDerivative(f.terms)};
}

function offset(f, amount) {
  return { ...f, a: f.a + amount };
}

function difference(b, a, separation = 0) {
  if (a.w && b.w && Math.abs(a.w - b.w) > 1e-12) {
    throw Error('Unsupported independent oscillator frequencies');
  }
  return {
    a: b.a - a.a - separation,
    b: b.b - a.b,
    q: (b.q || 0) - (a.q || 0),
    c: b.c - a.c,
    d: b.d - a.d,
    w: a.w || b.w,
    terms: combineTerms(b.terms,a.terms),
  };
}

function scaled(f,s) {
  return {...f,a:f.a*s,b:f.b*s,q:(f.q||0)*s,c:f.c*s,d:f.d*s,
    terms:(f.terms??[]).map(z=>({...z,c:z.c*s,d:z.d*s,p:(z.p||0)*s}))};
}

/**
 * Find every root in [0,T], splitting at every analytic derivative zero.
 * Thus fast motion cannot tunnel through a contact or a flag edge.
 * Bisection only refines a bracket on a monotone analytic interval.
 */
function roots(f, T) {
  if(f.terms?.length) return exponentialRoots(f,T,at,derivative);
  const cuts = [0, T];

  if (f.q) {
    // One differentiation removes the quadratic term. Its derivative roots
    // are found by the same exact sinusoidal monotonic-interval construction.
    // Recursion depth is one, not a time-step approximation.
    for (const t of roots(derivative(f), T))
      if (t > N.time && t < T - N.time) cuts.push(t);
  } else if (f.w) {
    const A = f.w * f.d;
    const B = -f.w * f.c;
    const R = Math.hypot(A, B);

    if (R > 0 && Math.abs(f.b) <= R) {
      const phi = Math.atan2(B, A);
      const theta = Math.acos(clamp(-f.b / R, -1, 1));
      const endAngle = f.w * T;

      for (const base of [phi - theta, phi + theta]) {
        const first = Math.ceil((-base) / TAU);
        const last = Math.floor((endAngle - base) / TAU);
        for (let k = first; k <= last; k++) {
          const t = (base + k * TAU) / f.w;
          if (t > N.time && t < T - N.time) cuts.push(t);
        }
      }
    }
  }

  cuts.sort((a, b) => a - b);
  const uniqueCuts = cuts.filter((t, i) => !i || t - cuts[i - 1] > N.time);
  const found = [];

  function add(t) {
    t = clamp(t, 0, T);
    if (!found.some(x => Math.abs(x - t) <= N.time * 4)) found.push(t);
  }

  for (const t of uniqueCuts) {
    if (Math.abs(at(f, t)) <= N.x) add(t);
  }

  for (let i = 1; i < uniqueCuts.length; i++) {
    let lo = uniqueCuts[i - 1];
    let hi = uniqueCuts[i];
    let flo = at(f, lo);
    const fhi = at(f, hi);

    if (!(flo * fhi < 0)) continue;

    for (let iteration = 0; iteration < 80 && hi - lo > N.time; iteration++) {
      const mid = (lo + hi) / 2;
      const fm = at(f, mid);
      if (flo * fm <= 0) {
        hi = mid;
      } else {
        lo = mid;
        flo = fm;
      }
    }
    add((lo + hi) / 2);
  }

  return found.sort((a, b) => a - b);
}

function recordPenetration(state) {
  state.diagnostics.max_recorded_penetration = Math.max(
    state.diagnostics.max_recorded_penetration,
    contactPenetration(state),
  );
}

/**
 * Correct only floating-point root residuals. Large penetration is an error,
 * not something concealed by a teleport or by an audit returning zero.
 */
function repairRoundoff(state) {
  recordPenetration(state);
  if (contactPenetration(state) > N.maxRepair) {
    throw Error('Mechanical solver exceeded its contact tolerance');
  }

  const [a, b] = state.carts;
  const [aLo, aHi] = cartLimits(state, 0);
  const [bLo, bHi] = cartLimits(state, 1);

  a.x = clamp(a.x, aLo, aHi);
  b.x = clamp(b.x, bLo, bHi);

  const overlap = D - (b.x - a.x);
  if (overlap > 0) {
    if (a.held || a.x <= aLo + N.x) {
      b.x = a.x + D;
    } else if (b.held || b.x >= bHi - N.x) {
      a.x = b.x - D;
    } else {
      const total = a.massKg + b.massKg;
      a.x -= overlap * b.massKg / total;
      b.x = a.x + D;
    }
  }

  // Directed final roundoff correction also respects a simultaneous end stop.
  if (b.x > bHi) {
    b.x = bHi;
    if (b.x - a.x < D) a.x = b.x - D;
  }
  if (a.x < aLo) {
    a.x = aLo;
    if (b.x - a.x < D) b.x = a.x + D;
  }
}

function stopOutwardVelocities(state) {
  let changed = false;
  state.carts.forEach((cart, i) => {
    const [lo, hi] = cartLimits(state, i);
    if (cart.held) {
      if (cart.v !== 0) changed = true;
      cart.v = 0;
    } else if (
      (cart.x <= lo + N.x && cart.v < 0) ||
      (cart.x >= hi - N.x && cart.v > 0)
    ) {
      cart.v = 0;
      state.diagnostics.stopImpulses++;
      changed = true;
    }
  });
  return changed;
}

/**
 * Simultaneous contacts use stop-first resolution. A stationary cart already
 * backed by a stop is an external constraint during the pair impulse.
 *
 * For two free carts J=(1+e)(vA-vB)/(1/mA+1/mB), followed by equal/opposite J.
 * This conserves momentum exactly up to floating-point arithmetic.
 */
function resolveContacts(state, restitution) {
  repairRoundoff(state);

  for (let iteration = 0; iteration < 8; iteration++) {
    let changed = stopOutwardVelocities(state);
    const [a, b] = state.carts;

    if (b.x - a.x <= D + N.x && a.v > b.v) {
      const [aLo] = cartLimits(state, 0);
      const [, bHi] = cartLimits(state, 1);
      const fixedA = a.held || (a.x <= aLo + N.x && Math.abs(a.v) <= N.v);
      const fixedB = b.held || (b.x >= bHi - N.x && Math.abs(b.v) <= N.v);
      const inverseA = fixedA ? 0 : 1 / a.massKg;
      const inverseB = fixedB ? 0 : 1 / b.massKg;

      if (inverseA + inverseB > 0) {
        const impulse = (1 + restitution) * (a.v - b.v) /
          (inverseA + inverseB);
        a.v -= impulse * inverseA;
        b.v += impulse * inverseB;
        state.diagnostics.cartImpulses++;
        changed = true;
      }
    }

    if (!changed) return;
  }
  throw Error('Unresolved simultaneous mechanical contact');
}

export function parkLauncher(state) {
  state.launch.phase = 'spent';
  state.launch.compressionMM = 0;
  state.launch.padX = G.launcher.seatedRearFaceX;
  state.launch.padY = G.launcher.parkedY;
}

function updateLauncher(state) {
  if (state.launch.phase !== 'contact') return;
  const a = state.carts[0];
  state.launch.compressionMM = Math.max(0, state.launch.equilibriumX - a.x);
  state.launch.padX = a.x - G.cart.halfContactLength;
  state.launch.padY = 0;
}

function rollingAcceleration(state, index) {
  // Coulomb journal torque mu*N*r_j becomes a resisting rail force
  // mu*N*r_j/R. The zero-loss legacy branch has no such coefficient.
  const coefficient = state.model.rollingResistanceCoefficient?.[index] ?? 0;
  if (!Number.isFinite(coefficient) || coefficient < 0) throw Error('Invalid rolling resistance');
  return 1000 * MODEL.gravityMPS2 * coefficient; // mm/s², magnitude
}

function decayRate(state,index) {
  const c=state.model.magneticDampingNSpM?.[index] ?? 0;
  if(!Number.isFinite(c)||c<0) throw Error('Invalid passive brake coefficient');
  return c/state.carts[index].massKg;
}
function freePath(x,v,friction,gamma) {
  return gamma ? dampedFree(x,v,friction,gamma) : line(x,v,v ? -Math.sign(v)*friction : 0);
}
function springPath(x,v,equilibrium,w,gamma) {
  return gamma ? dampedSpring(x,v,equilibrium,w,gamma) : oscillator(x,v,equilibrium,w);
}
function pathsFor(state) {
  const [a, b] = state.carts;
  const gamma=state.carts.map((_,i)=>decayRate(state,i));
  const drag = state.carts.map((cart, i) => rollingAcceleration(state, i));
  state.carts.forEach((cart, i) => {
    if (drag[i] > 0 && Math.abs(cart.v) <= N.v) cart.v = 0;
  });
  const free = (cart, i) => cart.held ? line(cart.x) :
    freePath(cart.x, cart.v, drag[i], gamma[i]);
  let pa = free(a, 0), pb = free(b, 1);

  if (state.launch.phase === 'contact' && a.held) parkLauncher(state);
  const equilibrium = state.launch.equilibriumX;
  if (state.launch.phase === 'contact' && a.x >= equilibrium - N.x && a.v >= -N.v)
    parkLauncher(state);
  const driven = state.launch.phase === 'contact';
  const springForceMM = driven ? MODEL.springNPerM * Math.max(0, equilibrium - a.x) : 0;

  if (driven) {
    // Static journal friction supplies only the force required to hold.
    // Once moving, a fixed-sign friction force shifts Hooke equilibrium.
    if (Math.abs(a.v) <= N.v && springForceMM <= a.massKg * (drag[0] + N.a)) {
      a.v = 0; pa = line(a.x);
    } else {
      const direction = a.v < -N.v ? -1 : 1;
      pa = springPath(a.x, a.v,
        equilibrium - direction * a.massKg * drag[0] / MODEL.springNPerM,
        Math.sqrt(MODEL.springNPerM / a.massKg), gamma[0]);
    }
  }

  // A unilateral normal force is needed only if unconstrained accelerations
  // would close an already touching pair. This also covers rolling pairs
  // without spring contact; it never glues a naturally separating pair.
  if (b.x - a.x <= D + N.x && Math.abs(a.v - b.v) <= N.v &&
      acceleration(pa, 0) > acceleration(pb, 0) + N.a) {
    const [, bHi] = cartLimits(state, 1);
    const fixedB = b.held || (b.x >= bHi - N.x && Math.abs(b.v) <= N.v);
    if (fixedB) {
      a.v = 0; b.v = 0;
      return [line(a.x), line(b.x)];
    }
    const mass = a.massKg + b.massKg;
    const commonV = (a.massKg * a.v + b.massKg * b.v) / mass;
    const resistanceMM = a.massKg * drag[0] + b.massKg * drag[1];
    a.v = commonV; b.v = commonV;
    if (Math.abs(commonV) <= N.v && springForceMM <= resistanceMM + mass * N.a) {
      a.v = 0; b.v = 0;
      return [line(a.x), line(b.x)];
    }
    const direction = commonV < -N.v ? -1 : 1;
    const commonGamma=(a.massKg*gamma[0]+b.massKg*gamma[1])/mass;
    if (driven) {
      pa = springPath(a.x, commonV,
        equilibrium - direction * resistanceMM / MODEL.springNPerM,
        Math.sqrt(MODEL.springNPerM / mass), commonGamma);
    } else {
      pa = freePath(a.x, commonV, resistanceMM / mass, commonGamma);
    }
    pa.coupledPair = true;
    pa.frictionDirection = direction;
    pb = offset(pa, D);
  }
  return [pa, pb];
}

/* ----------------------- Native optical electronics ---------------------- */

function blockerAt(state, beamX) {
  const half = G.cart.flag.width / 2;
  for (const cart of state.carts) {
    const center = cart.x + G.cart.flag.offsetX;
    if (beamX > center - half && beamX < center + half) return cart.id;
  }
  return null;
}

export function makeGates(state) {
  return G.gates.positions.map(g => ({
    id: g.id,
    x: g.x,
    blocked: G.gates.beamOffsetX.map(dx => blockerAt(state, g.x + dx)),
    cycle: null,
    records: [],
    full: false,
  }));
}

/**
 * Manual transport and reset can begin/end with a beam already obscured.
 * Such an incomplete passage is not converted into an invented measurement.
 */
export function synchronizeGateOccupancy(state) {
  for (const gate of state.gates) {
    gate.blocked = G.gates.beamOffsetX.map(dx => blockerAt(state, gate.x + dx));
    gate.cycle = null;
  }
}

export function resetGates(state) {
  for (const gate of state.gates) {
    gate.records = [];
    gate.full = false;
    gate.cycle = null;
  }
  synchronizeGateOccupancy(state);
  state.timerResetCount++;
}

function nativeRecord(state, gate, cycle, exitS) {
  if (gate.full || cycle.entryS === null || exitS <= cycle.entryS) return;

  const elapsed = exitS - cycle.entryS;
  const ticks = Math.max(1, Math.round(elapsed / G.timer.clockTickS));
  const hardwareInterval = ticks * G.timer.clockTickS;
  const direction = cycle.direction;

  let magnitude;
  let unit;
  if (state.instrument === 'timer') {
    magnitude = rounded(
      hardwareInterval * 1000,
      G.timer.timerResolutionMS,
    );
    unit = 'ms';
  } else {
    magnitude = rounded(
      (G.cart.flag.width / 1000) / hardwareInterval,
      G.timer.velocityResolutionMPS,
    );
    unit = 'm/s';
  }

  gate.records.push({
    serial: gate.records.length + 1,
    value: direction * magnitude,
    direction,
    unit,
    // Private event provenance. read() does not expose these fields.
    cart: cycle.cart,
    entryS: cycle.entryS,
    exitS,
  });
  gate.full = gate.records.length >= G.timer.recordsPerGate;
}

const EDGE_SEQUENCE = {
  1: [[0, true], [1, true], [0, false], [1, false]],
  '-1': [[1, true], [0, true], [1, false], [0, false]],
};

function applyBeamEvent(state, event) {
  const gate = state.gates[event.gate];
  const cart = state.carts[event.cart];
  const { beam, entering } = event;
  const wasClear = gate.blocked.every(x => x === null);

  if (entering) {
    if (gate.blocked[beam] !== null) return;
    gate.blocked[beam] = cart.id;
  } else {
    if (gate.blocked[beam] !== cart.id) return;
    gate.blocked[beam] = null;
  }

  if (!gate.cycle && wasClear && entering && !cart.held) {
    gate.cycle = {
      cart: cart.id,
      direction: beam === 0 ? 1 : -1,
      next: 0,
      entryS: null,
    };
  }

  const cycle = gate.cycle;
  if (cycle) {
    const expected = EDGE_SEQUENCE[cycle.direction][cycle.next];
    if (
      cart.held ||
      cycle.cart !== cart.id ||
      !expected ||
      expected[0] !== beam ||
      expected[1] !== entering
    ) {
      gate.cycle = null;
    } else {
      if (beam === 0 && entering) cycle.entryS = state.timeS;
      cycle.next++;
      if (beam === 0 && !entering) {
        nativeRecord(state, gate, cycle, state.timeS);
      }
    }
  }

  if (gate.blocked.every(x => x === null)) gate.cycle = null;
}

function addBeamEvents(state, paths, T, events) {
  const half = G.cart.flag.width / 2;

  state.gates.forEach((gate, gateIndex) => {
    G.gates.beamOffsetX.forEach((dx, beam) => {
      const beamX = gate.x + dx;
      state.carts.forEach((cart, cartIndex) => {
        const path = paths[cartIndex];

        // A flag is blocked for center in (beamX-half, beamX+half).
        for (const side of [-1, 1]) {
          const edge = beamX - G.cart.flag.offsetX + side * half;
          for (const t of roots(offset(path, -edge), T)) {
            let motion = velocity(path, t);
            if (Math.abs(motion) <= N.v) {
              // A stationary leading edge can start moving into a beam at t=0.
              // A later tangent touch is not a finite blockage interval.
              if (t > N.time) continue;
              motion = acceleration(path, 0);
              if (Math.abs(motion) <= N.v) continue;
            }

            const entering = side === -1 ? motion > 0 : motion < 0;
            if (entering && gate.blocked[beam] !== null) continue;
            if (!entering && gate.blocked[beam] !== cart.id) continue;

            events.push({
              type: 'beam',
              t,
              gate: gateIndex,
              cart: cartIndex,
              beam,
              entering,
            });
            break;
          }
        }
      });
    });
  });
}

/* -------------------------- Continuous event solver ---------------------- */

function mechanicalEvents(state, paths, T, events) {
  const hasRollingLoss = state.carts.some((_, i) => rollingAcceleration(state, i) > 0);
  paths.forEach((path, cart) => {
    const [lo, hi] = cartLimits(state, cart);
    for (const [level, direction] of [[lo, -1], [hi, 1]]) {
      for (const t of roots(offset(path, -level), T)) {
        if (velocity(path, t) * direction > N.v) {
          events.push({ type: 'stop', cart, level, t });
          break;
        }
      }
    }
    if (hasRollingLoss) for (const t of roots(derivative(path), T)) {
      if (t > N.time && Math.abs(acceleration(path, t)) > N.a) {
        events.push({type: 'velocity-zero', cart, t});
        break;
      }
    }
  });

  const gap = difference(paths[1], paths[0], D);
  for (const t of roots(gap, T)) {
    if (velocity(gap, t) < -N.v) {
      events.push({ type: 'pair', t });
      break;
    }
  }

  if(paths[0].coupledPair) {
    // N_B is proportional to spring - m_A*(friction difference +
    // decay-rate difference * v). Release on zero force, never pull carts.
    const p=paths[0], massA=state.carts[0].massKg;
    const k=state.launch.phase==='contact' ? MODEL.springNPerM : 0;
    const spring=offset(scaled(p,-k),k*state.launch.equilibriumX);
    const resistance=offset(scaled(derivative(p),massA*(decayRate(state,0)-decayRate(state,1))),
      massA*p.frictionDirection*(rollingAcceleration(state,0)-rollingAcceleration(state,1)));
    const normal=difference(spring,resistance);
    for(const t of roots(normal,T)) if(t>N.time && velocity(normal,t)<-N.a) {
      events.push({type:'unload-pair',t}); break;
    }
  }
  if (state.launch.phase === 'contact') {
    const extension = offset(paths[0], -state.launch.equilibriumX);
    for (const t of roots(extension, T)) {
      if (velocity(paths[0], t) > N.v) {
        events.push({ type: 'detach', t });
        break;
      }
    }
  }
}

export function advancePhysics(state, seconds, restitution) {
  if (!Number.isFinite(seconds) || seconds < 0) throw Error('Invalid duration');
  if (!Number.isFinite(restitution) || restitution < 0 || restitution > 1) {
    throw Error('Invalid restitution');
  }

  const end = state.timeS + seconds;
  let iterations = 0;

  while (state.timeS < end) {
    if (++iterations > 20000) {
      throw Error('Mechanical event solver did not converge');
    }

    resolveContacts(state, restitution);
    const paths = pathsFor(state);
    const remaining = end - state.timeS;
    const events = [];

    mechanicalEvents(state, paths, remaining, events);
    addBeamEvents(state, paths, remaining, events);

    let dt = remaining;
    for (const event of events) dt = Math.min(dt, event.t);
    dt = clamp(dt, 0, remaining);

    state.carts.forEach((cart, i) => {
      const nextX = at(paths[i], dt), resistance = rollingAcceleration(state, i);
      if (resistance > 0) {
        // Each interval ends before a velocity sign change. Work is torque
        // times axle angle, equivalently resisting rail force times travel.
        const work = cart.massKg * resistance * Math.abs(nextX - cart.x) / 1e6;
        state.diagnostics.journalWorkJ = (state.diagnostics.journalWorkJ ?? 0) + work;
      }
      const c=state.model.magneticDampingNSpM?.[i] ?? 0;
      if(c && dt>0) {
        // Work audit integrates the analytic speed; it does not drive motion.
        // Composite Simpson spacing <=2 ms keeps the energy residual tiny.
        const n=2*Math.max(1,Math.ceil(dt/.004)), h=dt/n;
        let sum=velocity(paths[i],0)**2+velocity(paths[i],dt)**2;
        for(let j=1;j<n;j++) sum+=(j%2?4:2)*velocity(paths[i],j*h)**2;
        state.diagnostics.magneticWorkJ=(state.diagnostics.magneticWorkJ??0)+c*h*sum/3e6;
      }
      cart.x = nextX;
      cart.v = cart.held ? 0 : velocity(paths[i], dt);
    });
    state.timeS = dt === remaining ? end : state.timeS + dt;

    const simultaneous = events.filter(event =>
      Math.abs(event.t - dt) <= N.simultaneous
    );

    // Optical edges retain their incoming-path order even when an impact
    // occurs at the same instant.
    for (const event of simultaneous) {
      if (event.type === 'beam') applyBeamEvent(state, event);
    }

    recordPenetration(state);

    for (const event of simultaneous) {
      if (event.type === 'stop') {
        const cart = state.carts[event.cart];
        cart.x = event.level;
        if (cart.v !== 0) state.diagnostics.stopImpulses++;
        cart.v = 0;
      } else if (event.type === 'velocity-zero') {
        state.carts[event.cart].v = 0;
        state.diagnostics.velocityZeroEvents = (state.diagnostics.velocityZeroEvents ?? 0) + 1;
      } else if (event.type === 'detach') {
        parkLauncher(state);
      }
      // unload-pair changes no pose or velocity: the next force evaluation
      // releases the now-zero normal force and uses independent paths.
    }

    // Pair impulses are applied once to an incoming contact; the resulting
    // separating velocity prevents a second impulse at the same contact.
    resolveContacts(state, restitution);
    updateLauncher(state);
    repairRoundoff(state);

    if (dt === 0 && simultaneous.length === 0) {
      throw Error('Zero-duration event without a state transition');
    }
  }

  resolveContacts(state, restitution);
  updateLauncher(state);
  repairRoundoff(state);
}

/**
 * Native instrument readout only. No position, model velocity, event clock,
 * cart identity, unquantized interval, or inferred restitution is returned.
 */
export function readInstrument(state) {
  return {
    instrument: state.instrument,
    flagWidthMM: G.timer.flagWidthPrintedMM,
    gates: state.gates.map(gate => ({
      id: gate.id,
      blocked: gate.blocked.some(id => id !== null),
      full: gate.full,
      records: gate.records.map(record => ({
        serial: record.serial,
        value: record.value,
        direction: record.direction,
        unit: record.unit,
      })),
    })),
  };
}
