// SI throughout this module:
// length m, time s, density kg/m³, viscosity Pa·s, tension N/m.

export const STANDARD_GRAVITY = 9.80665;
export const CONTACT_EPS_M = 1e-10;
export const DRY_FILM_M = 1e-9;
export const MAX_STEP_S = 0.025;

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

function finite(x, name) {
  if (!Number.isFinite(x)) throw Error(`Non-finite ${name}`);
  return x;
}

function positive(x, name) {
  finite(x, name);
  if (x <= 0) throw Error(`Expected positive ${name}`);
  return x;
}

export function areaM2(radiusM) {
  positive(radiusM, 'radius');
  return Math.PI * radiusM * radiusM;
}

export function equilibriumRiseM({
  sigmaNM, densityKgM3, gravityMS2, radiusM, cosTheta = 1
}) {
  positive(sigmaNM, 'surface tension');
  positive(densityKgM3, 'density');
  positive(gravityMS2, 'gravity');
  positive(radiusM, 'bore radius');
  if (!(cosTheta > 0 && cosTheta <= 1)) {
    throw Error('This apparatus requires a wetting liquid');
  }

  return 2 * sigmaNM * cosTheta /
    (densityKgM3 * gravityMS2 * radiusM);
}

export function sigmaFromRiseNM({
  riseM, densityKgM3, gravityMS2, radiusM, cosTheta = 1
}) {
  finite(riseM, 'rise');
  positive(densityKgM3, 'density');
  positive(gravityMS2, 'gravity');
  positive(radiusM, 'bore radius');
  if (!(cosTheta > 0 && cosTheta <= 1)) throw Error('Invalid wetting');

  return riseM * densityKgM3 * gravityMS2 * radiusM /
    (2 * cosTheta);
}

// Sampson entrance resistance 3η/r³ is represented as an equivalent
// Poiseuille length: (8η/(πr⁴)) Le = 3η/r³.
export function entranceLengthM(radiusM) {
  positive(radiusM, 'radius');
  return 3 * Math.PI * radiusM / 8;
}

// K has units m/s.
export function mobilityMS({
  radiusM, densityKgM3, gravityMS2, viscosityPaS
}) {
  positive(radiusM, 'radius');
  positive(densityKgM3, 'density');
  positive(gravityMS2, 'gravity');
  positive(viscosityPaS, 'viscosity');

  return radiusM * radiusM * densityKgM3 * gravityMS2 /
    (8 * viscosityPaS);
}

/*
For a submerged open tip:

  d = reservoir surface - tube tip
  h = liquid length - d
  H = 2σ/(ρgr)
  Δp = ρg(H - h)

  dℓ/dt = K (H + d - ℓ)/(ℓ + Le)

The column length is measured in the moving tube frame.

For a detached, freely draining tip, equal unpinned upper/lower capillary
jumps cancel. The remaining driving head is gravity:

  dℓ/dt = -K ℓ/(ℓ + Le)

This is NOT continued attraction to a reservoir after contact is lost.
*/
export function columnRateMS({
  lengthM, tipM, surfaceM, radiusM,
  sigmaNM, densityKgM3, gravityMS2, viscosityPaS
}) {
  if (!(lengthM >= 0)) throw Error('Invalid liquid length');

  const K = mobilityMS({
    radiusM, densityKgM3, gravityMS2, viscosityPaS
  });
  const Le = entranceLengthM(radiusM);
  const connected = tipM <= surfaceM + CONTACT_EPS_M;

  const B = connected
    ? equilibriumRiseM({
        sigmaNM, densityKgM3, gravityMS2, radiusM
      }) + Math.max(0, surfaceM - tipM)
    : 0;

  return K * (B - lengthM) / (lengthM + Le);
}

/*
Exact fixed-boundary evolution of:

  dℓ/dt = K (B - ℓ)/(ℓ + Le),  B >= 0.

Let y = ℓ-B, c = B+Le, y(t)=y0 exp(-q). Then q is the unique root of:

  c q + y0 (1-exp(-q)) = K dt.

The bracketed solve cannot overshoot equilibrium or produce negative
length. It also handles an initially empty, immersed tube without a
singular 1/ℓ step.
*/
export function relaxColumnM(lengthM, B, K, Le, dt) {
  finite(lengthM, 'liquid length');
  finite(B, 'equilibrium column length');
  positive(K, 'mobility');
  positive(Le, 'entrance length');
  finite(dt, 'elapsed time');

  if (lengthM < 0 || B < 0 || dt < 0) {
    throw Error('Invalid relaxation arguments');
  }
  if (dt === 0 || lengthM === B) return lengthM;

  const y0 = lengthM - B;
  const c = B + Le;
  const rhs = K * dt;
  const derivativeMin = Math.min(c, lengthM + Le);
  const derivativeMax = Math.max(c, lengthM + Le);

  let lo = rhs / derivativeMax;
  let hi = rhs / derivativeMin;

  for (let i = 0; i < 44; i++) {
    const q = (lo + hi) / 2;
    const value = c * q + y0 * (-Math.expm1(-q));
    if (value < rhs) lo = q;
    else hi = q;
  }

  const q = (lo + hi) / 2;

  // This form is well-conditioned for an initially empty column.
  const next = lengthM + (B - lengthM) * (-Math.expm1(-q));
  return clamp(next, Math.min(lengthM, B), Math.max(lengthM, B));
}

export function liquidVolumeM3(lengthsM, radiiM) {
  if (lengthsM.length !== radiiM.length) throw Error('Tube count mismatch');
  return lengthsM.reduce(
    (sum, length, i) => sum + areaM2(radiiM[i]) * length, 0
  );
}

/*
External reservoir liquid excludes each tube's OUTER cylindrical
envelope. Liquid in the bores is then counted separately.

This avoids counting submerged bore liquid twice, and accounts for
water displaced when the carriage is lowered.
*/
export function totalLiquidVolumeM3({
  surfaceM, tipM, tubeLengthM, lengthsM, radiiM,
  outerRadiiM, reservoir
}) {
  if (radiiM.length !== outerRadiiM.length) {
    throw Error('Tube count mismatch');
  }
  const submerged = clamp(surfaceM - tipM, 0, tubeLengthM);
  const excludedArea = outerRadiiM.reduce(
    (sum, r) => sum + areaM2(r), 0
  );

  return reservoir.areaM2 * (surfaceM - reservoir.floorM) -
    excludedArea * submerged +
    liquidVolumeM3(lengthsM, radiiM);
}

/*
All tube tips share a carriage, and all tops remain above the bath rim.
The finite-reservoir volume equation therefore has this exact
piecewise-linear solution.
*/
export function reservoirSurfaceM({
  totalVolumeM3, tipM, tubeLengthM, lengthsM,
  radiiM, outerRadiiM, reservoir
}) {
  const excludedArea = outerRadiiM.reduce(
    (sum, r) => sum + areaM2(r), 0
  );
  const A = reservoir.areaM2;
  if (!(A > excludedArea)) throw Error('Invalid reservoir area');
  if (!(tipM + tubeLengthM > reservoir.rimM)) {
    throw Error('Tube tops must remain above the reservoir');
  }

  const externalVolume = totalVolumeM3 -
    liquidVolumeM3(lengthsM, radiiM);
  const noImmersionSurface = reservoir.floorM + externalVolume / A;

  const surface = noImmersionSurface <= tipM
    ? noImmersionSurface
    : (
        externalVolume + A * reservoir.floorM -
        excludedArea * tipM
      ) / (A - excludedArea);

  if (!(surface > reservoir.floorM && surface < reservoir.rimM)) {
    throw Error('Reservoir emptied or overflowed');
  }
  return surface;
}

export function contactState(tipM, surfaceM, lengthM) {
  const depth = surfaceM - tipM;
  if (depth > CONTACT_EPS_M) return 'submerged';
  if (depth >= -CONTACT_EPS_M) return 'surface-contact';
  return lengthM > DRY_FILM_M ? 'detached-wet' : 'dry';
}

/*
One coupled substep.

- Fixed-boundary column evolution is analytic.
- The common finite bath is coupled at the temporal midpoint.
- Rack motion is linear during this substep.
- Liquid volume is conserved algebraically, including returned drainage.
- MAX_STEP_S bounds contact-event timing error during rack motion.
*/
export function stepCapillarySI({
  lengthsM, radiiM, outerRadiiM,
  tip0M, tip1M, tubeLengthM,
  totalVolumeM3, reservoir,
  sigmaNM, densityKgM3, gravityMS2, viscosityPaS,
  dt
}) {
  if (!(dt >= 0 && dt <= MAX_STEP_S * (1 + 1e-9))) {
    throw Error('Capillary substep exceeds its bound');
  }

  const n = lengthsM.length;
  if (n !== radiiM.length || n !== outerRadiiM.length) {
    throw Error('Tube count mismatch');
  }

  const common = {
    totalVolumeM3, tubeLengthM, radiiM, outerRadiiM, reservoir
  };

  if (dt === 0) {
    const surfaceM = reservoirSurfaceM({
      ...common, tipM: tip1M, lengthsM
    });
    return {
      lengthsM: lengthsM.slice(),
      surfaceM,
      contacts: lengthsM.map(l => contactState(tip1M, surfaceM, l))
    };
  }

  const tipMidM = (tip0M + tip1M) / 2;
  const H = radiiM.map(radiusM => equilibriumRiseM({
    sigmaNM, densityKgM3, gravityMS2, radiusM
  }));
  const K = radiiM.map(radiusM => mobilityMS({
    radiusM, densityKgM3, gravityMS2, viscosityPaS
  }));
  const Le = radiiM.map(entranceLengthM);

  let next = lengthsM.slice();

  // Coupling is weak: total bore area is tiny compared with bath area.
  // Still converge it rather than assuming an infinite reservoir.
  for (let iteration = 0; iteration < 12; iteration++) {
    const midpointLengths = lengthsM.map(
      (l, i) => (l + next[i]) / 2
    );
    const surfaceMidM = reservoirSurfaceM({
      ...common, tipM: tipMidM, lengthsM: midpointLengths
    });

    const connected = tipMidM <= surfaceMidM + CONTACT_EPS_M;
    const depthM = Math.max(0, surfaceMidM - tipMidM);

    const candidate = lengthsM.map((length, i) => {
      const B = connected ? H[i] + depthM : 0;

      // This apparatus has ample headroom. Do not silently clip a
      // physically overflowing column into a fake equilibrium.
      if (B >= tubeLengthM) throw Error('Capillary would overflow');

      const value = relaxColumnM(length, B, K[i], Le[i], dt);
      return !connected && value < DRY_FILM_M ? 0 : value;
    });

    const error = Math.max(
      ...candidate.map((l, i) => Math.abs(l - next[i]))
    );
    next = candidate;
    if (error < 1e-12) break;
    if (iteration === 11) throw Error('Bath coupling did not converge');
  }

  if (next.some(l => !Number.isFinite(l) || l < 0 || l >= tubeLengthM)) {
    throw Error('Invalid liquid column');
  }

  const surfaceM = reservoirSurfaceM({
    ...common, tipM: tip1M, lengthsM: next
  });

  return {
    lengthsM: next,
    surfaceM,
    contacts: next.map(l => contactState(tip1M, surfaceM, l))
  };
}

// Used for private apparatus validation, never as a displayed reading.
export function equilibriumSystemSI({
  radiiM, outerRadiiM, tipM, tubeLengthM,
  totalVolumeM3, reservoir,
  sigmaNM, densityKgM3, gravityMS2
}) {
  const H = radiiM.map(radiusM => equilibriumRiseM({
    sigmaNM, densityKgM3, gravityMS2, radiusM
  }));

  let surfaceM = reservoir.floorM +
    totalVolumeM3 / reservoir.areaM2;

  for (let i = 0; i < 24; i++) {
    const lengthsM = H.map(h => h + surfaceM - tipM);
    if (lengthsM.some(l => l <= 0 || l >= tubeLengthM)) {
      throw Error('Invalid submerged equilibrium');
    }

    const nextSurface = reservoirSurfaceM({
      totalVolumeM3, tipM, tubeLengthM, lengthsM,
      radiiM, outerRadiiM, reservoir
    });

    if (Math.abs(nextSurface - surfaceM) < 1e-13) {
      surfaceM = nextSurface;
      break;
    }
    surfaceM = nextSurface;
  }

  if (tipM > surfaceM) throw Error('Equilibrium tip is not submerged');

  return {
    surfaceM,
    risesM: H,
    lengthsM: H.map(h => h + surfaceM - tipM),
    menisciM: H.map(h => h + surfaceM)
  };
}
