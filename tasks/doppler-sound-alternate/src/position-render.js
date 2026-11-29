import {THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, RULER as R} from './geometry.js';

// Real, supported scale outside the wheel and rail envelopes. The index and
// the ink tops share a measurement plane, but never occupy the same volume.
export function makePositionScale(s, echoCounter = false) {
 const {root, box, mesh, mat, materials: m} = s;
 const h = hardware(s);
 const enamel = mat('#d21b60', .05, .65);
 const paper = mat('#f3eedc', .05, .8);
 const graphite = mat('#3f474b', .5, .45);
 for (const x of [80, 950, 1850, 2720]) {
  box(root, [40, 30, 5], [x, -191, 2.5], m.metal);
  box(root, [18, 22, 109], [x, -191, 59.5], graphite);
 }
 box(root, [2830, R.nearY - R.farY, 2],
  [1400, (R.nearY + R.farY) / 2, R.surfaceZ - 1], paper);
 const count = (R.xMax - R.xMin) / R.quantumMm + 1;
 const ticks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, .12), m.ink, count);
 ticks.receiveShadow = true;
 const matrix = new THREE.Matrix4();
 for (let i = 0; i < count; i++) {
  const x = R.xMin + i * R.quantumMm;
  const kind = x % 100 === 0 ? 'hundred' : x % 50 === 0 ? 'fifty' :
   x % 10 === 0 ? 'ten' : x % 5 === 0 ? 'five' : 'unit';
  const length = R.tickLengths[kind];
  matrix.makeScale(R.tickWidths[kind], length, 1);
  matrix.setPosition(x, R.nearY - length / 2, R.markZ - .06);
  ticks.setMatrixAt(i, matrix);
  if (x % R.labelledEveryMm === 0)
   h.print(root, x % 100 === 0 ? x + ' mm' : String(x), [34, 8],
    [x, -200, R.markZ + .02]);
 }
 root.add(ticks);

 function addPointer(trolley) {
  // Fitted mounting block at the chassis; the drop is outside the wheels.
  box(trolley, [16, 8, 12], [0, -108, 132], graphite);
  box(trolley, [8, 14, 4], [0, -114, 130], m.metal);
  box(trolley, [8, 5, 14], [0, -120, 123], m.metal);
  box(trolley, [8, 33, 1], [0, -137, R.markZ - .5], m.metal);
  const shape = new THREE.Shape();
  shape.moveTo(-R.pointerHalfWidth, R.pointerBaseY);
  shape.lineTo(0, R.pointerTipY);
  shape.lineTo(R.pointerHalfWidth, R.pointerBaseY);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, {depth: .8, bevelEnabled: false});
  g.translate(0, 0, R.markZ - .8);
  const pointer = mesh(trolley, g, enamel);
  // The enamel is part of the physical index, not a screen-space annotation.
  pointer.castShadow = true;
  if (echoCounter) {
   // Optical pulse pickup scans the actual 1 mm ink strokes. The counter is
   // homed to the printed origin; its fixed +24 mm mounting offset is removed
   // by the factory registration. It displays raw mm, never differentiated v.
   box(trolley, [14, 8, 12], [24, -106, 134], graphite);
   box(trolley, [8, 67, 4], [24, -139, 140], m.metal);
   box(trolley, [14, 14, 18], [24, -170.5, R.markZ + 14], graphite);
   box(trolley, [34, 24, 16], [47, 58, 157], graphite);
   h.print(trolley, 'X / mm', [29, 10], [47, 58, 165.2], '#e8edea');
   s.cylinder(trolley, 1, 28, [60, 68, 179], m.metal);
   // Enter the enclosure through its front wall, clear of the top nameplate.
   h.cable(trolley, [[24, -170.5, 139.2], [33, -143, 148],
    [35, -109, 152], [35, -45, 153], [35, 46, 158]], m.rubber, 1.3);
  }
 }
 function audit() {
  return {
   graduation_mm: R.quantumMm, graduation_count: count,
   ruler_ink_top_z_mm: R.markZ, index_top_z_mm: R.markZ,
   index_to_scale_gap_mm: R.pointerTipY - R.nearY,
   scale_to_chassis_y_gap_mm: -109 - R.nearY,
   scale_to_controller_y_gap_mm: R.farY - (-215),
   bracket_to_wheel_y_gap_mm: 117.5 - 95.15,
   index_end_stop_x_clearance_mm: 106 - R.pointerHalfWidth,
   ...(echoCounter ? {
    counter_resolution_mm: 1, readhead_to_scale_gap_mm: 5,
    readhead_to_index_x_gap_mm: 24 - 7 - R.pointerHalfWidth
   } : {}),
   scope: 'Optical index/scale and free cantilever clearances; mounting block and supports are fitted joints.'
  };
 }
 return {addPointer, audit};
}

// Read-only, render-owned RGB access. It copies the actual preserved WebGL
// canvas, not a mesh, ID render, off-screen synthetic scene or model state.
// A headless build has no pixels and must fail explicitly.
export function makeSceneRGBReader(canvas) {
 let rendered = false, copy = null;
 return {
  rendered() { rendered = !!canvas && canvas.dataset?.ulabBuildOnly !== '1'; },
  read() {
   if (!rendered || !canvas || canvas.dataset?.ulabBuildOnly === '1')
    throw Error('Position-time reference requires a rendered WebGL RGB canvas');
   if (!copy) copy = document.createElement('canvas');
   copy.width = canvas.width; copy.height = canvas.height;
   const ctx = copy.getContext('2d', {willReadFrequently: true});
   ctx.drawImage(canvas, 0, 0);
   const rgba = ctx.getImageData(0, 0, copy.width, copy.height).data;
   const rgb = new Uint8Array(copy.width * copy.height * 3);
   for (let p = 0, j = 0; p < rgba.length; p += 4) {
    rgb[j++] = rgba[p]; rgb[j++] = rgba[p + 1]; rgb[j++] = rgba[p + 2];
   }
   return {width: copy.width, height: copy.height, rgb,
    source: 'rendered-webgl-rgb', origin: 'top-left'};
  }
 };
}

// These strings are the single source for the native painted display and
// its reference-readable raw frequency/clock. There is no velocity channel.
export function positionDisplay(state) {
 return {
  frequency: state.frequencyHz === null ? null :
   (state.variant === 'echo' && state.frequencyHz >= 0 ? '+' : '') + state.frequencyHz.toFixed(1),
  source: G.sourceHz.toFixed(0), drive: state.drive.toFixed(2),
  clock: state.t.toFixed(3), direction: state.direction > 0 ? '+X' : '−X',
  ...(state.variant === 'echo' ? {position: state.x.toFixed(0), sampleHz: state.sampleHz?.toFixed(1)} : {}),
  motor: state.running ? 'MOTOR ON' : 'MOTOR OFF',
  memory: state.frequencyHz === null ? '' : state.variant === 'echo'
   ? 'LAST GATE' : !state.running ? 'LATCHED' : ''
 };
}

export function paintPositionDisplay(display, native) {
 const c = display.canvas.getContext('2d');
 c.fillStyle = '#10272c'; c.fillRect(0, 0, 1578, 372);
 c.textAlign = 'left'; c.textBaseline = 'middle';
 const text = (str, x, y, size, color = '#d5efe3') => {
  c.fillStyle = color; c.font = `${size}px monospace`; c.fillText(str, x, y);
 };
 const echo = native.position !== undefined;
 text(echo ? 'BASEBAND (I/Q)' : 'RECEIVED', 30, 37, 27, '#85aaa7');
 text(native.frequency ?? '— — — — —', 30, 114, 92);
 text('Hz', 651, 124, 40);
 text('SOURCE', 862, 37, 27, '#85aaa7');
 text(native.source + ' Hz', 862, 109, 57);
 c.fillStyle = '#436365'; c.fillRect(28, 177, 1518, 2);
 text('DRIVE', 78, 210, 26, '#85aaa7');
 text(native.drive + ' V', 78, 267, 59);
 if (echo) {
  text('POSITION', 550, 210, 26, '#85aaa7');
  text(native.position + ' mm', 550, 265, 55);
  text('CLOCK', 1100, 210, 26, '#85aaa7');
  text(native.clock + ' s', 1100, 265, 49);
  text('Fs ' + native.sampleHz + ' Hz', 430, 339, 25, '#9abbb4');
  text(native.direction, 865, 339, 27, '#9abbb4');
 } else {
  text('CLOCK', 640, 210, 26, '#85aaa7');
  text(native.clock + ' s', 640, 265, 48);
  text(native.direction, 1255, 265, 48);
 }
 text(native.motor, 78, 339, 25, '#9abbb4');
 text(native.memory, 1140, 339, 25, '#9abbb4');
 display.texture.needsUpdate = true;
}
