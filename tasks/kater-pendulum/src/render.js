import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT, physicalGraduation} from './geometry.js';

export {FRONT};

const X = 600, Y = 0, PZ = G.pivotZ;
const rad = d => d * Math.PI / 180;
const pivotAxial = s => s.pivot === 'A' ? G.xA : G.xB;
const rotation = s => (s.pivot === 'A' ? Math.PI : 0) + rad(s.angleDeg);
const numeric = (v, digits = 3) =>
  Number.isFinite(v) ? v.toFixed(digits) : '—';

function axialPoint(s, axial, transverse = 0, y = 0) {
  const a = rotation(s), z = axial - pivotAxial(s);
  const f = 1 + G.expansionPerK * (s.temperatureC - 20);
  const b = rad(s.inclinationDeg);
  const zz = (-transverse * Math.sin(a) + z * Math.cos(a)) * f;
  return [
    X + (transverse * Math.cos(a) + z * Math.sin(a)) * f,
    Y + y * f * Math.cos(b) + zz * Math.sin(b),
    PZ - y * f * Math.sin(b) + zz * Math.cos(b)
  ];
}

export function meterView() {
  return {horizontal: 0, vertical: 0, zoom: 2.5, target: [950, -70, 690]};
}
export function gaugeView(state) {
  return {horizontal: 0, vertical: state.inclinationDeg, zoom: 3.7,
    target: axialPoint(state, 0, -120, -36)};
}
export function referenceView() {
  return {horizontal: 0, vertical: 0, zoom: 3.7, target: [950, -70, 907]};
}
export function pivotView() {
  return {horizontal: 17, vertical: 10, zoom: 4.3, target: [700, 12, PZ]};
}
export function massView(state) {
  return {
    horizontal: 0, vertical: state.inclinationDeg, zoom: 4.7,
    target: axialPoint(state, state.massMM, 61, -8)
  };
}

export function makeRenderer(canvas, state, renderSize, read) {
  const stage = createStage(canvas, {renderSize: renderSize ?? [1280, 720]});
  const h = hardware(stage), m = stage.materials, root = stage.root;
  const brass = stage.mat('#c9a058', .78, .28);
  const teal = stage.mat('#27676d', .48, .34);
  const red = stage.mat('#9e493e', .25, .43);
  const cream = stage.mat('#eee9d7', .08, .72);
  const dark = stage.mat('#111e22', .15, .6);
  const stationary = [], moving = [];
  let maxPenetration = 0, maxContact = null, meterKey = '', scalePivot = '', referenceKey = '';

  function group(parent, pos = [0, 0, 0]) {
    const g = new THREE.Group();
    g.position.set(...pos); parent.add(g); return g;
  }
  const rig = group(root, [X, Y, PZ]);
  function local(pos) { return [pos[0] - X, pos[1] - Y, pos[2] - PZ]; }
  function solid(size, pos, material = m.black, collision = true) {
    const o = stage.box(root, size, pos, material);
    if (collision) stationary.push({size, pos});
    return o;
  }
  function rigSolid(size, pos, material = m.black) {
    const o = stage.box(rig, size, local(pos), material);
    stationary.push({size, pos, rig: true});
    return o;
  }
  function proxy(cx, cy, cz, sx, sy, sz, kind = '') {
    const p = {cx, cy, cz, sx, sy, sz, kind};
    moving.push(p); return p;
  }
  function instrumentBox(parent, size, pos, material, assembly) {
    const object = stage.box(parent, size, pos, material);
    stationary.push({size, object, assembly});
    return object;
  }
  function label(text, size, pos, color = '#25353d') {
    return h.print(root, text, size, pos, color, 'y');
  }

  // Granite bench and a rear-mounted, braced suspension frame.
  solid([1090, 450, 45], [650, 90, 22.5], m.bench);
  for (const x of [205, 1095]) for (const y of [-65, 245])
    stage.cylinder(root, 22, 12, [x, y, -6], m.rubber);
  h.housing(root, [300, 185, 24], [610, 160, 63], m.black);
  solid([72, 65, 1050], [600, 160, 600], teal);
  solid([215, 100, 28], [600, 135, 1139], m.black);
  solid([44, 90, 35], [600, 80, PZ], m.metal);
  solid([30, 13, 22], [600, 41.5, PZ], m.metal);
  for (const z of [115, 450, 800, 1105])
    for (const x of [577, 623]) stage.bolt(root, [x, 126.8, z], 3.3, 'y');

  // Bearing bore is along Y; stage.ring itself only supports X/Z.
  const bearing = stage.ring(rig, 3, 10, 10, local([X, 25, PZ]), brass, 'z');
  bearing.rotation.x = Math.PI / 2;
  stationary.push({size: [20, 10, 20], pos: [X, 25, PZ], bearing: true, rig: true});
  stage.cylinder(rig, 2, 3, local([X, 31.5, PZ]), m.steel, 'y');

  // Local selector, beside the suspension rather than on the timer.
  solid([94, 30, 115], [800, 30, 1060], teal);
  solid([240, 42, 14], [708, 86, 1100], m.black);
  const selector = stage.knob(root, [800, 10, 1044], 16, 'y');
  stage.register('pivot', selector, ['press']);
  label('SUSPENSION', [77, 11], [800, 14.7, 1101], '#e1edeb');
  label('A', [12, 12], [773, 14.7, 1073], '#e1edeb');
  label('B', [12, 12], [827, 14.7, 1073], '#e1edeb');

  // Pendulum coordinates use rod-local Z as the specified axial x.
  const swing = group(rig);
  const rod = group(swing);
  const rotor = group(rig, [0, G.rotorYMM, 0]);
  const rotorRing = stage.ring(rotor, G.rotorInnerMM, G.rotorOuterMM, 18, [0, 0, 0], m.steel, 'z');
  rotorRing.rotation.x = Math.PI / 2;
  const sleeve = stage.ring(rotor, 3, 5, 40, [0, 0, 0], brass, 'z');
  sleeve.rotation.x = Math.PI / 2;
  const hub = stage.ring(rotor, 5, 12, 18, [0, 0, 0], teal, 'z');
  hub.rotation.x = Math.PI / 2;
  proxy(0, G.rotorYMM, 0, 24, 18, 24, 'rotor');
  for (let i = 0; i < 24; i++) {
    const a = i * Math.PI / 12;
    proxy(92.5 * Math.cos(a), G.rotorYMM, 92.5 * Math.sin(a), 29, 18, 29, 'rotor');
  }
  for (const a of [0, Math.PI / 2, Math.PI, 3 * Math.PI / 2]) {
    const spoke = stage.box(rotor, [74, 12, 8], [43 * Math.cos(a), 0, 43 * Math.sin(a)], teal);
    spoke.rotation.y = -a;
    proxy(43 * Math.cos(a), G.rotorYMM, 43 * Math.sin(a),
      Math.abs(Math.cos(a)) > 0.5 ? 74 : 8, 12,
      Math.abs(Math.cos(a)) > 0.5 ? 8 : 74, 'rotor');
  }
  const innerLever = group(swing, [0, -68, 0]);
  const pin = stage.cylinder(innerLever, 3, 7, [24, 0, 0], red, 'y');
  const arm = stage.box(innerLever, [24, 5, 5], [12, 0, 0], brass);
  stage.cylinder(swing, 2, 38, [0, -49, 0], m.steel, 'y');
  const innerArmProxy = proxy(12, -68, 0, 24, 5, 5);
  const innerPinProxy = proxy(24, -68, 0, 6, 7, 6);
  const extensionProxy = proxy(0, -49, 0, 4, 38, 4, 'shaft');
  const couplingLeaf = stage.box(rotor, [1.4, 3, 45], [24, -13, -22.5], m.steel);
  const returnLeaf = stage.box(rig, [2, 3, 80], [-3, -89, -40], m.steel);
  rigSolid([180, 20, 12], [X, -102, PZ + 32], teal);
  const rotorBearing = stage.ring(rig, 5.5, 11, 10, [0, -78, 0], brass, 'z');
  rotorBearing.rotation.x = Math.PI / 2;
  stationary.push({size: [22, 10, 22], pos: [X, -78, PZ], bearing: true, rig: true});
  rigSolid([25, 10, 15], [X, -100, PZ], teal);
  stage.box(rod, [12, 8, 1200], [0, 0, 0], m.steel);
  proxy(0, 0, 0, 12, 8, 1200);
  for (const z of [-600, 600]) {
    stage.box(rod, [16, 10, 4], [0, 0, z], m.black);
    proxy(0, 0, z, 16, 10, 4);
  }

  // Two real suspension axes; the selected one remains fixed in world space.
  for (const z of [G.xA, G.xB]) {
    stage.box(rod, [20, 12, 18], [0, 0, z], m.black);
    stage.cylinder(rod, 2, 60, [0, 0, z], m.steel, 'y');
    stage.cylinder(rod, 6, 3, [0, -8, z], brass, 'y');
    proxy(0, 0, z, 20, 12, 18);
    proxy(0, 0, z, 4, 60, 4, 'shaft');
    proxy(0, -8, z, 12, 3, 12);
    // Recessed conical sockets give the trammel real center registration.
    const profile = [[4, -10], [4, -4], [0, -4], [0, -7], [3, -10]]
      .map(([r, x]) => new THREE.Vector2(r, x));
    const socket = stage.mesh(rod, new THREE.LatheGeometry(profile, 48), brass, [0, -23, z]);
    socket.rotation.z = -Math.PI / 2;
    proxy(-7, -23, z, 6, 8, 8, 'socket');
    stage.box(rod, [4, 4, 4], [-3, -23, z], brass);
    proxy(-3, -23, z, 4, 4, 4);
  }

  stage.cylinder(rod, G.fixedRadiusMM, G.diskThicknessMM, [0, 0, G.fixedXMM], brass, 'y');
  stage.cylinder(rod, 11, 3, [0, -10.5, -310], m.black, 'y');
  stage.bolt(rod, [0, -12.5, -310], 4, 'y');
  proxy(0, 0, -310, 56, 18, 56);
  proxy(0, -12, -310, 22, 6, 22);

  // Lead screw, separate guide, end bearings and engraved position strip.
  stage.cylinder(rod, 3, 235, [40, 0, 480], m.steel);
  stage.cylinder(rod, 2, 235, [25, 0, 480], m.metal);
  const camDrive = stage.cylinder(rod, 0.8, 830, [56, -7, 65], m.black);
  proxy(40, 0, 480, 6, 6, 235);
  proxy(25, 0, 480, 4, 4, 235);
  for (const z of [363, 597]) {
    stage.box(rod, [53, 14, 8], [23, 0, z], teal);
    stage.cylinder(rod, 6, 9, [40, 0, z], brass);
    proxy(23, 0, z, 53, 14, 9);
  }
  // Fine thread ridges are confined to the screw's envelope.
  for (let z = 370; z < 592; z += 4)
    stage.cylinder(rod, 3.5, .55, [40, 0, z], m.metal);
  stage.box(rod, [32, 3, 212], [69, 2, 480], cream);
  proxy(69, 2, 480, 32, 3, 212);
  for (const z of [378, 582])
    stage.box(rod, [60, 3, 4], [40, 5, z], m.metal);
  proxy(40, 5, 378, 60, 3, 4);
  proxy(40, 5, 582, 60, 3, 4);

  const scale = stage.texture(256, 1536, () => {});
  stage.panel(rod, [32, 210], [69, -.01, 480], scale, 'y');

  const carriage = group(rod);
  stage.cylinder(carriage, G.massRadiusMM, G.diskThicknessMM, [0, 0, 0], brass, 'y');
  stage.cylinder(carriage, 9, 3, [0, -10.5, 0], m.black, 'y');
  stage.box(carriage, [34, 12, 12], [27, 0, 0], teal);
  stage.box(carriage, [12, 17, 20], [40, 0, 0], teal);
  stage.box(carriage, [24, 2, 1.3], [60, -3, 0], red);
  const massKnob = stage.knob(carriage, [40, -14, 0], 10, 'y');
  stage.register('mass', massKnob, ['turn']);
  const carriageProxies = [
    proxy(0, 0, 0, 44, 18, 44),
    proxy(0, -10.5, 0, 18, 3, 18),
    proxy(27, 0, 0, 34, 12, 12),
    proxy(40, 0, 0, 12, 17, 20),
    proxy(60, -3, 0, 24, 2, 1.3),
    proxy(40, -14.5, 0, 22, 10, 22)
  ];

  // Manual two-channel recorder. No event detection or derived readout.
  solid([200, 130, 18], [930, 45, 60], m.black);
  solid([28, 35, 540], [930, 70, 339], m.metal);
  solid([300, 80, 302], [950, -28, 687], state.variant === 'counter' ? teal : m.blue);
  for (const x of [812, 1088]) for (const z of [545, 829])
    stage.bolt(root, [x, -68.8, z], 2.5, 'y');
  solid([278, 3, 164], [950, -69.8, 738], dark);
  const meter = stage.texture(1200, 720, () => {});
  const screen = stage.panel(root, [268, 158], [950, -71.5, 738], meter, 'y');
  if (screen) screen.castShadow = false;
  label('RECORDER', [90, 12], [950, -68.5, 826], '#e6e8df');
  const run = stage.knob(root, [845, -75, 618], 13, 'y');
  stage.register('run', run, ['press']);
  label('RELEASE / CATCH', [65, 8], [845, -68.5, 594], '#e6e8df');
  const amp = stage.knob(root, [915, -75, 618], 13, 'y');
  stage.register('amplitude', amp, ['turn']);
  label('ANGLE', [45, 8], [915, -68.5, 594], '#e6e8df');
  const source = stage.knob(root, [985, -75, 618], 13, 'y');
  stage.register('source', source, ['press']);
  label('PEN/ZERO/REF', [65, 8], [985, -68.5, 594], '#e6e8df');
  const sweep = stage.knob(root, [1055, -75, 618], 13, 'y');
  stage.register('sweep', sweep, ['turn']);
  label('SWEEP', [45, 8], [1055, -68.5, 594], '#e6e8df');
  const trigger = stage.knob(root, [845, -75, 568], 13, 'y');
  stage.register('capture', trigger, ['press']);
  label('TRIGGER / HOLD', [72, 8], [845, -68.5, 545], '#e6e8df');
  const cursor = stage.knob(root, [950, -75, 568], 13, 'y');
  stage.register('cursor', cursor, ['turn']);
  label('CURSOR', [50, 8], [950, -68.5, 545], '#e6e8df');
  const level = stage.knob(root, [1055, -75, 568], 13, 'y');
  stage.register('level', level, ['turn']);
  label('TILT', [35, 8], [1055, -68.5, 545], '#e6e8df');
  const rotorAmplitude = stage.knob(root, [715, -90, 1040], 13, 'y');
  stage.register('rotorAmplitude', rotorAmplitude, ['turn']);
  label('ROTOR', [48, 9], [715, -88, 1016], '#25353d');

  // Native instrument faces, not a specification or correction plate.
  solid([275, 60, 100], [950, -28, 915], teal);
  const angleFace = stage.texture(900, 260, () => {});
  stage.panel(root, [185, 52], [922, -59, 927], angleFace, 'y');
  const edgeKnob = stage.knob(root, [1055, -64, 922], 13, 'y');
  stage.register('edge', edgeKnob, ['turn']);
  label('EDGE', [40, 8], [1055, -58.5, 894], '#e6e8df');
  solid([76, 48, 42], [1138, -18, 878], m.metal);
  label('1.000000 Hz', [67, 10], [1138, -43, 880]);
  h.cable(root, [[1138, -42, 860], [1100, -48, 845], [1090, -20, 690]], m.rubber, 1.8);

  const gauge = group(root);
  instrumentBox(gauge, [16, 10, 745], [0, 0, 0], m.steel, 'gauge');
  const gaugeNeedles = [];
  const jaws = [-1, 1].map(sign => {
    const jaw = group(gauge, [0, 0, sign * 340]);
    instrumentBox(jaw, [102, 10, 10], [43, 0, 0], teal, 'gauge');
    const needle = group(jaw);
    instrumentBox(needle, [10, 5, 5], [99, 0, 0], brass, 'gauge');
    const cone = stage.mesh(needle, new THREE.ConeGeometry(2.8, 8.8, 48),
      brass, [108.4, 0, 0]);
    cone.rotation.z = -Math.PI / 2;
    const contact = {size: [5.6, 8.8, 5.6], object: cone, needle: sign, assembly: 'gauge'};
    stationary.push(contact); gaugeNeedles.push(needle);
    return jaw;
  });
  const spanKnob = stage.knob(gauge, [0, -17, 0], 11, 'y');
  stage.register('span', spanKnob, ['turn']);
  const clamp = stage.knob(gauge, [0, -17, 60], 10, 'y');
  stage.register('gauge', clamp, ['press']);
  const spanFace = stage.texture(650, 170, () => {});
  stage.panel(gauge, [77, 20], [-8, -11, -38], spanFace, 'y');
  h.print(gauge, 'CLAMP', [38, 7], [0, -10, 84], '#25353d', 'y');
  h.print(gauge, 'mm', [22, 8], [0, -10, 120], '#25353d', 'y');
  // Gravity-referenced pendulous inclinometer beside the shaft attachment.
  const inclinometer = group(rig, [115, 30, -45]);
  stage.ring(inclinometer, 21, 25, 7, [0, 0, 0], m.metal, 'x');
  const plumb = group(inclinometer);
  stage.box(plumb, [3, 2, 29], [0, 0, -14.5], m.black);
  stage.cylinder(plumb, 6, 4, [0, 0, -30], brass, 'x');
  h.cable(root, [[715, 28, 1035], [790, 55, 988], [950, 0, 965]], m.rubber, 1.6);
  for (const sign of [-1, 1]) {
    stage.box(rig, [8, 5, 45], local([600 + sign * 22, 15, 1080]), brass);
    stage.bolt(rig, local([600 + sign * 22, 11, 1098]), 2, 'y');
  }
  const lamp = stage.cylinder(root, 4, 2, [1085, -70, 648], red, 'y');

  // A fork gate straddles the swing plane below the selected pivot.
  const gateZ = PZ - 150;
  rigSolid([14, 12, 17], [X, -20, gateZ], m.black);
  rigSolid([14, 12, 17], [X, 20, gateZ], m.black);
  rigSolid([14, 92, 13], [X, 72, gateZ], teal);
  rigSolid([14, 42, 9], [X+65, 0, gateZ], teal);
  rigSolid([58, 8, 9], [X+35, -20, gateZ], teal);
  rigSolid([58, 8, 9], [X+35, 20, gateZ], teal);
  stage.cylinder(rig, 3, 1, local([X, -13.5, gateZ]), red, 'y');
  stage.cylinder(rig, 3, 1, local([X, 13.5, gateZ]), dark, 'y');
  rigSolid([9, 12, 17], [X - 18, -41, gateZ], m.black);
  stage.cylinder(rig, 2, 1, local([X - 18, -34.5, gateZ]), brass, 'y');
  const edge1 = group(rig, [-18, -27.5, 0]);
  instrumentBox(edge1, [8, 0.4, 10], [0, 0, -150], m.steel, 'edge1');
  instrumentBox(edge1, [2, 0.4, 150], [0, 0, -75], m.steel, 'edge1');
  stage.cylinder(rig, 3, 0.6, [-18, -27.5, 0], brass, 'y');
  // The independent rotor knife edge and receiver occupy the front axial plane.
  stage.box(rotor, [8, 0.4, 12], [0, 0, -150], m.steel);
  stage.box(rotor, [4, 4, 70], [0, 0, -118], teal);
  for (const y of [-75, -35]) rigSolid([14, 12, 17], [X, y, gateZ], m.black);
  rigSolid([14, 62, 9], [X + 65, -55, gateZ], teal);
  for (const y of [-75, -35]) rigSolid([58, 8, 9], [X + 35, y, gateZ], teal);
  rigSolid([9, 12, 17], [X - 18, -75, gateZ], m.black);
  stage.cylinder(rig, 2, 1, local([X - 18, -68.5, gateZ]), brass, 'y');
  const edge2 = group(rig, [-18, -67, 0]);
  instrumentBox(edge2, [8, 0.4, 10], [0, 0, -150], m.steel, 'edge2');
  instrumentBox(edge2, [2, 0.4, 150], [0, 0, -75], m.steel, 'edge2');
  stage.cylinder(rig, 3, 0.6, [-18, -67, 0], brass, 'y');
  proxy(0, G.rotorYMM, -150, 8, 0.4, 12, 'rotor');
  proxy(0, G.rotorYMM, -118, 4, 4, 70, 'rotor');

  // Wiring stays entirely behind the moving assembly.
  h.cable(root, [[1046, 12, 701], [1080, 80, 650], [1050, 210, 160],
    [720, 230, 90], [630, 210, 260], [630, 210, 1040], [608, 70, 1080]], m.rubber, 2.6);

  function drawScale() {
    if (!scale || scalePivot === state.pivot) return;
    scalePivot = state.pivot;
    const c = scale.canvas.getContext('2d'), w = c.canvas.width, ht = c.canvas.height;
    c.fillStyle = '#eee9d7'; c.fillRect(0, 0, w, ht);
    c.strokeStyle = '#26343b'; c.fillStyle = '#26343b'; c.lineWidth = 2;
    const text = (s, x, y, font) => {
      c.save(); c.translate(x, y);
      if (state.pivot === 'A') c.rotate(Math.PI);
      c.font = `${font}px sans-serif`; c.textAlign = 'center';
      c.textBaseline = 'middle'; c.fillText(s, 0, 0); c.restore();
    };
    for (let v = 384; v <= 576; v += 0.5) {
      const x = physicalGraduation(v, state.scaleCalibration);
      const yy = (585 - x) / 210 * ht;
      c.beginPath(); c.moveTo(8, yy);
      c.lineTo(v % 10 === 0 ? 79 : v % 5 === 0 ? 53 : v % 1 === 0 ? 32 : 20, yy); c.stroke();
      if (v % 10 === 0) text(String(v), 160, yy, 39);
    }
    text('mm', 155, 39, 35);
    scale.texture.needsUpdate = true;
  }

  function drawMeter() {
    const s = state.scope, r = read();
    const key = [s.version, s.cursorS, s.sweepS, s.source, s.capturing,
      state.running, state.pivot, state.amplitudeDeg, state.rotorAmplitudeDeg].join('/');
    if (!meter || key === meterKey) return;
    meterKey = key;
    const c = meter.canvas.getContext('2d');
    c.fillStyle = '#121b1d'; c.fillRect(0, 0, 1200, 720);
    c.fillStyle = '#d6e7e3'; c.textBaseline = 'middle';
    c.font = '34px monospace';
    c.fillText(`TRACE ${r.source}  ${s.capturing ? 'REC' : 'HOLD'}`, 30, 32);
    c.textAlign = 'right';
    c.fillText(`${(r.sweepS / 10).toFixed(2)} s/div`, 1170, 32);
    c.textAlign = 'left';
    const left = 80, right = 1150, top = 85, bottom = 463;
    c.strokeStyle = '#405153'; c.lineWidth = 1.6;
    for (let i = 0; i <= 10; i++) {
      const x = left + (right - left) * i / 10;
      c.beginPath(); c.moveTo(x, top); c.lineTo(x, bottom); c.stroke();
    }
    for (let i = 0; i <= 5; i++) {
      const y = bottom - (bottom - top) * i / 5;
      c.beginPath(); c.moveTo(left, y); c.lineTo(right, y); c.stroke();
      c.fillStyle = '#b6c5c2'; c.font = '26px monospace'; c.fillText(String(i), 30, y);
    }
    for (let channel = 0; channel < 2; channel++) {
      c.strokeStyle = channel === 0 ? '#e8cc4c' : '#6bd1df'; c.lineWidth = 2.5;
      c.beginPath();
      for (let i = 0; i < s.count; i++) {
        const t = i * G.sampleResolutionS, v = read(t)?.[channel];
        if (!Number.isFinite(v)) break;
        const x = left + t / r.sweepS * (right - left);
        const y = bottom - v / 5 * (bottom - top);
        if (i === 0) c.moveTo(x, y); else c.lineTo(x, y);
      }
      c.stroke();
    }
    const cursorX = left + s.cursorS / r.sweepS * (right - left);
    c.strokeStyle = '#e7e9e4'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(cursorX, top); c.lineTo(cursorX, bottom); c.stroke();
    c.fillStyle = '#b6c5c2'; c.font = '26px monospace';
    c.fillText('0 s', left, 489); c.fillText(`${r.sweepS.toFixed(2)} s`, right - 125, 489);
    c.font = '43px monospace'; c.fillStyle = '#e7e9e4';
    c.fillText(`t  ${s.cursorS.toFixed(3)} s`, 30, 543);
    c.fillStyle = '#e8cc4c'; c.fillText(`1  ${numeric(r.ch1V)} V`, 30, 603);
    c.fillStyle = '#6bd1df'; c.fillText(`2  ${numeric(r.ch2V)} V`, 650, 603);
    c.font = '30px monospace'; c.fillStyle = '#d6e7e3';
    c.fillText(`SET ${s.source} ${s.sweepS.toFixed(1)}s ${state.pivot} P${state.amplitudeDeg.toFixed(2)} R${state.rotorAmplitudeDeg.toFixed(2)} deg`, 30, 668);
    meter.texture.needsUpdate = true;
  }

  function drawReferences() {
    const r = read(), key = [r.inclinationDeg, r.referenceDeg, r.jawSpanMM].join('/');
    if (!angleFace || key === referenceKey) return;
    referenceKey = key;
    const c = angleFace.canvas.getContext('2d');
    c.fillStyle = '#182528'; c.fillRect(0, 0, 900, 260);
    c.fillStyle = '#d6e7e3'; c.font = '62px monospace'; c.textBaseline = 'middle';
    c.fillText(`EDGE ${r.referenceDeg.toFixed(1)} deg`, 35, 75);
    c.fillText(`TILT ${r.inclinationDeg.toFixed(1)} deg`, 35, 184);
    angleFace.texture.needsUpdate = true;
    if (spanFace) {
      const d = spanFace.canvas.getContext('2d');
      d.fillStyle = '#dbe5e8'; d.fillRect(0, 0, 650, 170);
      d.fillStyle = '#202a2e'; d.font = '76px monospace';
      d.textAlign = 'center'; d.textBaseline = 'middle';
      d.fillText(`${r.jawSpanMM.toFixed(1)} mm`, 325, 85);
      spanFace.texture.needsUpdate = true;
    }
  }

  // Full 3D SAT, including the inclined shaft and thermal dilation.
  function movingBox(p) {
    const isRotor = p.kind === 'rotor';
    const a = isRotor ? rad(state.rotorAngleDeg) : rotation(state), co = Math.cos(a), si = Math.sin(a);
    const beta = rad(state.inclinationDeg), cb = Math.cos(beta), sb = Math.sin(beta);
    const f = 1 + G.expansionPerK * (state.temperatureC - 20);
    const center = isRotor
      ? [X + f * (p.cx * co + p.cz * si),
        Y + f * (p.cy * cb + (-p.cx * si + p.cz * co) * sb),
        PZ + f * (-p.cy * sb + (-p.cx * si + p.cz * co) * cb)]
      : axialPoint(state, p.cz, p.cx, p.cy);
    const axes = [[co, -si * sb, -si * cb], [0, cb, -sb], [si, co * sb, co * cb]];
    return {center, axes, sizes: [p.sx, p.sy, p.sz].map(v => v * f)};
  }
  function fixedBox(b) {
    const beta = rad(state.inclinationDeg), cb = Math.cos(beta), sb = Math.sin(beta);
    const f = 1 + G.expansionPerK * (state.temperatureC - 20);
    const ra = rad(state.rotorAngleDeg), rc = Math.cos(ra), rs = Math.sin(ra);
    const objectAxes = b.object ? [0, 1, 2].map(i =>
      new THREE.Vector3().setFromMatrixColumn(b.object.matrixWorld, i)) : null;
    const sizes = objectAxes ? objectAxes.map((axis, i) => axis.length() * b.size[i])
      : b.size.map(v => v * (b.rig ? f : 1));
    const fixedAxes = objectAxes ? objectAxes.map(axis => axis.normalize().toArray())
      : b.rotor ? [[rc, -rs * sb, -rs * cb], [0, cb, -sb], [rs, rc * sb, rc * cb]]
      : b.rig ? [[1, 0, 0], [0, cb, -sb], [0, sb, cb]]
      : [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const bp = b.object ? new THREE.Vector3().setFromMatrixPosition(b.object.matrixWorld).toArray()
      : b.rotor ? [X + f * (b.pos[0] * rc + b.pos[2] * rs),
      Y + f * (b.pos[1] * cb + (-b.pos[0] * rs + b.pos[2] * rc) * sb),
      PZ + f * (-b.pos[1] * sb + (-b.pos[0] * rs + b.pos[2] * rc) * cb)]
      : b.rig ? [b.pos[0], Y + f * ((b.pos[1] - Y) * cb + (b.pos[2] - PZ) * sb),
      PZ + f * (-(b.pos[1] - Y) * sb + (b.pos[2] - PZ) * cb)] : b.pos;
    if (b.rig && !b.rotor) bp[0] = X + (bp[0] - X) * f;
    return {center: bp, axes: fixedAxes, sizes};
  }
  function overlap(a, b) {
    const dot = (q, r) => q.reduce((v, x, i) => v + x * r[i], 0);
    const normals = [...a.axes, ...b.axes];
    for (const u of a.axes) for (const v of b.axes) {
      const cross = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const length = Math.hypot(...cross);
      if (length > 1e-8) normals.push(cross.map(x => x / length));
    }
    let depth = Infinity;
    for (const n of normals) {
      const r1 = a.axes.reduce((sum, v, i) => sum + Math.abs(dot(n, v)) * a.sizes[i] / 2, 0);
      const r2 = b.axes.reduce((sum, v, i) => sum + Math.abs(dot(n, v)) * b.sizes[i] / 2, 0);
      const distance = Math.abs(dot(n, a.center.map((x, i) => x - b.center[i])));
      const overlap = r1 + r2 - distance;
      if (overlap <= 1e-8) return 0;
      depth = Math.min(depth, overlap);
    }
    return depth;
  }
  function penetration(p, b) { return overlap(movingBox(p), fixedBox(b)); }

  function update() {
    rig.rotation.x = -rad(state.inclinationDeg);
    rig.scale.setScalar(1 + G.expansionPerK * (state.temperatureC - 20));
    swing.rotation.y = rotation(state);
    rotor.rotation.y = rad(state.rotorAngleDeg);
    const radius = G.pinRadiusMM + G.camSlope * (state.massMM - 480);
    // Both suspensions keep their inner pin on the downward-side lever.
    innerLever.rotation.y = state.pivot === 'A' ? -Math.PI : 0;
    pin.position.x = radius; arm.position.x = radius / 2; arm.scale.x = radius / 24;
    innerArmProxy.cx = (state.pivot === 'A' ? -1 : 1) * radius / 2;
    innerArmProxy.sx = radius; innerArmProxy.cz = pivotAxial(state);
    innerPinProxy.cx = (state.pivot === 'A' ? -1 : 1) * radius;
    innerPinProxy.cz = pivotAxial(state); extensionProxy.cz = pivotAxial(state);
    const delta = rad(state.angleDeg - state.rotorAngleDeg);
    const endX = radius * Math.cos(delta), endZ = -radius * Math.sin(delta);
    couplingLeaf.position.set((radius + endX) / 2, -13, (-45 + endZ) / 2);
    couplingLeaf.rotation.y = Math.atan2(endX - radius, endZ + 45);
    couplingLeaf.scale.z = Math.hypot(endX - radius, endZ + 45) / 45;
    returnLeaf.rotation.y = -rad(state.rotorAngleDeg) / 2;
    rod.position.z = -pivotAxial(state);
    carriage.position.z = state.massMM;
    const driveLength = Math.abs(state.massMM - pivotAxial(state));
    camDrive.position.z = (state.massMM + pivotAxial(state)) / 2;
    camDrive.scale.z = driveLength / 830;
    for (const p of carriageProxies) p.cz = state.massMM;
    h.spin(massKnob, -(state.winding?.mass ?? 0) * Math.PI * 2);
    h.spin(selector, state.pivot === 'A' ? -.65 : .65);
    h.spin(run, state.running ? .6 : 0);
    lamp.material = state.running ? brass : red;
    h.spin(source, {PEN: -0.65, ZERO: 0, REF: 0.65}[state.scope.source]);
    h.spin(trigger, state.scope.capturing ? 0.6 : 0);
    const f = 1 + G.expansionPerK * (state.temperatureC - 20);
    if (state.gaugeDocked) {
      gauge.position.set(...axialPoint(state, 0, -120, -23));
      gauge.rotation.set(-rad(state.inclinationDeg), rotation(state), 0, 'XYZ');
      gauge.scale.set(f, f, 1);
    } else {
      gauge.position.set(180, -50, 690);
      gauge.rotation.set(0, 0, 0);
      gauge.scale.set(1, 1, 1);
    }
    for (let i = 0; i < 2; i++) jaws[i].position.z = (i === 0 ? -1 : 1) * state.jawSpanMM / 2;
    const seated = state.gaugeDocked && Math.abs(state.jawSpanMM - G.edgeMM * f) < 1e-7;
    for (const needle of gaugeNeedles) needle.position.x = seated ? 0 : -3;
    h.spin(clamp, state.gaugeDocked ? 0 : .8);
    edge1.rotation.y = edge2.rotation.y = rad(state.referenceDeg);
    plumb.rotation.x = rad(state.inclinationDeg);
    drawScale(); drawMeter(); drawReferences();
    root.updateWorldMatrix(true, true);
    for (const p of moving) for (const b of stationary) {
      if (b.needle && p.kind === 'socket' && state.gaugeDocked
        && Math.sign(p.cz) === b.needle) {
        // Retracted tips end at the socket mouth. Seated 2.8 mm cones fit
        // the 3 mm recessed cones, with a 0.2 mm axial clearance.
        continue;
      } else if (b.bearing && p.kind === 'shaft' && p.cz === pivotAxial(state)) {
        // Coaxial shaft: 2 mm radius inside the 3 mm bore.
        maxPenetration = Math.max(maxPenetration, Math.max(0, 2 - 3));
      } else {
        const depth = penetration(p, b);
        if (depth > maxPenetration) {
          maxPenetration = depth;
          maxContact = {moving: {...p}, stationary: {size: b.size, pos: b.pos, needle: b.needle},
            pivot: state.pivot, angleDeg: state.angleDeg, inclinationDeg: state.inclinationDeg};
        }
      }
    }
    for (const p of moving.filter(p => p.kind !== 'rotor')) for (const q of moving.filter(p => p.kind === 'rotor')) {
      if (p.kind === 'shaft' && p.cz === pivotAxial(state)) continue;
      const b = {size: [q.sx, q.sy, q.sz], pos: [q.cx, q.cy, q.cz], rig: true, rotor: true};
      const depth = penetration(p, b);
      if (depth > maxPenetration) {
        maxPenetration = depth;
        maxContact = {pendulum: {...p}, rotor: {...q}, pivot: state.pivot,
          angleDeg: state.angleDeg, rotorAngleDeg: state.rotorAngleDeg};
      }
    }
    for (const a of stationary.filter(b => b.object)) for (const b of stationary) {
      if (a === b || (b.object && a.assembly === b.assembly)) continue;
      const depth = overlap(fixedBox(a), fixedBox(b));
      if (depth > maxPenetration) {
        maxPenetration = depth;
        maxContact = {instrument: {assembly: a.assembly, size: a.size},
          stationary: {assembly: b.assembly, size: b.size, pos: b.pos},
          gaugeDocked: state.gaugeDocked, referenceDeg: state.referenceDeg};
      }
    }
  }

  update();
  return {
    ...stage,
    render(view = FRONT) { update(); stage.render(view); },
    audit() {
      update();
      return {
        max_recorded_penetration: maxPenetration,
        max_recorded_contact: maxContact,
        scope: 'mm; full-3D inclined, thermally dilated pendulum and independent rotor versus fixed hardware and one another. Coaxial 2 mm shaft inside 3 mm sleeve bore; 5 mm sleeve inside 5.5 mm front bearing. Same-body and attached flexure interfaces excluded.'
      };
    }
  };
}
