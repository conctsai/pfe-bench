// Millimetres, Z-up. Specimen-local X is the plane tangent, Y its normal.
const freeze = o => {
 if (o && typeof o === 'object' && !Object.isFrozen(o)) {
  Object.values(o).forEach(freeze);
  Object.freeze(o);
 }
 return o;
};
const frequencyGHz = 10.525;

export const G = freeze({
 frequencyGHz,
 lambdaMM: 299.792458 / frequencyGHz,
 crystalMin: -15, crystalMax: 75, crystalPitch: 4,
 receiverMin: -10, receiverMax: 145, receiverPitch: 8,
 dMin: 24, dMax: 43,
 widthMin: 150, widthMax: 175,
 amplitudeMinMV: 70, amplitudeMaxMV: 90,
 leakWidthDeg: 8,
 signalResolutionMV: 0.1,
 angleResolutionDeg: 0.1,
 toleranceMM: 0.65,
 toleranceFraction: 0.022,
 encoders: {
  crystal: {gain: 1.043, quadratic: 0.00045, backlash: 0.22},
  receiver: {gain: 0.962, quadratic: -0.00018, backlash: 0.30}
 },
 detector: {
  tau: 0.18, monitorTau: 0.08, saturationMV: 45,
  sourceResistanceKOhm: 2.2, calibrationMV: 24,
  railMV: 39.9, noiseBoundMV: 0.025,
  loadsKOhm: [100, 10, 1]
 },
 bridge: {
  probeMV: 20, loMV: 9, cellMin: 0, cellMax: 120, cellPitch: 10,
  pathMin: 0, pathMax: 40, pathPitch: 2, backlashMM: 0.03,
  anchor: [340, 180, 210]
 },
 polarizationMin: -90, polarizationMax: 90, polarizationPitch: 12,
 attenuationMin: 0, attenuationMax: 30, attenuationPitch: 3,

 pivot: [600, 0, 210],
 bench: {size: [1400, 1950, 36], center: [600, 0, -18]},
 bath: {innerRadius: 550, outerRadius: 556, bottom: 12, top: 284},
 sample: {
  height: 110,
  wireRadius: 0.3,
  wirePitch: 10,
  frameRadius: 1.2,
  dielectricThickness: 1.2
 },
 // Sample bottom is z=155; all frame rails fit INSIDE W × height.
 crystalMount: {radius: 164, z: 150, thickness: 10},
 spindle: {radius: 22, bottom: 12, top: 145},
 receiverHub: {innerRadius: 28, outerRadius: 45, z: 58, thickness: 10},
 receiverArm: {
  z: 58, thickness: 10, width: 26,
  innerRadius: 45, outerRadius: 510
 },
 horn: {
  mouthWidth: 96, mouthHeight: 76,
  throatWidth: 32, throatHeight: 32,
  length: 155, wall: 2
 },
 // Source extends backward (-X); receiver extends outward from its aperture.
 source: {mouth: [260, 0, 210], direction: [1, 0, 0]},
 receiverRadius: 355,
 console: {
  size: [430, 370, 90], center: [870, -760, 51],
  crystalControl: [825, -685, 101],
  receiverControl: [915, -685, 101],
  powerControl: [1000, -685, 101], sampleControl: [750, -685, 101],
  polarizationControl: [750, -772, 101],
  attenuationControl: [840, -772, 101],
  loadControl: [930, -772, 101],
  pathControl: [1010, -772, 101],
  cellControl: [750, -850, 101],
  crystalStopControl: [840, -850, 101],
  receiverStopControl: [930, -850, 101]
 }
});

export const FRONT = freeze({
 horizontal: 18, vertical: 48, zoom: 0.54, target: [600, -260, 110]
});

// No specimen dimensions are properties of the serializable world state.
const specimens = new WeakMap();
const poses = new WeakMap();

export function setSpecimen(state, specimen) {
 if (specimens.has(state)) throw Error('Specimen already installed');
 const stored = freeze({
  ...specimen,
  planeOffsets: Array.from(
   {length: specimen.N},
   (_, i) => (i - (specimen.N - 1) / 2) * specimen.d
  )
 });
 specimens.set(state, stored);
 return stored;
}

export function getSpecimen(state) {
 const specimen = specimens.get(state);
 if (!specimen) throw Error('Specimen unavailable');
 return specimen;
}

export function deleteSpecimen(state) {
 specimens.delete(state);
 poses.delete(state);
}

export function setPose(state, pose) { poses.set(state, {...pose}); }
export function getPose(state) {
 return poses.get(state) ?? {crystal: state.crystalDeg, receiver: state.receiverDeg, roll: 0};
}

// Renderer helper: local horn +X is its outward propagation direction.
// The receiver faces inward, so its body extends along -direction.
export function receiverPose(state) {
 const a = getPose(state).receiver * Math.PI / 180;
 const c = Math.cos(a), s = Math.sin(a);
 return {
  mouth: [
   G.pivot[0] + G.receiverRadius * c,
   G.pivot[1] + G.receiverRadius * s,
   G.pivot[2]
  ],
  direction: [-c, -s, 0],
  yaw: a + Math.PI
 };
}
