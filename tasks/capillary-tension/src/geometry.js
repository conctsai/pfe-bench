// All dimensions in this module are millimetres.
// Rendering, rigid collision envelopes, travel stops, scale calibration,
// and the SI physics adapter consume these same dimensions.

export const MM = 1e-3;
export const FORMS = Object.freeze(['meter-stick', 'optical-reticle']);

function freeze(o) {
  Object.freeze(o);
  for (const value of Object.values(o)) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
      freeze(value);
    }
  }
  return o;
}

export const G = freeze({
  tube: {
    x: [-72, -24, 24, 72],
    y: -8,
    length: 160,
    outerRadius: 2.8,
    radiusMin: 0.350,
    radiusMax: 0.740,
    tipAtRackZero: 32,
    collarBelowTop: 18,
    collarLength: 8,
    collarRadius: 5
  },

  rack: {
    min: 0,
    max: 72,
    pitch: 2,                 // mm / revolution
    turnsPerSecond: 1,
    maxTurnsPerAction: 20,
    screwX: 100,
    screwY: 48,
    screwRadius: 3,
    nutInnerRadius: 3.2,
    nutOuterRadius: 8,
    nutLength: 8,
    stopThickness: 4,
    stopRadius: 10,
    knobZ: 282,
    knobRadius: 12,
    knobLength: 8
  },

  reservoir: {
    innerWidth: 220,
    innerDepth: 68,
    floorZ: 24,
    rimZ: 84,
    wall: 4,
    floorThickness: 4
  },

  scale: {
    zeroZ: 24,

    stick: {
      x: -99,
      faceY: -8,
      width: 18,
      thickness: 2,
      min: 0,
      max: 160,
      minor: 1,
      major: 10
    },

    reticle: {
      faceY: -8,
      thickness: 1,
      slotHalfWidth: 4,       // clear slot exceeds tube outer radius
      stripWidth: 6,
      min: 0,
      max: 130,
      minor: 0.2,
      major: 1
    }
  }
});

export function frontFor(form) {
  if (!FORMS.includes(form)) throw Error('Unknown capillary mount');
  return form === 'meter-stick'
    ? {
        horizontal: 10, vertical: 13, zoom: 2.15,
        target: [0, 0, 143]
      }
    : {
        horizontal: 12, vertical: 16, zoom: 2.2,
        target: [0, 0, 145]
      };
}

export const FRONT = frontFor('meter-stick');

export function tubeTipMM(rackMM) {
  return G.tube.tipAtRackZero + rackMM;
}

export function carriageZMM(rackMM) {
  return tubeTipMM(rackMM) +
    G.tube.length - G.tube.collarBelowTop;
}

export function rackStopsMM() {
  const halfNut = G.rack.nutLength / 2;
  const halfStop = G.rack.stopThickness / 2;
  const minimumCentre = carriageZMM(G.rack.min);
  const maximumCentre = carriageZMM(G.rack.max);

  return {
    minimumCentre,
    maximumCentre,
    lowerFace: minimumCentre - halfNut,
    upperFace: maximumCentre + halfNut,
    lowerCentre: minimumCentre - halfNut - halfStop,
    upperCentre: maximumCentre + halfNut + halfStop
  };
}

export function scaleSpec(form) {
  if (!FORMS.includes(form)) throw Error('Unknown capillary mount');
  const q = form === 'meter-stick' ? G.scale.stick : G.scale.reticle;

  return {
    form,
    unit: 'mm',
    zeroZMM: G.scale.zeroZ,
    minMM: q.min,
    maxMM: q.max,
    minorMM: q.minor,
    majorMM: q.major,
    faceYMM: q.faceY
  };
}

export function scaleTicks(form) {
  const q = scaleSpec(form);
  const ticks = [];
  const count = Math.round((q.maxMM - q.minMM) / q.minorMM);
  const majorEvery = Math.round(q.majorMM / q.minorMM);

  for (let i = 0; i <= count; i++) {
    const value = Number((q.minMM + i * q.minorMM).toFixed(6));
    const major = i % majorEvery === 0;
    ticks.push({
      valueMM: value,
      zMM: q.zeroZMM + value,
      major,
      label: major ? String(value) : null
    });
  }
  return ticks;
}

// Physical reticle strips flank each tube. Their front faces are in the
// tube-axis Y plane, rather than on a screen-space overlay.
export function reticleStripsMM() {
  const q = G.scale.reticle;
  const height = q.max - q.min;
  const offset = q.slotHalfWidth + q.stripWidth / 2;
  const strips = [];

  for (let i = 0; i < G.tube.x.length; i++) {
    for (const side of [-1, 1]) {
      strips.push({
        id: `reticle-${i}-${side < 0 ? 'left' : 'right'}`,
        size: [q.stripWidth, q.thickness, height],
        center: [
          G.tube.x[i] + side * offset,
          q.faceY + q.thickness / 2,
          G.scale.zeroZ + (q.min + q.max) / 2
        ]
      });
    }
  }
  return strips;
}

// These strips extend from the reservoir floor above its rim. Their
// displaced volume therefore subtracts a constant horizontal area.
// The ruler and the reticle strips enter the reservoir from its floor.
export function fixedImmersedAreaMM2(form) {
  if (form === 'meter-stick') return G.scale.stick.width * G.scale.stick.thickness;
  if (form !== 'optical-reticle') throw Error('Unknown capillary mount');
  return reticleStripsMM().reduce(
    (sum, b) => sum + b.size[0] * b.size[1], 0
  );
}

export function reservoirSI(form) {
  return {
    areaM2: (
      G.reservoir.innerWidth * G.reservoir.innerDepth -
      fixedImmersedAreaMM2(form)
    ) * MM * MM,
    floorM: G.reservoir.floorZ * MM,
    rimM: G.reservoir.rimZ * MM
  };
}

function box(id, size, center, material, extra = {}) {
  return { id, shape: 'box', size, center, material, ...extra };
}

function cylinder(id, radius, length, center, material, extra = {}) {
  return {
    id, shape: 'cylinder', axis: 'z',
    radius, length, center, material, ...extra
  };
}

function annulus(
  id, innerRadius, outerRadius, length, center, material, extra = {}
) {
  return {
    id, shape: 'annulus', axis: 'z',
    innerRadius, outerRadius, length, center, material, ...extra
  };
}

export function staticBodiesMM(form) {
  if (!FORMS.includes(form)) throw Error('Unknown capillary mount');

  const r = G.reservoir;
  const stops = rackStopsMM();
  const bodies = [
    box('base', [340, 150, 20], [0, 25, 10], 'black'),

    box(
      'reservoir-floor',
      [r.innerWidth + 2 * r.wall, r.innerDepth + 2 * r.wall,
       r.floorThickness],
      [0, 0, r.floorZ - r.floorThickness / 2],
      'glass'
    ),

    ...[-1, 1].map(side => box(
      `reservoir-side-${side}`,
      [r.wall, r.innerDepth + 2 * r.wall, r.rimZ - r.floorZ],
      [
        side * (r.innerWidth / 2 + r.wall / 2),
        0,
        (r.floorZ + r.rimZ) / 2
      ],
      'glass'
    )),

    ...[-1, 1].map(side => box(
      `reservoir-front-back-${side}`,
      [r.innerWidth, r.wall, r.rimZ - r.floorZ],
      [
        0,
        side * (r.innerDepth / 2 + r.wall / 2),
        (r.floorZ + r.rimZ) / 2
      ],
      'glass'
    )),

    ...[-1, 1].map(side => cylinder(
      `frame-post-${side}`, 7, 270, [side * 140, 40, 155], 'steel'
    )),

    ...[-1, 1].map(side => box(
      `frame-foot-${side}`, [38, 45, 8], [side * 140, 40, 24], 'black'
    )),

    cylinder(
      'lead-screw',
      G.rack.screwRadius,
      G.rack.knobZ - 160,
      [
        G.rack.screwX, G.rack.screwY,
        (G.rack.knobZ + 160) / 2
      ],
      'steel',
      { threadPitchMM: G.rack.pitch }
    ),

    cylinder('guide-rail', 5, 110, [118, 48, 215], 'steel'),

    annulus(
      'lower-travel-stop', G.rack.nutInnerRadius,
      G.rack.stopRadius, G.rack.stopThickness,
      [G.rack.screwX, G.rack.screwY, stops.lowerCentre],
      'black'
    ),

    annulus(
      'upper-travel-stop', G.rack.nutInnerRadius,
      G.rack.stopRadius, G.rack.stopThickness,
      [G.rack.screwX, G.rack.screwY, stops.upperCentre],
      'black'
    ),

    ...[160, 264].flatMap(z => [
      annulus(
        `screw-bearing-${z}`, 3.2, 8, 6,
        [100, 48, z], 'metal'
      ),
      box(
        `bearing-bracket-${z}`, [34, 18, 8],
        [124, 48, z], 'black'
      )
    ])
  ];

  if (form === 'meter-stick') {
    const q = G.scale.stick;
    bodies.push(
      box(
        'meter-stick',
        [q.width, q.thickness, q.max - q.min + 4],
        [
          q.x, q.faceY + q.thickness / 2,
          G.scale.zeroZ + (q.min + q.max) / 2
        ],
        'wood',
        { calibration: scaleSpec(form) }
      ),
      box('ruler-bracket-arm', [43, 10, 6], [-119, 40, 181], 'black'),
      box('ruler-bracket-finger', [8, 45, 6], [-99, 16.5, 181], 'black')
    );
  } else {
    for (const strip of reticleStripsMM()) {
      bodies.push(box(
        strip.id, strip.size, strip.center, 'reticle-glass',
        { calibration: scaleSpec(form) }
      ));
    }

    // A compact fixed C-form support; it is not carried by the screw.
    bodies.push(
      box('reticle-fixed-crossbar', [205, 7, 6], [0, 1, 158], 'black'),
      box('reticle-left-bracket', [8, 36, 60], [-106, 18, 132], 'black'),
      box('reticle-right-bracket', [8, 36, 60], [106, 18, 132], 'black')
    );
  }

  return bodies;
}

export function movingBodiesMM(s) {
  const tip = tubeTipMM(s.rackMM);
  const z = carriageZMM(s.rackMM);

  const bodies = [
    box(
      'carriage-crosshead', [192, 16, 12], [0, 20, z], 'blue',
      { motion: 'rack' }
    ),
    box(
      'carriage-drive-arm', [14, 21, 8], [100, 30.5, z], 'blue',
      { motion: 'rack' }
    ),
    annulus(
      'drive-nut', G.rack.nutInnerRadius, G.rack.nutOuterRadius,
      G.rack.nutLength, [100, 48, z], 'bronze',
      { motion: 'rack' }
    ),
    annulus(
      'guide-bushing', 5.1, 9, 8, [118, 48, z], 'bronze',
      { motion: 'rack' }
    ),
    box(
      'bushing-link', [5, 8, 6], [108.5, 48, z], 'blue',
      { motion: 'rack' }
    ),

    // A real rotary control, not a padded invisible hit volume.
    cylinder(
      'rack-knob', G.rack.knobRadius, G.rack.knobLength,
      [100, 48, G.rack.knobZ], 'black',
      {
        control: 'rack',
        actions: ['turn'],
        angleRad: 2 * Math.PI * s.rackMM / G.rack.pitch
      }
    )
  ];

  s.radiiMM.forEach((radius, i) => {
    bodies.push(
      annulus(
        `tube-${i}`, radius, G.tube.outerRadius, G.tube.length,
        [G.tube.x[i], G.tube.y, tip + G.tube.length / 2],
        'glass',
        { motion: 'rack' }
      ),
      annulus(
        `tube-collar-${i}`,
        G.tube.outerRadius, G.tube.collarRadius, G.tube.collarLength,
        [G.tube.x[i], G.tube.y, z],
        'metal',
        { motion: 'rack' }
      ),
      box(
        `tube-arm-${i}`, [8, 15, 6], [G.tube.x[i], 4.5, z],
        'blue', { motion: 'rack' }
      )
    );
  });

  return bodies;
}

export function capillaryGeometry(s) {
  const tip = tubeTipMM(s.rackMM);
  const q = scaleSpec(s.form);

  const tubes = s.radiiMM.map((radius, i) => {
    const length = s.liquidMM[i];
    const hasLiquid = length > 0;
    const meniscusZ = hasLiquid ? tip + length : null;

    return {
      id: `tube-${i}`,
      xMM: G.tube.x[i],
      yMM: G.tube.y,
      radiusMM: radius,
      outerRadiusMM: G.tube.outerRadius,
      tipZMM: tip,
      topZMM: tip + G.tube.length,
      liquidLengthMM: length,
      meniscusZMM: meniscusZ,
      scaleCoordinateMM: hasLiquid ? meniscusZ - q.zeroZMM : null,
      contact: s.contacts[i],

      // Use this actual world-space cylinder and interface position.
      // No magnification is applied to geometry.
      liquid: hasLiquid ? {
        radiusMM: radius,
        baseZMM: tip,
        topZMM: meniscusZ,
        interface: 'effective-meniscus-plane'
      } : null,

      boreLabel: `r = ${radius.toFixed(3)} mm`,
      boreLabelAnchorMM: [
        G.tube.x[i], G.tube.y - G.tube.collarRadius - 0.2,
        carriageZMM(s.rackMM) + 10
      ]
    };
  });

  return {
    units: 'mm',
    form: s.form,
    scale: q,
    rigidBodies: [...staticBodiesMM(s.form), ...movingBodiesMM(s)],
    reservoir: {
      surfaceZMM: s.surfaceMM,
      floorZMM: G.reservoir.floorZ,
      widthMM: G.reservoir.innerWidth,
      depthMM: G.reservoir.innerDepth,
      scaleCoordinateMM: s.surfaceMM - q.zeroZMM
    },
    tubes,
    engraving: [
      'CAPILLARY',
      `ρ = ${s.environment.densityKgM3.toFixed(0)} kg/m³`,
      `g = ${s.environment.gravityMS2.toFixed(5)} m/s²`,
      `η = ${(1000 * s.environment.viscosityPaS).toFixed(1)} mPa·s`,
      `${G.rack.pitch.toFixed(2)} mm/rev`,
      'mm'
    ]
  };
}

// Geometric checks useful to the renderer's private audit().
// None of these values is an extra agent-facing sensor.
export function auditCapillaryGeometry(s) {
  const g = capillaryGeometry(s);
  const stops = rackStopsMM();
  const nutZ = carriageZMM(s.rackMM);

  return {
    units: 'mm',
    rackMM: s.rackMM,
    travelMM: [G.rack.min, G.rack.max],
    stopClearanceMM: {
      lower: nutZ - G.rack.nutLength / 2 - stops.lowerFace,
      upper: stops.upperFace - (nutZ + G.rack.nutLength / 2)
    },
    minimumTipFloorClearanceMM:
      tubeTipMM(G.rack.min) - G.reservoir.floorZ,
    tubes: g.tubes.map(t => ({
      id: t.id,
      boreRadiusMM: t.radiusMM,
      collisionBoreRadiusMM: t.radiusMM,
      tipZMM: t.tipZMM,
      topZMM: t.topZMM,
      renderedMeniscusZMM: t.meniscusZMM
    })),
    scale: g.scale,
    reservoirSurfaceZMM: g.reservoir.surfaceZMM
  };
}
