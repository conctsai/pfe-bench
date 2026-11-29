// thermal-expansion/geometry.js

export const FRONT = Object.freeze({
  horizontal: 12,
  vertical: 25,
  zoom: 1.35,
  target: [25, 65, 85],
});

export const DIM = Object.freeze({
  anchorX: -330,
  sampleY: 96,
  sampleZ: 90,
  rodRadius: 5,

  probePreload: 0.6,
  probeStroke: 3.0,
  probeSpringNPerMm: 0.12,
  probeBallRadius: 2.5,
  probeStemRadius: 1.7,

  targetTravelTurns: 0.75,
  zeroMinTurns: -0.125,
  zeroMaxTurns: 0.125,

  gaugeMinMm: -0.5,
  gaugeMaxMm: 2.5,
  gaugeMmPerTurn: 3.6,
  gaugeStartAngleRad: -150 * Math.PI / 180,

  bathHalfLength: 70,
  bathInnerRadius: 18,
  bathOuterRadius: 22,

  targetKnobRadius: 16,
  targetKnobDepth: 12,
  powerButtonRadius: 8,
  powerButtonDepth: 8,
  powerButtonStroke: 2,

  gaugeCaseRadius: 35,
  gaugeCaseDepth: 28,
  bezelInnerRadius: 30,
  bezelOuterRadius: 35,
  bezelDepth: 4,
});

export function layout(L0mm) {
  const referenceEndX = DIM.anchorX + L0mm;
  const centreX = DIM.anchorX + L0mm / 2;

  return {
    referenceEndX,
    centreX,
    probeRestX: referenceEndX - DIM.probePreload,
    guideFrontX: referenceEndX + 14,
    stemBackX: referenceEndX + 36,

    gaugeCentre: [referenceEndX + 46, 90, 139],
    gaugeFace: [referenceEndX + 46, 71.9, 139],
    zeroPivot: [referenceEndX + 46, 74, 139],

    consoleCentre: [centreX, -5, 30],
    targetPivot: [centreX + 65, -20, 66],
    powerPivot: [centreX - 75, -20, 64],
    thermometerCentre: [centreX - 8, 0, 64],
    thermometerFace: [centreX - 8, 0, 68.1],

    lengthPlate: [DIM.anchorX + 100, 67, 39],
  };
}

/*
Primitive schema:
  shape: "box" | "cylinder" | "ring" | "sphere"
  centre: [x,y,z]
  size, radius, length, innerRadius, outerRadius: exact geometry dimensions
  axis: cylinder/ring axis
  angleRad: rotation about that axis
  solid: participates in mechanical collision, default true
  actions: image-selected mechanical actions, if any

A ring is an actual annular cylinder, NOT a solid-cylinder picking envelope.
Fixed assemblies may overlap at intentional joints, guides and feedthroughs.
*/
export function mechanicalGeometry({
  L0mm,
  actualLengthMm,
  probeTipX,
  target01,
  zeroTurns,
  power,
  instrument,
}) {
  const p = layout(L0mm);
  const parts = [];

  function add(id, shape, centre, dimensions, extra = {}) {
    parts.push({
      id,
      shape,
      centre,
      solid: true,
      fixed: true,
      material: 'metal',
      ...dimensions,
      ...extra,
    });
  }

  const box = (id, size, centre, extra) =>
    add(id, 'box', centre, {size}, extra);

  const cylinder = (id, radius, length, centre, axis, extra) =>
    add(id, 'cylinder', centre, {radius, length, axis}, extra);

  const ring = (id, innerRadius, outerRadius, length, centre, axis, extra) =>
    add(id, 'ring', centre,
      {innerRadius, outerRadius, length, axis}, extra);

  // Ambient-datum frame; left clamp and right probe share this datum.
  box('frame', [L0mm + 130, 52, 18],
    [p.centreX, DIM.sampleY, 21], {material: 'black'});

  for (const [i, x] of [
    DIM.anchorX - 30, p.referenceEndX + 30,
  ].entries()) {
    box(`foot-${i}`, [70, 75, 12], [x, DIM.sampleY, 6],
      {material: 'rubber'});
  }

  box('left-post', [20, 24, 44],
    [DIM.anchorX - 12, DIM.sampleY, 52]);
  box('left-clamp', [24, 26, 32],
    [DIM.anchorX - 12, DIM.sampleY, DIM.sampleZ]);

  // The physical rod and its collision cylinder have precisely the same end.
  cylinder(
    'rod',
    DIM.rodRadius,
    actualLengthMm,
    [DIM.anchorX + actualLengthMm / 2, DIM.sampleY, DIM.sampleZ],
    'x',
    {material: 'steel'},
  );

  // Thermally insulated central oil-bath jacket.
  box('bath-support', [100, 34, 32],
    [p.centreX, DIM.sampleY, 46], {material: 'black'});
  box('bath-insulator', [90, 30, 6],
    [p.centreX, DIM.sampleY, 65], {material: 'white'});

  ring('bath-shell',
    DIM.bathInnerRadius, DIM.bathOuterRadius,
    2 * DIM.bathHalfLength,
    [p.centreX, DIM.sampleY, DIM.sampleZ], 'x',
    {material: 'blue'});

  for (const side of [-1, 1]) {
    ring(`bath-end-${side}`,
      DIM.rodRadius + 0.3, DIM.bathOuterRadius, 4,
      [p.centreX + side * (DIM.bathHalfLength + 2),
        DIM.sampleY, DIM.sampleZ],
      'x');
  }

  ring('bath-fluid',
    DIM.rodRadius, DIM.bathInnerRadius,
    2 * DIM.bathHalfLength,
    [p.centreX, DIM.sampleY, DIM.sampleZ], 'x',
    {material: 'liquid', solid: false});

  // Rod-contact thermometer bulb/thermowell.
  cylinder('thermowell', 2, 17,
    [p.centreX, DIM.sampleY, 103.5], 'z');

  // Right-hand spring follower and guide.
  box('probe-post', [24, 26, 44],
    [p.referenceEndX + 26, DIM.sampleY, 54]);
  ring('probe-guide', DIM.probeStemRadius + 0.15, 14, 24,
    [p.referenceEndX + 26, DIM.sampleY, DIM.sampleZ], 'x');

  box('gauge-bracket', [16, 20, 24],
    [p.referenceEndX + 34, DIM.sampleY, 111]);

  const ballCentreX = probeTipX + DIM.probeBallRadius;
  add('probe-ball', 'sphere',
    [ballCentreX, DIM.sampleY, DIM.sampleZ],
    {radius: DIM.probeBallRadius},
    {material: 'steel', fixed: false, motion: 'axial-contact'});

  const stemLength = p.stemBackX - ballCentreX;
  if (!(stemLength > 0)) throw Error('Probe stem geometry exhausted');

  cylinder('probe-stem',
    DIM.probeStemRadius, stemLength,
    [(ballCentreX + p.stemBackX) / 2, DIM.sampleY, DIM.sampleZ],
    'x',
    {fixed: false, motion: 'axial-contact'});

  cylinder('gauge-case',
    DIM.gaugeCaseRadius, DIM.gaugeCaseDepth,
    p.gaugeCentre, 'y', {material: 'black'});

  ring('zero',
    DIM.bezelInnerRadius, DIM.bezelOuterRadius, DIM.bezelDepth,
    p.zeroPivot, 'y',
    {
      actions: ['turn'],
      fixed: false,
      motion: 'bounded-rotation',
      angleRad: 2 * Math.PI * zeroTurns,
      limitsRad: [
        2 * Math.PI * DIM.zeroMinTurns,
        2 * Math.PI * DIM.zeroMaxTurns,
      ],
    });

  // Console: controls face upward on the standard Z-up bench.
  box('console', [200, 95, 60], p.consoleCentre,
    {material: 'black'});

  cylinder('target',
    DIM.targetKnobRadius, DIM.targetKnobDepth,
    p.targetPivot, 'z',
    {
      material: 'black',
      actions: ['turn'],
      fixed: false,
      motion: 'bounded-rotation',
      angleRad: 2 * Math.PI *
        (-DIM.targetTravelTurns / 2 + DIM.targetTravelTurns * target01),
      limitsRad: [
        -Math.PI * DIM.targetTravelTurns,
        Math.PI * DIM.targetTravelTurns,
      ],
    });

  cylinder('power',
    DIM.powerButtonRadius, DIM.powerButtonDepth,
    [
      p.powerPivot[0],
      p.powerPivot[1],
      p.powerPivot[2] - (power ? DIM.powerButtonStroke : 0),
    ],
    'z',
    {
      material: power ? 'blue' : 'black',
      actions: ['press'],
      fixed: false,
      motion: 'latching-translation',
      strokeMm: DIM.powerButtonStroke,
    });

  if (instrument === 'mechanical') {
    cylinder('thermometer-case', 28, 8,
      p.thermometerCentre, 'z', {material: 'black'});
  } else {
    box('thermometer-case', [65, 52, 8],
      p.thermometerCentre, {material: 'black'});
  }

  return parts;
}
