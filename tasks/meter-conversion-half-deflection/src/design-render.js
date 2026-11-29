import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {D, DESIGNS} from './design-geometry.js';
import {makeDisplay, makeMovement, equipmentPlate} from './design-panels.js';
import {makeSchematic} from './design-schematic.js';

export function makeDesignRenderer(canvas, state, renderSize, read) {
  const s = createStage(canvas, {renderSize}), h = hardware(s);
  const {root, materials: m} = s, spec = DESIGNS[state.design];
  const half = state.design === 'half-deflection';
  const navy = s.mat('#284b61', .35, .43), ivory = s.mat('#f6f1de', 0, .8);
  const brass = s.mat('#b59a5e', .65, .35), red = s.mat('#bb3632', .1, .5);
  const green = s.mat('#73b789', .1, .45), copper = s.mat('#b77949', .65, .4);
  s.box(root, [1140, 710, 30], [580, -85, -11], m.bench);
  s.box(root, [1128, 8, 25], [580, -436, -8], navy);
  void 0;
  h.housing(root, [245, 270, 56], [270, 32, 38], navy);
  h.housing(root, [270, 270, 62], [580, 35, 41], m.black);
  h.housing(root, [240, 270, 56], [890, 32, 38], navy);
  h.housing(root, [350, 164, 48], [580, -242, 34], m.black);
  for (const x of [270, 890]) s.box(root, [x === 270 ? 221 : 216, 245, 1], [x, 32, 66.5], ivory);
  s.box(root, [244, 245, 1], [580, 35, 72.5], ivory);
  s.box(root, [330, 146, 1], [580, -242, 58.5], ivory);
  void 0;
  void 0;
  void 0;

  const current = makeDisplay(s, [270, 96, 70], [192, 57]);
  const auxiliary = makeDisplay(s, [270, 42, 70], [192, 33]);
  const driveReadout = makeDisplay(s, [258, 0, 70], [163, 24]);
  const boxReadout = makeDisplay(s, [890, 94, 70], [185, 57]);
  void 0;
  void 0;
  const knobs = {
    drive: h.dialKnob(root, [222, -40, 72], 21),
    driveFine: h.dialKnob(root, [298, -40, 72], 13),
    resistance: h.dialKnob(root, [847, -9, 72], 25),
    resistanceFine: h.dialKnob(root, [934, -9, 72], 15),
  };
  for (const [id, knob] of Object.entries(knobs)) s.register(id, knob, ['turn']);
  function ticks(x, y, radius) {
    for (let i = 0; i < 40; i++) {
      const a = i * Math.PI / 20;
      const tick = s.box(root, [i % 5 ? 2 : 4, .6, .2], [x + radius * Math.cos(a), y + radius * Math.sin(a), 67.3], m.ink);
      tick.rotation.z = a;
    }
  }
  ticks(222, -40, 26); ticks(298, -40, 18); ticks(847, -9, 32); ticks(934, -9, 22);
  void 0;
  void 0;
  void 0;
  void 0;
  void 0;
  void 0;
  void 0;
  void 0;
  const power = h.toggle(root, [363, -40, 69]); s.register('power', power.base, ['press']);
  void 0;
  const lamp = s.cylinder(root, 3, 1.2, [363, -5, 68], m.black);
  const needle = makeMovement(s, h, ivory, brass, red, spec.range);
  let zeroScrew;
  if(half){zeroScrew=h.dialKnob(root,[535,-15,80],7);s.register('zero',zeroScrew,['turn']);
    s.box(zeroScrew,[8,.8,.25],[0,0,7.4],m.metal);}
  void 0;
  void 0;

  // Four visible, ganged slide-contact decks, with mechanical end stops.
  // Pad and shoe radii here are exactly those used by contactRoute().
  const end = (spec.modes.length - 1) * D.contactSpacing;
  for (const y of D.contactY) {
    s.box(root, [end + 18, 2.5, .7], [D.contactX + end / 2, y + D.railOffsetY, D.contactZ], copper);
    for (let i = 0; i < spec.modes.length; i++)
      s.cylinder(root, D.padRadius, .7, [D.contactX + i * D.contactSpacing, y, D.contactZ], copper);
  }
  // Inside stop faces are one handle radius beyond the first/last detent.
  for (const x of [D.contactX - 10.5, D.contactX + end + 10.5])
    s.box(root, [5, 79, 18], [x, -216, 68], m.black);
  spec.labels.forEach((label, i) => void 0);
  void 0;
  void 0;
  const slider = new THREE.Group(); root.add(slider);
  for (const y of D.contactY) {
    s.box(slider, [4, 8, .8], [0, y - 4, D.shoeZ], brass);
    s.cylinder(slider, D.shoeRadius, 1.4, [0, y, D.shoeZ], brass);
    s.cylinder(slider, D.shoeRadius, 1.4, [0, y + D.railOffsetY, D.shoeZ], brass);
    s.cylinder(slider, 1.3, 3.6, [0, y - 4, 63], brass);
  }
  s.box(slider, [6, 69, 3], [0, -217, 66], m.black);
  s.cylinder(slider, 8, 8, [0, -217, 73], red);
  s.register('route', slider, ['press']);

  const terminals = {};
  const positions = {
    sp: [180, -94, 66], sn: [373, -94, 66],
    gp: [475, -83, 72], gn: [685, -83, 72],
    rp: [817, -87, 66], rn: [970, -87, 66],
    e1: [435, -178, 58], e2: [467, -178, 58],
    g1: [550, -174, 58], g2: [594, -174, 58],
    r1: [697, -178, 58], r2: [731, -178, 58],
  };
  for (const [id, p] of Object.entries(positions))
    terminals[id] = h.terminal(root, p, ['sn', 'gn', 'rn', 'e2', 'g2', 'r2'].includes(id) ? m.black : red);
  const lead = (a, b, lane, color) => {
    const p = terminals[a], q = terminals[b];
    h.cable(root, [p, [p[0], p[1] - 6, p[2] + 14], [p[0], lane, 86],
      [q[0], lane - 12, 86], [q[0], q[1] + 8, q[2] + 12], q], color, 1.9);
  };
  lead('sp', 'e1', -129, red); lead('sn', 'e2', -136, m.black);
  lead('gp', 'g1', -117, red); lead('gn', 'g2', -136, m.black);
  lead('rp', 'r1', -121, red); lead('rn', 'r2', -142, m.black);
  if (!half) {
    // Separate high-impedance voltage leads: both are switched open in G and
    // R-ONLY. They are NOT source-emf sense leads or a coil-voltage shortcut.
    const blue = s.mat('#30758c', .1, .55);
    const vp = h.terminal(root, [156, 106, 66], blue);
    const vn = h.terminal(root, [384, 106, 66], blue);
    const p = h.terminal(root, [434, -263, 58], blue);
    const q = h.terminal(root, [468, -263, 58], blue);
    h.cable(root, [vp, [133, 108, 92], [123, -139, 86], [130, -327, 75],
      [401, -327, 77], [434, -287, 83], p], blue, 1.7);
    h.cable(root, [vn, [408, 106, 93], [416, -113, 90], [410, -233, 85],
      [461, -280, 84], q], blue, 1.7);
    void 0;
    void 0;
    void 0;
  }
  for (const [x, text] of [[449, 'SOURCE + A'], [572, 'G'], [714, 'R']])
    void 0;

  const schematic = ()=>{};

  let maximum = 0;
  const bounds = new THREE.Box3();
  function recordClearance() {
    root.updateWorldMatrix(true, true);
    bounds.setFromObject(needle);
    const b = D.bezel;
    const gaps = [bounds.min.x - b.left, b.right - bounds.max.x,
      bounds.min.y - b.bottom, b.top - bounds.max.y, bounds.min.z - b.face,
      state.selectorPosition, end - state.selectorPosition,
      ...Object.values(knobs).map(k => k.position.z - 3.5 - 67),
      64.5 - 59, // slider support underside to faceplate (contact shoes excluded)
    ];
    maximum = Math.max(maximum, ...gaps.map(g => Math.max(0, -g)));
  }
  function update() {
    const reading = read();
    current([['I', reading.currentUA === null ? 'OVER RANGE' : `${reading.currentUA.toFixed(1)} µA`]]);
    auxiliary([[half ? '' : 'V',
      half ? '' : reading.voltageV === null ? 'ISOLATED' : `${reading.voltageV.toFixed(4)} V`]]);
    driveReadout([['', `${reading.drive.toFixed(3)} div`]]);
    boxReadout([['R', `${reading.resistanceOhm.toFixed(1)} Ω`]]);
    for (const [id, knob] of Object.entries(knobs)) h.spin(knob, -2 * Math.PI * state.winding[id]);
    power.lever.rotation.x = state.power ? -.28 : .28;
    lamp.material = state.power ? green : m.black;
    needle.rotation.z = (150 - 120 * state.fraction) * Math.PI / 180;
    if(zeroScrew)h.spin(zeroScrew,-2*Math.PI*state.zeroAdjust/.02);
    slider.position.x = D.contactX + state.selectorPosition;
    schematic(); recordClearance();
  }
  update();
  return {...s, render(view) {update(); s.render(view);}, audit() {
    recordClearance();
    return {max_recorded_penetration: maximum,
      scope: 'mm; moving hand vs dial/bezel, geared grips vs faceplates, selector travel stops and support clearance. '+
        'Intentional sliding electrical contacts, bearing/shaft joints and binding-post cable attachments excluded; not a general cable collision audit.'};
  }};
}
