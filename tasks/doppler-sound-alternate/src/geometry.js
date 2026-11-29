// Millimetres, Z-up. Trolley x is its acoustic front plane and chassis centre.
// Source and mobile acoustic faces oppose one another along X.
const freeze = o => {
 Object.values(o).forEach(v => {
  if (v && typeof v === 'object') freeze(v);
 });
 return Object.freeze(o);
};

export const G = freeze({
 taskId: 'doppler-sound',
 sourceHz: 40000,
 speedMin: .45,
 speedMax: 3.4,
 speedPitch: .5,
 speedDefault: 1.5,
 gateS: .1,
 acceleration: 24,                  // m/s², acceleration and service braking
 frequencyResolution: .1,
 encoderResolution: .001,
 cMin: 306,
 cMax: 372,
 xMin: 180,
 xMax: 2620,
 initialXMin: 500,
 initialXMax: 1900,
 initialX: 1250
});

// Optional optical readout. These fixed millimetre dimensions do not alter G.
export const RULER = freeze({
 xMin: 0, xMax: 2800, quantumMm: 1, labelledEveryMm: 50,
 nearY: -169, farY: -207, surfaceZ: 116, markZ: 116.18,
 pointerBaseY: -153, pointerTipY: -167, pointerHalfWidth: 4,
 tickLengths: {unit: 3.5, five: 6, ten: 9, fifty: 14, hundred: 18},
 tickWidths: {unit: .18, five: .24, ten: .34, fifty: .7, hundred: .8}
});

export const FRONT = freeze({
 horizontal: 12, vertical: 36, zoom: .47, target: [1330, -90, 70]
});
