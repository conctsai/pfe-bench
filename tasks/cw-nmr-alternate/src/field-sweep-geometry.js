// mm, XYZ, Z-up. DC and sweep fields are along X; RF B1 is along Z.
// This layout is used by the field calculation, drawing, travel stops and audit.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};

export const S = freeze({
 design: 'field-sweep',
 fieldMin: .26, fieldMax: .46, fieldPitch: .025, fieldTauS: .12,
 frequencyMin: 3, frequencyMax: 26, frequencyPitch: 2.5,
 amplitudeMin: 0, amplitudeMax: 4, amplitudePitch: 1, // A, peak command
 rateMin: .25, rateMax: 2, ratePitch: .25,          // Hz
 cursorPitch: .25,                               // fraction of one acquisition
 driveUT: 8, T1: .015,
 couplingTauS: .8, detectorTauS: .002, hallTauS: .0008,
 ammeterTauS: .045, maxDtS: .0005, samples: 512,
 voltageLimit: 24, inductanceH: .028, // coils plus series smoothing choke
 copperResistivity: 1.72e-8,
 digits: {fieldT: 5, frequencyMHz: 3, signalMV: 2},
 bench: {size: [1400, 500, 20], pos: [700, 0, 0]},
 magnet: {
  center: [280, 65, 235], poleFace: 42, poleRadius: 62,
  legX: [160, 400], poleX: [226, 334], stemX: [201, 359], dcCoilX: [197, 363],
  sampleRadius: 4, sampleLength: 80,
  rfInner: 6.2, rfOuter: 8.1, rfLength: 39,
  hallOffset: [0, 11, 0], hallSize: [2, 1.5, 9],
 },
 // Two series pancake coils, 180 actual circular turns per coil. The average
 // radius equals their separation (Helmholtz geometry). 0.85 mm winding pitch.
 sweepCoil: {
  centerX: 25, meanRadius: 50, radialLayers: 10, axialTurns: 18,
  pitch: .85, wireRadius: .4,
 },
 radio: {pos: [595, 30, 198], size: [250, 260, 356], faceY: -100},
 scope: {pos: [1000, 30, 198], size: [510, 260, 356], faceY: -100},
 driver: {pos: [280, -150, 75], size: [330, 150, 130], faceY: -225},
 controls: {
  field:     {pos: [595, -109, 90], radius: 24, faceY: -100},
  frequency: {pos: [620, -109, 245], radius: 24, faceY: -100},
  power:     {pos: [520, -105, 245], radius: 9, faceY: -100, button: true},
  sweep:     {pos: [151, -230, 48], radius: 9, faceY: -225, button: true},
  amplitude: {pos: [240, -234, 48], radius: 18, faceY: -225},
  rate:      {pos: [360, -234, 48], radius: 18, faceY: -225},
  hold:      {pos: [803, -105, 63], radius: 10, faceY: -100, button: true},
  cursorA:   {pos: [942, -109, 63], radius: 18, faceY: -100},
  cursorB:   {pos: [1090, -109, 63], radius: 18, faceY: -100},
 }
});

export const SWEEP_FRONT = freeze({
 horizontal: 8, vertical: 23, zoom: .98, target: [685, -15, 172]
});
export const sweepMeterView = () => ({horizontal: 0, vertical: 3, zoom: 1.83, target: [868, -101, 210]});
export const sweepScopeView = () => ({horizontal: 0, vertical: 2, zoom: 2.5, target: [1000, -101, 218]});
export const sweepMagnetView = () => ({horizontal: 2, vertical: 10, zoom: 3.4, target: [280, 45, 243]});
export const sweepDriverView = () => ({horizontal: 0, vertical: 5, zoom: 3.65, target: [280, -226, 78]});

export const KNOBS = freeze({
 field: {key: 'setFieldT', min: S.fieldMin, max: S.fieldMax, pitch: S.fieldPitch},
 frequency: {key: 'frequencyMHz', min: S.frequencyMin, max: S.frequencyMax, pitch: S.frequencyPitch},
 amplitude: {key: 'amplitudeA', min: 0, max: S.amplitudeMax, pitch: S.amplitudePitch},
 rate: {key: 'rateHz', min: S.rateMin, max: S.rateMax, pitch: S.ratePitch},
 cursorA: {key: 'cursorA', min: 0, max: 1, pitch: S.cursorPitch},
 cursorB: {key: 'cursorB', min: 0, max: 1, pitch: S.cursorPitch},
});

export function coilTurns() {
 const c = S.sweepCoil, rings = [];
 for (const side of [-1, 1]) for (let a = 0; a < c.axialTurns; a++)
  for (let r = 0; r < c.radialLayers; r++) rings.push({
   x: side * (c.centerX + (a - (c.axialTurns - 1) / 2) * c.pitch),
   radius: c.meanRadius + (r - (c.radialLayers - 1) / 2) * c.pitch
  });
 return rings;
}

export function apparatusClearances() {
 const c = S.sweepCoil, m = S.magnet;
 const near = c.centerX - (c.axialTurns - 1) * c.pitch / 2 - c.wireRadius;
 const far = c.centerX + (c.axialTurns - 1) * c.pitch / 2 + c.wireRadius;
 const clearances = {
  sweepWireToWire: c.pitch - 2 * c.wireRadius,
  sampleToRFCollar: 4.8 - m.sampleRadius,
  sweepBobbinToPole: m.poleFace - (c.centerX + 8.1 + .325),
  dcCoilToPole: m.poleX[0] - 12 - (m.dcCoilX[0] + 16),
  dcCoilToLeg: m.dcCoilX[0] - 16 - (m.legX[0] + 20),
  sweepBobbinToRF: c.centerX - 8.1 - .325 - m.rfOuter,
  sweepToPole: m.poleFace - far,
  sweepToRF: near - m.rfOuter,
  sweepToSample: near - m.sampleRadius,
  sampleToRF: m.rfInner - m.sampleRadius,
  hallToRF: m.hallOffset[1] - m.hallSize[1] / 2 - m.rfOuter,
 };
 const entries = Object.entries(S.controls);
 for (const [id, p] of entries) if (!p.button)
  clearances[id + 'ToPanel'] = p.faceY - (p.pos[1] + 3.5);
 for (let i = 0; i < entries.length; i++) for (let j = i + 1; j < entries.length; j++) {
  const [a, p] = entries[i], [b, q] = entries[j];
  if (Math.abs(p.pos[1] - q.pos[1]) < 12)
   clearances[a + 'To' + b] = Math.hypot(p.pos[0] - q.pos[0], p.pos[2] - q.pos[2]) - p.radius - q.radius - 1.2;
 }
 return clearances;
}
