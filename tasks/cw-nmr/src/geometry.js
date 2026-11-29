// Coordinates and box sizes: mm, XYZ, Z-up. All positions are absolute.
// Static field is along X; the sample tube and transverse RF coil are along Z.
function freeze(o) {
 if (o && typeof o === 'object') {
  Object.values(o).forEach(freeze);
  Object.freeze(o);
 }
 return o;
}

export const G = freeze({
 taskId: 'cw-nmr',
 driveUT: 12,
 fieldMin: .26,
 fieldMax: .46,
 fieldPitch: .025,
 frequencyMin: 3,
 frequencyMax: 26,
 frequencyPitch: 2.5,
 fieldTauS: .12,
 T1: .015,
 digits: {fieldT: 4, frequencyMHz: 3, signalMV: 2},

 bench: {size: [1200, 620, 40], pos: [600, 20, -20]},
 magnet: {
  center: [340, 105, 180],
  base: {size: [320, 220, 32], pos: [340, 105, 24]},
  feet: {
   radius: 12, length: 8,
   positions: [[205, 25, 4], [475, 25, 4], [205, 185, 4], [475, 185, 4]]
  },
  returnYoke: {size: [284, 142, 48], pos: [340, 105, 64]},
  legs: {
   size: [48, 142, 174],
   positions: [[222, 105, 175], [458, 105, 175]]
  },
  poles: {
   axis: 'x', radius: 55, length: 64,
   positions: [[278, 105, 180], [402, 105, 180]],
   faceX: [310, 370], gap: 60
  },
  fieldCoils: {
   axis: 'x', inner: 56, outer: 74, length: 38,
   positions: [[278, 105, 180], [402, 105, 180]]
  },
  sampleSupport: {
   pedestal: {size: [30, 30, 12], pos: [340, 105, 94]},
   seat: {radius: 14, length: 8, pos: [340, 105, 104]},
   collar: {inner: 6.4, outer: 14, length: 8, pos: [340, 105, 112]}
  },
  sample: {
   axis: 'z', pos: [340, 105, 180],
   outer: 6, inner: 4.8, length: 144, bottomThickness: 2,
   liquid: {radius: 4.5, length: 92, pos: [340, 105, 157]}
  },
  // Windings must remain inside this annular envelope.
  rfCoil: {
   axis: 'z', pos: [340, 105, 180], inner: 9, outer: 12,
   length: 36, wireRadius: 1, turns: 8
  },
  hallProbe: {
   head: {size: [4, 8, 24], pos: [360, 105, 180]},
   stem: {size: [3, 106, 3], pos: [360, 162, 180]}
  },
  clearances: {
   sampleToRF: 3, rfToPole: 18, probeToRF: 6,
   probeToPole: 8, fieldCoilToPole: 1
  }
 },

 // Housing bottoms are at Z=6: hardware.housing's feet reach the bench.
 gaussmeter: {
  size: [245, 125, 64], pos: [330, -185, 38],
  display: {size: [130, 40], pos: [291, -168, 70.25]}
 },
 radio: {
  size: [360, 220, 86], pos: [865, 85, 49],
  display: {size: [258, 50], pos: [865, 127, 92.25]}
 },
 detector: {
  size: [355, 125, 64], pos: [785, -190, 38],
  display: {size: [274, 56], pos: [785, -183, 70.25]}
 },
 controls: {
  field: {pos: [415, -204, 74], radius: 21, axis: 'z'},
  frequency: {pos: [955, 48, 96], radius: 27, axis: 'z'},
  power: {pos: [744, 48, 94], radius: 10, axis: 'z'}
 }
});

export const FRONT = freeze({
 horizontal: 12, vertical: 48, zoom: 1.08, target: [590, 0, 80]
});

export const RECEIVER_CABLE = freeze({
 radius: .8,
 points: [
  [372.3,25,159],[374,7,150],[374,-25,146],
  [410,-65,146],[485,-66,146],[495,110,236],
  [740,120,237],[830,42,226]
 ]
});

export const HALL_CABLE = freeze({
 radius:1.2,
 points:[
  [377,25,233],[377,25,244],[377,110,244],
  [475,130,235],[560,126,226],[600,45,226]
 ]
});

export const RF_CABLE = freeze({
 radius:.8,
 points:[
  [372.3,25,189],[374,8,195],[365,-28,220],
  [415,-66,233],[490,-60,242],[510,115,246],
  [770,125,244],[930,42,226]
 ]
});
