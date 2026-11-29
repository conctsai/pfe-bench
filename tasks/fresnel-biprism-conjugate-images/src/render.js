import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {FIELD, fieldPixels, meterReading} from './readout.js';

const D = {
  benchX: 425, benchLength: 1090, benchDepth: 300,
  railZ: 26, carriageZ: 38,
  viewerY: -95, viewerZ: 94, viewerW: 174, viewerH: 88,
  plaqueY: -77, plaqueZ: 78
};
const TAU = 2 * Math.PI;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function meterView(s) {
  return {
    horizontal: 0, vertical: 7, zoom: 7,
    target: [s.screenX, D.viewerY - 6.2, D.viewerZ + 8]
  };
}
export function prismView(s) {
  return {
    horizontal: 12, vertical: 12, zoom: 7,
    target: [s.prismX, D.plaqueY - 3.2, 96]
  };
}
export function distanceView(s) {
  return {
    horizontal: 0, vertical: 6, zoom: 8,
    target: [s.screenX, D.viewerY - 6.2, 100]
  };
}

export function makeRenderer(canvas, state, renderSize, readDisplay = () => meterReading(state)) {
  const stage = createStage(canvas, {renderSize: renderSize ?? [1280, 720]});
  const {root, materials: m, box, cylinder, mesh, texture, panel} = stage;
  const hw = hardware(stage);
  const navy = stage.mat('#254554', .45, .36);
  const brass = stage.mat('#b99a60', .65, .33);
  const glass = stage.mat('#b9e4e6', .08, .12);
  glass.transparent = true;
  glass.opacity = .36;
  glass.depthWrite = false;
  const green = stage.mat('#78ad82', .15, .4);

  const group = (parent, pos = [0, 0, 0]) => {
    const g = new THREE.Group();
    g.position.set(...pos);
    parent.add(g);
    return g;
  };
  const label = (parent, text, size, pos, color = '#e6e9e6') =>
    hw.print(parent, text, size, pos, color, 'y');

  function faceKnob(parent, id, x, y, z, r = 10) {
    cylinder(parent, r + 2, 2, [x, y + 6, z], m.metal, 'y');
    const k = cylinder(parent, r, 10, [x, y, z], m.black, 'y');
    const mark = box(k, [1.3, .25, r * .48],
      [0, -5.2, r * .56], m.white);
    mark.userData.ignoreRay = true;
    stage.register(id, k, ['turn']);
    return k;
  }

  // The rails and every carriage share the same X datum: the slit plane.
  box(root, [D.benchLength, D.benchDepth, 16],
    [D.benchX, -18, 8], m.bench);
  for (const y of [-32, 32]) {
    box(root, [990, 14, 12], [420, y, D.railZ], m.metal);
    box(root, [990, 2, 1], [420, y, 32.5], m.steel);
    for (const x of [-64, 904]) stage.bolt(root, [x, y, 33.6], 3);
  }
  box(root, [970, 17, 3], [425, -51, 22], m.white);
  const ruler = texture(2048, 96, c => {
    c.fillStyle = '#ecece2'; c.fillRect(0, 0, 2048, 96);
    c.fillStyle = '#24343b'; c.strokeStyle = '#24343b';
    c.font = '22px sans-serif'; c.textAlign = 'center';
    for (let x = -50; x <= 900; x += 5) {
      const u = (x + 60) / 970 * 2048;
      c.beginPath(); c.moveTo(u, 0);
      c.lineTo(u, x % 50 === 0 ? 42 : x % 10 === 0 ? 27 : 15);
      c.stroke();
      if (x % 50 === 0) c.fillText(String(x), u, 72);
    }
  });
  panel(root, [970, 17], [425, -51, 23.6], ruler);
  hw.print(root, 'X / mm', [42, 10], [925, -51, 23.7]);
  hw.print(root, 'FRESNEL BIPRISM', [180, 15], [90, -140, 16.2]);

  function carriage(parent, width, depth = 136) {
    box(parent, [width, depth, 12], [0, -28, D.carriageZ], navy);
    for (const x of [-width / 2 + 9, width / 2 - 9])
      for (const y of [-32, 32]) stage.bolt(parent, [x, y, 45], 2.8);
    // Engraved datum index over the fixed ruler, not a draggable target.
    box(parent, [1, 15, .4], [0, -51, 44.3], brass);
  }

  const source = group(root);
  carriage(source, 112);
  cylinder(source, 8, 43, [-43, 0, 65.5], m.metal);
  cylinder(source, 24, 76, [-48, 0, G.axisZ], navy, 'x');
  for (const x of [-82, -75, -68])
    cylinder(source, 25, 2, [x, 0, G.axisZ], m.black, 'x');
  cylinder(source, 15, 10, [-5, 0, G.axisZ], m.black, 'x');
  // Physical slit: two opaque jaws separated by 0.08 mm.
  for (const sign of [-1, 1])
    box(source, [.6, 9.96, 30],
      [0, sign * 5.02, G.axisZ], m.ink);
  box(source, [8, 25, 4], [-3, 0, G.axisZ - 17], m.metal);
  cylinder(source, 5, 47, [-3, 0, 67.5], m.metal);
  box(source, [75, 8, 35], [-28, -65, 66], navy);
  label(source, 'SOURCE', [54, 9], [-28, -69.2, 75]);
  label(source, 'SLIT   X = 0', [67, 8], [-28, -69.2, 88]);
  const power = cylinder(source, 7, 4, [-28, -72, 59], m.black, 'y');
  stage.register('power', power, ['press']);
  const lamp = cylinder(source, 2.5, 1, [-7, -69.7, 59], green, 'y');

  const prism = group(root);
  carriage(prism, 114);
  cylinder(prism, 11, 6, [0, 0, 47], m.black);
  const halfHeight = G.prismHeight / 2;
  const halfWidth = G.prismHalfWidth;
  const mountTop = G.axisZ - halfHeight - 3;
  cylinder(prism, 5, mountTop - 50, [0, 0, (mountTop + 50) / 2], m.steel);
  const rim = 3;
  for (const y of [-halfWidth - rim / 2, halfWidth + rim / 2])
    box(prism, [6, rim, G.prismHeight + 2 * rim], [-.6, y, G.axisZ], m.black);
  for (const z of [-halfHeight - rim / 2, halfHeight + rim / 2])
    box(prism, [6, 2 * halfWidth, rim], [-.6, 0, G.axisZ + z], m.black);

  function wedge(sign) {
    const y = sign * halfWidth;
    const edge = -halfWidth * Math.tan(G.apexDeg * Math.PI / 180);
    const front = edge - G.prismEdgeThickness;
    const v = [
      [front, 0, -halfHeight], [front, y, -halfHeight],
      [edge, y, -halfHeight], [0, 0, -halfHeight],
      [front, 0, halfHeight], [front, y, halfHeight],
      [edge, y, halfHeight], [0, 0, halfHeight]
    ];
    const indices = [
      0,2,1, 0,3,2, 4,5,6, 4,6,7,
      0,1,5, 0,5,4, 1,2,6, 1,6,5,
      2,3,7, 2,7,6, 3,0,4, 3,4,7
    ];
    if (sign < 0)
      for (let i = 0; i < indices.length; i += 3)
        [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(v.flat(), 3));
    g.setIndex(indices); g.computeVertexNormals();
    mesh(prism, g, glass, [0, 0, G.axisZ]);
  }
  wedge(1); wedge(-1);

  box(prism, [114, 6, 40], [0, D.plaqueY, D.plaqueZ], navy);
  const plaque = texture(912, 320, () => {});
  panel(prism, [110, 36], [0, D.plaqueY - 3.2, D.plaqueZ], plaque, 'y');
  const prismKnob = faceKnob(prism, 'prism', -30, -83, 53, 9);
  label(prism, 'X', [9, 7], [-11, -80.3, 53]);

  const receiver = group(root);
  carriage(receiver, 174, 170);
  cylinder(receiver, 8, 49, [12, 0, 68.5], m.metal);
  // Optical input is anchored at X = screenX, separate from the viewing face.
  for (const y of [-13, 13])
    box(receiver, [12, 4, 36], [6, y, G.axisZ], m.black);
  for (const dz of [-20, 20])
    box(receiver, [12, 30, 4], [6, 0, G.axisZ + dz], m.black);
  box(receiver, [2, 26, 36], [13, 0, G.axisZ], navy);
  let detector = null;
  if (state.variant === 'scanner') {
    cylinder(receiver, 1.5, 36, [8, 0, G.axisZ - 12], m.steel, 'y');
    detector = group(receiver);
    box(detector, [5, 2, 11], [7, 0, G.axisZ - 6.5], m.metal);
    box(detector, [1, .8, 2], [.5, 0, G.axisZ], m.ink);
    box(detector, [6, .8, .8], [4, 0, G.axisZ], m.black);
  } else {
    // Recessed input aperture; only the calibrated magnifier shows the field.
    box(receiver, [.5, 8, 24], [.25, 0, G.axisZ], m.ink);
  }

  box(receiver, [D.viewerW, 12, D.viewerH],
    [0, D.viewerY, D.viewerZ], navy);
  box(receiver, [150, .8, 54], [0, -101.5, 106], m.black);
  for (const x of [-79, 79])
    for (const z of [55, 132]) stage.bolt(receiver, [x, -101.8, z], 2, 'y');
  const meter = texture(1200, 432, () => {});
  panel(receiver, [146, 50], [0, -102, 106], meter, 'y');
  const screenKnob = faceKnob(receiver, 'screen', -54, -107, 62);
  label(receiver, 'X', [10, 7], [-34, -101.3, 62]);
  let scanKnob = null;
  if (state.variant === 'scanner') {
    scanKnob = faceKnob(receiver, 'scan', 24, -107, 62);
    label(receiver, 'Y', [10, 7], [44, -101.3, 62]);
  } else {
    label(receiver, 'MAGNIFIED FIELD', [79, 9], [29, -101.3, 63]);
  }

  function redraw(tex, draw) {
    if (!tex) return;
    draw(tex.canvas.getContext('2d'));
    tex.texture.needsUpdate = true;
  }
  function drawPlaque(c) {
    c.fillStyle = '#e6e5d8'; c.fillRect(0, 0, 912, 320);
    c.fillStyle = '#203039'; c.textAlign = 'center';
    c.font = '42px sans-serif'; c.fillText('BIPRISM', 456, 60);
    c.font = '48px sans-serif';
    c.fillText(`A = ${G.apexDeg.toFixed(2)}°    n = ${G.glassIndex.toFixed(2)}`, 456, 140);
    c.font = '55px monospace';
    c.fillText(`X = ${readDisplay().prismX.toFixed(2)} mm`, 456, 235);
    c.font = '27px sans-serif'; c.fillText('SLIT DATUM', 456, 293);
  }
  function drawMeter(c) {
    const reading = readDisplay();
    c.fillStyle = '#101b20'; c.fillRect(0, 0, 1200, 432);
    c.fillStyle = '#d7e9dd'; c.textAlign = 'left';
    c.font = '34px monospace';
    c.fillText(`X = ${reading.screenX.toFixed(2)} mm`, 28, 43);
    c.textAlign = 'right'; c.font = '26px sans-serif';
    c.fillText(state.variant === 'scanner' ? 'PHOTODIODE' : 'RECEIVER', 1170, 42);
    c.textAlign = 'center';
    const source = `SOURCE ${reading.power ? 'ON' : 'OFF'}`;
    c.fillText(state.variant === 'scanner' ? source :
      `AUTO ±${reading.range.max.toFixed(1)} mm / ${source}`, 650, 42);
    if (state.variant === 'scanner') {
      c.textAlign = 'left'; c.font = '66px monospace';
      c.fillText(`Y  ${reading.scanY.toFixed(3)} mm`, 65, 170);
      c.fillText(`I  ${reading.photodiode === null ? 'OL' : reading.photodiode.toFixed(4)}`, 65, 272);
      c.font = '26px sans-serif';
      c.fillText(`RELATIVE INTENSITY  ${reading.range.min}..${reading.range.max}`, 65, 321);
      c.strokeStyle = '#8fa8a5'; c.strokeRect(65, 350, 1070, 22);
      c.fillStyle = '#b5d5bb';
      c.fillRect(67, 352, 1066 * clamp(reading.photodiode ?? 0, 0, 1), 18);
      return;
    }
    const {left, width} = FIELD, pixels = fieldPixels(state.pattern, state.power);
    for (let u = 0; u < width; u++) {
      const b = pixels[u];
      c.fillStyle = `rgb(${b},${b},${b})`;
      c.fillRect(left + u, 67, 1, 220);
    }
    if (reading.status === 'OK') {
      c.strokeStyle = '#76d9d4'; c.fillStyle = '#76d9d4';
      c.lineWidth = 2; c.font = '26px sans-serif';
      for (const [name, y] of [['L', reading.first], ['R', reading.last]]) {
        const x = left + (y - G.scanMin) / (G.scanMax - G.scanMin) * (width - 1);
        c.fillText(name, x, 100);
        c.beginPath(); c.moveTo(x, 108); c.lineTo(x, 281); c.stroke();
      }
    }
    c.strokeStyle = '#b6c8c7'; c.fillStyle = '#d7e9dd';
    c.lineWidth = 2; c.font = '26px monospace'; c.textAlign = 'center';
    for (let k = -30; k <= 30; k++) {
      const x = left + (k + 30) / 60 * (width - 1), major = k % 5 === 0;
      c.beginPath(); c.moveTo(x, 292); c.lineTo(x, major ? 321 : 306); c.stroke();
      if (major) c.fillText((k / 10).toFixed(1), x, 352);
    }
    c.font = '28px monospace';
    c.fillText(reading.status === 'OK' ?
      `Y / mm   L ${reading.first.toFixed(2)}   R ${reading.last.toFixed(2)}   N ${reading.intervals} gaps` :
      `Y / mm   ${reading.status}`, 600, 402);
  }

  let previous = '', maxPenetration = 0;
  function sync() {
    prism.position.x = state.prismX;
    receiver.position.x = state.screenX;
    if (detector) detector.position.y = state.scanY;
    prismKnob.rotation.y = TAU * state.winding.prism;
    screenKnob.rotation.y = TAU * state.winding.screen;
    if (scanKnob) scanKnob.rotation.y = TAU * state.winding.scan;
    lamp.material = state.power ? green : m.rubber;
    const key = JSON.stringify([
      state.prismX, state.screenX, state.scanY, state.power,
      state.photodiode, state.pattern
    ]);
    if (key !== previous) {
      redraw(plaque, drawPlaque); redraw(meter, drawMeter); previous = key;
    }
    const clearances = [
      state.prismX - 57 - 56,
      state.screenX - 87 - (state.prismX + 57)
    ];
    if (detector) clearances.push(11 - Math.abs(state.scanY) - 1);
    maxPenetration = Math.max(maxPenetration, ...clearances.map(v => Math.max(0, -v)));
  }

  const baseRender = stage.render;
  sync();
  return {
    ...stage,
    render(view = FRONT) { sync(); baseRender(view); },
    audit() {
      sync();
      return {
        max_recorded_penetration: maxPenetration,
        scope: 'mm; conservative X envelopes of source, prism and receiver assemblies, plus scanner lateral aperture clearance. Fixed mount contacts and internal optical joints excluded.'
      };
    }
  };
}
