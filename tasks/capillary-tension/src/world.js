import { common, keys, number } from '../shared/validate.js';
import {
  G, MM, FORMS, tubeTipMM, reservoirSI,
  scaleSpec, capillaryGeometry
} from './geometry.js';
import {
  STANDARD_GRAVITY, MAX_STEP_S,
  totalLiquidVolumeM3, reservoirSurfaceM,
  contactState, stepCapillarySI, equilibriumSystemSI
} from './physics.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function mix32(x) {
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return (x ^ (x >>> 16)) >>> 0;
}

function randomStream(seed, salt) {
  let x = mix32((seed ^ salt) >>> 0);
  return () => {
    x = (x + 0x6d2b79f5) >>> 0;
    let t = x;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomInteger(rng, lo, hi) {
  return lo + Math.floor(rng() * (hi - lo + 1));
}

function validateRadii(radii) {
  if (!Array.isArray(radii) || radii.length !== G.tube.x.length) {
    throw Error('Expected four capillary radii');
  }
  radii.forEach((r, i) => {
    number(r, G.tube.radiusMin, G.tube.radiusMax, `radius ${i}`);
    if (i && r <= radii[i - 1]) throw Error('Radii must be distinct');
  });

  // Inclusive endpoint bores are deliberate apparatus features.
  if (radii[0] !== 0.350 || radii[3] !== 0.740) {
    throw Error('Endpoint bores are missing');
  }
}

function readingAtScale(worldZMM, spec) {
  if (worldZMM === null) return null;

  const value = worldZMM - spec.zeroZMM;
  const onScale = value >= spec.minMM && value <= spec.maxMM;

  if (!onScale) {
    return {
      onScale: false,
      coordinateMM: value,
      bracketMM: null
    };
  }

  const tickIndex = Math.floor(
    (value - spec.minMM) / spec.minorMM + 1e-10
  );
  const lower = spec.minMM + tickIndex * spec.minorMM;
  const upper = Math.min(spec.maxMM, lower + spec.minorMM);

  return {
    onScale: true,
    coordinateMM: value,
    bracketMM: [
      Number(lower.toFixed(6)),
      Number(upper.toFixed(6))
    ]
  };
}

export function createCapillaryWorld(config = {
  task: 'capillary-tension',
  seed: 1
}) {
  const seed = common(config, 'capillary-tension');

  const instrument = keys(
    config.instrument ?? {}, ['form'], 'instrument'
  );
  const form = instrument.form ?? 'meter-stick';
  if (!FORMS.includes(form)) throw Error('Unknown capillary mount');

  // Initial overrides are private runner configuration, never actions.
  const initial = keys(
    config.initial ?? {},
    ['rackMM', 'reservoirLevelMM', 'fillFractions'],
    'initial'
  );

  // Target and visible construction/initial state use separate streams.
  const targetRng = randomStream(seed, 0x9e3779b9);
  const apparatusRng = randomStream(seed, 0x243f6a88);
  const initialRng = randomStream(seed, 0xb7e15162);

  // Both target endpoints are representable: 34,000..78,000 µN/m.
  // Crucially, sigma is closure-private and absent from state/read().
  const sigmaNM =
    randomInteger(targetRng, 34000, 78000) * 1e-6;

  const radiiMM = [
    0.350,
    randomInteger(apparatusRng, 46, 51) / 100,
    randomInteger(apparatusRng, 57, 66) / 100,
    0.740
  ];
  validateRadii(radiiMM);

  const environment = {
    densityKgM3: randomInteger(apparatusRng, 100, 118) * 10,
    gravityMS2: STANDARD_GRAVITY,
    viscosityPaS: 0.080
  };

  const rackMM = initial.rackMM === undefined
    ? 14 + 30 * initialRng()
    : number(initial.rackMM, G.rack.min, G.rack.max, 'rack position');

  const initialSurfaceMM = initial.reservoirLevelMM === undefined
    ? 60 + 4 * initialRng()
    : number(initial.reservoirLevelMM, 58, 66, 'reservoir level');

  let fractions;
  if (initial.fillFractions === undefined) {
    fractions = radiiMM.map(() => {
      // Some dry starts; otherwise a non-equilibrium liquid column.
      return initialRng() < 0.25 ? 0 : 0.35 * initialRng();
    });
  } else {
    if (!Array.isArray(initial.fillFractions) ||
        initial.fillFractions.length !== radiiMM.length) {
      throw Error('Expected four initial fill fractions');
    }
    fractions = initial.fillFractions.map((v, i) =>
      number(v, 0, 0.6, `fill fraction ${i}`)
    );
  }

  const s = {
    phase: 'active',
    action_index: 0,       // public task wrapper owns incrementing this
    clicks: [],
    timeS: 0,
    form,
    environment,
    radiiMM,
    rackMM,
    liquidMM: fractions.map(f => f * G.tube.length),
    surfaceMM: initialSurfaceMM,
    contacts: [],
    lastControl: null,
    result: null
  };

  const radiiM = radiiMM.map(r => r * MM);
  const outerRadiiM = radiiMM.map(() => G.tube.outerRadius * MM);
  const tubeLengthM = G.tube.length * MM;
  const reservoir = reservoirSI(form);

  const totalVolumeM3 = totalLiquidVolumeM3({
    surfaceM: initialSurfaceMM * MM,
    tipM: tubeTipMM(rackMM) * MM,
    tubeLengthM,
    lengthsM: s.liquidMM.map(l => l * MM),
    radiiM,
    outerRadiiM,
    reservoir
  });

  const physical = {
    radiiM,
    outerRadiiM,
    tubeLengthM,
    totalVolumeM3,
    reservoir,
    sigmaNM,
    ...environment
  };

  let destroyed = false;

  function requireLive() {
    if (destroyed) throw Error('World destroyed');
  }

  function requireActive() {
    requireLive();
    if (s.phase !== 'active') throw Error('Session ended');
  }

  function synchronizeSurfaceAndContact() {
    const lengthsM = s.liquidMM.map(l => l * MM);
    const tipM = tubeTipMM(s.rackMM) * MM;

    const surfaceM = reservoirSurfaceM({
      totalVolumeM3, tipM, tubeLengthM,
      lengthsM, radiiM, outerRadiiM, reservoir
    });

    s.surfaceMM = surfaceM / MM;
    s.contacts = lengthsM.map(
      length => contactState(tipM, surfaceM, length)
    );
  }

  synchronizeSurfaceAndContact();

  /*
  Check identifiability at the physical lower stop for the ENTIRE
  permitted sigma interval, not just for the sampled target.

  A valid static measurement must:
  - remain connected to the reservoir;
  - fit inside the real tube;
  - lie on the native scale;
  - have a rise spanning several physical graduations.
  */
  const scale = scaleSpec(form);
  for (const endpointSigmaNM of [0.034, 0.078]) {
    const equilibrium = equilibriumSystemSI({
      ...physical,
      sigmaNM: endpointSigmaNM,
      tipM: tubeTipMM(G.rack.min) * MM
    });

    const reservoirCoordinate =
      equilibrium.surfaceM / MM - scale.zeroZMM;

    if (
      reservoirCoordinate < scale.minMM ||
      reservoirCoordinate > scale.maxMM
    ) {
      throw Error('Reservoir datum is not visible on the scale');
    }

    equilibrium.menisciM.forEach((z, i) => {
      const coordinate = z / MM - scale.zeroZMM;
      if (coordinate < scale.minMM || coordinate > scale.maxMM) {
        throw Error('Equilibrium meniscus is outside the scale');
      }
      if (equilibrium.risesM[i] / MM < 5 * scale.minorMM) {
        throw Error('Insufficient physical scale resolution');
      }
    });
  }

  /*
  Elapsed time is simulated, never wall-clock time.

  Turning takes a real, bounded mechanical duration. The bath and all
  columns evolve during that motion, rather than teleporting to a new
  equilibrium at the final rack position.
  */
  function integrate(seconds, destinationRackMM = s.rackMM) {
    if (seconds === 0) {
      if (destinationRackMM !== s.rackMM) {
        throw Error('Nonzero motion requires elapsed time');
      }
      return;
    }

    const startRack = s.rackMM;
    const startTime = s.timeS;
    const steps = Math.max(1, Math.ceil(seconds / MAX_STEP_S));
    const dt = seconds / steps;

    let lengthsM = s.liquidMM.map(l => l * MM);
    let previousRack = startRack;
    let result = null;

    for (let i = 1; i <= steps; i++) {
      const nextRack = startRack +
        (destinationRackMM - startRack) * i / steps;

      result = stepCapillarySI({
        ...physical,
        lengthsM,
        tip0M: tubeTipMM(previousRack) * MM,
        tip1M: tubeTipMM(nextRack) * MM,
        dt
      });

      lengthsM = result.lengthsM;
      previousRack = nextRack;
    }

    s.rackMM = destinationRackMM;
    s.liquidMM = lengthsM.map(l => l / MM);
    s.surfaceMM = result.surfaceM / MM;
    s.contacts = result.contacts;
    s.timeS = startTime + seconds;
  }

  function turn(id, turns) {
    requireActive();
    if (id !== 'rack') return false;

    number(
      turns,
      -G.rack.maxTurnsPerAction,
      G.rack.maxTurnsPerAction,
      'turns'
    );

    const requestedRack = s.rackMM + turns * G.rack.pitch;
    const destinationRack = clamp(
      requestedRack, G.rack.min, G.rack.max
    );
    const deliveredTurns =
      (destinationRack - s.rackMM) / G.rack.pitch;
    const seconds =
      Math.abs(deliveredTurns) / G.rack.turnsPerSecond;

    integrate(seconds, destinationRack);

    s.lastControl = {
      id,
      requestedTurns: turns,
      deliveredTurns,
      seconds,
      atLowerStop: s.rackMM === G.rack.min,
      atUpperStop: s.rackMM === G.rack.max
    };

    return true;
  }

  function press(_id) {
    requireActive();

    // There is no heater, electronic sensor, dispense button, virtual
    // wetting switch, or reset-to-equilibrium control on this apparatus.
    return false;
  }

  function advance(seconds) {
    requireActive();
    number(seconds, 0, 600, 'elapsed seconds');
    integrate(seconds);
  }

  function read() {
    requireLive();
    const geometry = capillaryGeometry(s);
    const spec = geometry.scale;

    /*
    This is trusted instrumentation metadata for tests/reference code.
    Do not expose it to the image-only agent.

    Coordinates remain continuous. The bracket describes neighbouring
    engraved ticks; it is NOT a synthetic digital measurement and does
    not quantize the rendered liquid height.
    */
    return {
      nativeReadout: s.form,
      scale: { ...spec },
      printed: {
        densityKgM3: s.environment.densityKgM3,
        gravityMS2: s.environment.gravityMS2,
        viscosityPaS: s.environment.viscosityPaS,
        boreRadiiMM: s.radiiMM.slice()
      },
      reservoir: readingAtScale(
        geometry.reservoir.surfaceZMM, spec
      ),
      tubes: geometry.tubes.map(tube => ({
        id: tube.id,
        boreLabel: tube.boreLabel,
        contact: tube.contact,
        meniscus: readingAtScale(tube.meniscusZMM, spec)
      }))
    };
  }

  function answer(a) {
    requireActive();

    // Public answer field: sigma, expressed in mN/m.
    // There is no target or relative-error field in the live state.
    const submitted = number(a?.sigma, 0.001, 1000, 'sigma in mN/m');
    const targetMNPerM = sigmaNM * 1000;
    const toleranceMNPerM = Math.max(1, 0.025 * targetMNPerM);
    const correct =
      Math.abs(submitted - targetMNPerM) <= toleranceMNPerM;

    s.result = {
      sigma: submitted,
      unit: 'mN/m',
      correct
    };
    s.phase = correct ? 'success' : 'failed';

    return { ...s.result };
  }

  function destroy() {
    destroyed = true;
  }

  return {
    state: s,
    turn,
    press,
    advance,
    read,
    answer,
    destroy
  };
}
