import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {CC_FRONT, CC_GEOMETRY as G} from './constant-current-geometry.js';
import {CC, buttonDepthMm} from './constant-current-physics.js';
import {drawLogger, drawSource, drawAmmeter} from './constant-current-display.js';
import {visibleSample} from './constant-current-world.js';
import {METROLOGY} from './constant-current-metrology.js';

export function makeConstantCurrentRenderer(canvas, state, renderSize = [1280, 720], read) {
  const stage = createStage(canvas, {renderSize});
  const hw = hardware(stage), m = stage.materials;
  const ivory = stage.mat('#dbe1df', .22, .48), slate = stage.mat('#485b6c', .4, .43);
  const teal = stage.mat('#397d7e', .35, .4), red = stage.mat('#ac3c35', .22, .47);
  const black = stage.mat('#17232d', .2, .45), blue = stage.mat('#5c94bd', .2, .5);
  const orange = stage.mat('#c98255', .2, .5), green = stage.mat('#7ebda4', .15, .45);
  const benchTop = G.bench.center[2] + G.bench.size[2] / 2;
  stage.box(stage.root, G.bench.size, G.bench.center, m.bench);
  const faces = {};
  const enclosures = [['logger', G.logger, ivory], ['source', G.source, slate], ['sample', G.sample, teal]];
  if (state.instrument.hardened) enclosures.push(['calibration', G.calibration, ivory]);
  for (const [id, body, paint] of enclosures) {
    if (Math.abs(body.center[2] - body.size[2] / 2 - 6 - benchTop) > 1e-9) throw Error('Floating enclosure');
    hw.housing(stage.root, [body.size[0] - 2, body.size[1] - 2, body.size[2]], body.center, paint, 9);
    const face = new THREE.Group();
    face.position.set(body.center[0], body.center[1] - body.size[1] / 2 - .8, body.center[2]);
    face.rotation.x = Math.PI / 2; stage.root.add(face); faces[id] = face;
    stage.box(face, [body.size[0] - 14, body.size[2] - 14, 1.5], [0, 0, 0], id === 'logger' ? m.white : paint);
    for (const x of [-body.size[0] / 2 + 18, body.size[0] / 2 - 18]) {
      for (const y of [-body.size[2] / 2 + 17, body.size[2] / 2 - 17]) stage.bolt(face, [x, y, 1.3], 2.1);
    }
  }
  const logger = faces.logger, source = faces.source, sample = faces.sample;
  hw.print(logger, state.instrument.hardened ? 'V / P / I SINGLE-SWEEP RECORDER'
    : 'TWO-CHANNEL SINGLE-SWEEP RECORDER', [371, 10], [0, 196, 1.7]);
  hw.print(source, 'REGULATED MICROCURRENT SOURCE', [354, 11], [0, 191, 1.7], '#edf3f4');
  hw.print(sample, 'CAPACITOR / RESET MODULE', [230, 9], [0, -43, 1.7], '#eef5ee');
  function display(parent, size, pos, resolution) {
    stage.box(parent, [size[0] + 8, size[1] + 8, 2.4], [pos[0], pos[1], 2.2], black);
    const texture = stage.texture(...resolution, () => {});
    const panel = stage.panel(parent, size, [pos[0], pos[1], 3.5], texture);
    if (panel) panel.castShadow = false;
    return texture;
  }
  const graphTex = display(logger, [624, 282], [0, 40], [1600, 724]);
  const sourceTex = display(source, [360, 128], [0, 105], [1000, 356]);
  const ampTex = display(sample, [245, 54], [0, 5], [1000, 220]);

  function smallLabel(parent, size, pos, color = '#27343d') {
    const tex = stage.texture(700, 100, () => {});
    const panel = stage.panel(parent, size, pos, tex);
    if (panel) { panel.material.transparent = true; panel.material.depthWrite = false;
      panel.castShadow = false; panel.userData.ignoreRay = true; }
    let previous;
    return text => {
      if (!tex || previous === text) return;
      previous = text; const c = tex.canvas.getContext('2d');
      c.clearRect(0, 0, 700, 100); c.fillStyle = color; c.font = '66px sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(text, 350, 50, 686);
      tex.texture.needsUpdate = true;
    };
  }
  const knobs = {};
  const dialSpecs = [['timebase', logger, 17], ['volts', logger, 17],
    ['cursorA', logger, 17], ['cursorB', logger, 17], ['current', source, 24],
    ['compliance', source, 24], ['mode', source, 24]];
  if (state.instrument.hardened) dialSpecs.push(['route', faces.calibration, 19],
    ['probe', faces.calibration, 19], ['fixture', faces.calibration, 19]);
  for (const [id, parent, radius] of dialSpecs) {
    knobs[id] = hw.dialKnob(parent, G.controls[id], radius);
    stage.register(id, knobs[id], ['turn']);
    if (id !== 'mode') {
      for (let k = 0; k < 12; k++) {
        const angle = k * Math.PI / 6;
        const tick = stage.box(parent, [1, 3.5, .18], [G.controls[id][0] + (radius + 5) * Math.sin(angle),
          G.controls[id][1] + (radius + 5) * Math.cos(angle), 1.6], parent === source ? m.white : black);
        tick.rotation.z = -angle;
      }
    }
  }
  for (const [id, title, color] of [['timebase', 'TIME / DIV', '#27343d'], ['volts', 'VOLTS / DIV', '#27343d'],
    ['cursorA', 'CURSOR A', '#23527e'], ['cursorB', 'CURSOR B', '#974c36']]) {
    const x = G.controls[id][0];
    hw.print(logger, title, [87, 9], [x, -122, 1.7], color);
  }
  const timeLabel = smallLabel(logger, [100, 10], [-263, -191, 1.7]);
  const voltsLabel = smallLabel(logger, [100, 10], [-154, -191, 1.7]);
  for (const id of ['cursorA', 'cursorB']) hw.print(logger, '100 pts / turn', [91, 8], [G.controls[id][0], -191, 1.7]);
  hw.print(source, 'CURRENT', [106, 10], [-95, -31, 1.7], '#eef3f4');
  hw.print(source, 'VOLTAGE LIMIT', [119, 10], [95, -31, 1.7], '#eef3f4');
  hw.print(source, '2 µA / turn', [83, 8], [-109, -49, 1.7], '#eef3f4');
  hw.print(source, '1 V / turn', [83, 8], [109, -49, 1.7], '#eef3f4');
  for (let i = 0; i < 3; i++) {
    const theta = 3 * Math.PI / 4 - i * Math.PI / 4;
    const [cx, cy] = G.controls.mode;
    stage.cylinder(source, 1.7, .4, [cx + 34 * Math.cos(theta), cy + 34 * Math.sin(theta), 1.8], m.white);
    hw.print(source, ['RESET', 'HOLD', 'CHARGE'][i], [60, 9],
      [cx + 69 * Math.cos(theta), cy + 60 * Math.sin(theta), 1.7], '#f5f2dd');
  }

  const buttons = {}, caps = {};
  for (const [id, title, material] of [['acquire', 'ACQUIRE', green], ['memory', 'MEM', blue]]) {
    const group = new THREE.Group(); group.position.set(...G.controls[id]); logger.add(group);
    stage.ring(group, 10.5, 15, 3, [0, 0, 0], m.metal, 'z');
    const cap = stage.cylinder(group, 10, 4, [0, 0, 8], material);
    stage.register(id, group, ['press']); buttons[id] = group; caps[id] = cap;
    hw.print(logger, title, [69, 9], [G.controls[id][0], -122, 1.7]);
  }
  hw.print(logger, 'SINGLE', [65, 8], [203, -191, 1.7]);
  hw.print(logger, 'LAST / NOW', [66, 8], [279, -191, 1.7]);

  let routeLabel, probeLabel, fixtureLabel, guardCarriage;
  if (state.instrument.hardened) {
    const patch = faces.calibration;
    hw.print(patch, 'INPUT', [60, 10], [-166, 43, 1.7]);
    hw.print(patch, 'ROUTE', [79, 9], [-270, -28, 1.7]);
    hw.print(patch, 'PROBE', [92, 9], [-166, -28, 1.7]);
    hw.print(patch, 'SAMPLE', [79, 9], [-62, -28, 1.7]);
    routeLabel = smallLabel(patch, [85, 10], [-270, -45, 1.7]);
    probeLabel = smallLabel(patch, [85, 10], [-166, -45, 1.7]);
    fixtureLabel = smallLabel(patch, [85, 10], [-62, -45, 1.7]);
    // Separate cabled reference sources and a two-terminal capacitor standard.
    // Their only inscriptions are terminal identities and marked standard values.
    for (const [i, title, value, paint] of [
      [0, 'V', '5.000 V', slate], [1, 'P', '2.500 V', slate],
      [2, 'I', '8.000 µA', slate], [3, 'CLK', '1.000000 Hz', black],
      [4, 'C', '0.4700 µF', blue],
    ]) {
      const x = 14 + i * 64;
      const unit = new THREE.Group(); unit.position.set(x, 0, 2); patch.add(unit);
      stage.box(unit, [57, 76, 16], [0, 0, 8], paint);
      for (const dx of [-22, 22]) for (const dy of [-31, 31]) stage.bolt(unit, [dx, dy, 16.2], 1.6);
      for (const dx of [-14, 14]) {
        stage.cylinder(unit, 3, 5, [dx, -22, 19], dx < 0 ? red : m.metal);
        hw.cable(patch, [[x + dx, -22, 26], [x + dx, -58, 26],
          [-40 - i * 8, -58, 26], [-40 - i * 8, -58, 2]], m.rubber, .7);
      }
      hw.print(unit, title, [35, 8], [0, 22, 16.3], '#edf3f4');
      hw.print(unit, value, [51, 7.5], [0, 0, 16.3], '#edf3f4');
    }
    const top = G.sample.center[2] + G.sample.size[2] / 2;
    stage.box(stage.root, [84, 28, 2], [966, -236, top + 1], ivory);
    stage.box(stage.root, [4, 15, 6], [926, -236, top + 5], m.metal);
    for (const y of [-251, -221]) {
      stage.box(stage.root, [86, 2, 3], [966, y, top + 3.5], m.steel);
      for (const x of [925, 1007]) stage.bolt(stage.root, [x, y, top + 5.2], 1.5);
    }
    for (let mm = 0; mm <= 70; mm++) {
      stage.box(stage.root, [.35, mm % 10 === 0 ? 3.5 : 1.8, .1],
        [928 + mm, -257, top + .2], black);
      if (mm % 10 === 0) hw.print(stage.root, String(mm), [7, 4.2],
        [928 + mm, -263, top + .3]);
    }
    hw.print(stage.root, 'GAP / mm', [37, 5], [962, -271, top + .3]);
    guardCarriage = new THREE.Group(); stage.root.add(guardCarriage);
    stage.box(guardCarriage, [4, 15, 6], [0, 0, 3], m.metal);
    stage.box(guardCarriage, [2, 15, .5], [0, 7.5, 3.25], m.metal);
    stage.cylinder(guardCarriage, 4, 6, [0, 0, 9], black);
    stage.register('guard', guardCarriage, ['pick']);
    stage.box(stage.root, [28, 18, 18], [945, -289, top + 10], orange);
    stage.box(stage.root, [24, 3, 3], [979, -289, top + 3.5], m.white);
    hw.cable(stage.root, [[960, -289, top + 3], [966, -289, top + 3]], m.metal, .7);
    hw.cable(stage.root, [[992, -289, top + 3], [1002, -289, top + 3], [1002, -279, top + 14]], m.metal, .7);
    hw.print(stage.root, 'P', [9, 6], [957, -307, top + .3], '#eff6ee');
    hw.print(stage.root, 'GND', [24, 5], [1017, -236, top + .3], '#eff6ee');
  }

  // Fixed plugs and strain reliefs. Their endpoints define the actual routes.
  function plug(parent, position, material = m.rubber) {
    const group = new THREE.Group(); group.position.set(...position); parent.add(group);
    stage.cylinder(group, 8, 2, [0, 0, 1], m.metal);
    stage.ring(group, 3, 6.4, 7, [0, 0, 5], m.steel, 'z');
    stage.cylinder(group, 5.2, 9, [0, 0, 11], material);
    stage.cylinder(group, 3.6, 7, [0, 0, 19], material);
    return group;
  }
  const srcPlus = plug(source, [-140, -175, 2], red);
  const srcCommon = plug(source, [140, -175, 2]);
  const srcReset = plug(source, [-68, -175, 2], blue);
  hw.print(source, 'OUT +', [45, 8], [-140, -157, 1.7], '#fff0e5');
  hw.print(source, 'COM', [40, 8], [140, -157, 1.7], '#eef4f5');
  hw.print(source, 'RESET', [49, 8], [-68, -157, 1.7], '#eef4f5');
  const top = G.sample.center[2] + G.sample.size[2] / 2;
  const inPlus = plug(stage.root, [910, -212, top], red);
  const common = plug(stage.root, [1070, -212, top]);
  const reset = plug(stage.root, [866, -220, top], blue);
  const monitor = plug(stage.root, [866, -270, top]);
  const input = plug(logger, [-301, -111, 2]);
  if (state.instrument.hardened) {
    hw.cable(stage.root, [[1007, -221, top + 5], [1022, -215, top + 19],
      [1056, -200, top + 24], [1070, -212, top + 23]], m.rubber, 1.3);
  }
  hw.print(logger, 'V + I LINK', [81, 8], [-234, -110, 1.7]);
  for (const [label, x, y] of [['IN +', 910, -191], ['COM', 1070, -191], ['RESET', 866, -201]]) {
    hw.print(stage.root, label, [44, 8], [x, y, top + .3], '#eff6ee');
  }
  hw.print(stage.root, 'V / I', [39, 8], [866, -292, top + .3], '#eff6ee');
  hw.print(stage.root, 'SAMPLE', [92, 11], [964, -299, top + .3], '#eff6ee');
  // A fixed, unmarked encapsulated capacitor; the casing has no property readout.
  stage.box(stage.root, [56, 32, 2], [1033, -279, top + 1], m.white);
  stage.box(stage.root, [47, 23, 29], [1033, -279, top + 17], blue);
  const capFace = new THREE.Group(); capFace.position.set(1033, -290.7, top + 17);
  capFace.rotation.x = Math.PI / 2; stage.root.add(capFace);
  hw.print(capFace, 'Cx', [23, 12], [0, 0, .2], '#f1f5ed');
  for (const x of [1002, 1064]) {
    stage.cylinder(stage.root, 2.2, 13, [x, -279, top + 7.5], m.metal);
    hw.cable(stage.root, [[x, -279, top + 14], [x, -279, top + 21],
      [x < 1033 ? 1010 : 1056, -279, top + 21]], m.metal, 1.1);
  }
  stage.root.updateWorldMatrix(true, true);
  const end = object => object.localToWorld(new THREE.Vector3(0, 0, 23)).toArray();
  const a = end(srcPlus), b = end(inPlus), c = end(srcCommon), d = end(common);
  hw.cable(stage.root, [a, [805, -117, 45], [795, -172, 158], [852, -228, 173], b], red, 2.7);
  hw.cable(stage.root, [c, [1172, -107, 56], [1183, -219, 172], [1110, -243, 173], d], m.rubber, 2.7);
  hw.cable(stage.root, [end(srcReset), [864, -116, 82], [858, -152, 171], [868, -195, 174], end(reset)], blue, 2.3);
  hw.cable(stage.root, [end(monitor), [806, -312, 175], [734, -349, 47],
    [194, -346, 20], [60, -192, 79], end(input)], m.rubber, 3.1);
  // These are cabled assemblies, not draggable objects or oversized hit proxies.
  for (let k = 0; k < 13; k++) stage.box(stage.root, [3, 65, .4],
    [G.logger.center[0] - 90 + k * 14, 99, 426.2], black);
  if (state.instrument.hardened) {
    const board = new THREE.Group();
    board.position.set(145, 22, 426.2); stage.root.add(board);
    stage.box(board, [106, 100, 1.6], [0, 0, 1], green);
    for (const x of [-47, 47]) for (const y of [-43, 43]) stage.bolt(board, [x, y, 2.2], 1.7);
    stage.box(board, [86, 1.2, .2], [0, 33, 1.9], m.metal);
    for (let j = 0; j < 3; j++) {
      const x = -30 + 30 * j;
      for (const y of [-39, 39]) stage.cylinder(board, 1.5, 2, [x - 5, y, 3], m.metal);
      for (let section = 0; section < 2; section++) {
        const y = -25 + section * 32;
        hw.cable(board, [[x - 5, y - 14, 3], [x - 5, y - 6, 4]], m.metal, .6);
        stage.cylinder(board, 3, 12, [x - 5, y, 5], ivory, 'y');
        hw.cable(board, [[x - 5, y + 6, 4], [x - 5, y + 18, 3]], m.metal, .6);
        stage.box(board, [9, 10, 10], [x + 6, y + 12, 7], blue);
        hw.cable(board, [[x - 5, y + 10, 3], [x + 2, y + 10, 3]], m.metal, .6);
        hw.cable(board, [[x + 10, y + 14, 3], [x + 13, y + 14, 2],
          [x + 13, 33, 2]], m.metal, .6);
      }
      hw.cable(board, [[x - 5, 25, 3], [x - 5, 39, 3]], m.metal, .6);
    }
  }

  let signature = null, sourceSignature = null;
  function update() {
    const r = read();
    if (r.chart) {
      const buffer = state.scope.memory ? state.scope.priorCapture : state.scope.capture;
      r.chart.samples = buffer.samples.map(s => visibleSample(s, buffer));
    }
    for (const id of ['current', 'compliance']) hw.spin(knobs[id], Math.PI / 2 - 2 * Math.PI * state.knobs[id].positionTurns);
    hw.spin(knobs.mode, 3 * Math.PI / 4 - state.knobs.mode.positionDetents * Math.PI / 4);
    for (const id of ['timebase', 'volts']) hw.spin(knobs[id], Math.PI / 2 - 2 * Math.PI * state.knobs[id].positionDetents / CC.rangeDetentsPerTurn);
    if (state.instrument.hardened) {
      for (const id of ['route', 'probe', 'fixture']) hw.spin(knobs[id],
        Math.PI / 2 - 2 * Math.PI * state.knobs[id].positionDetents / CC.rangeDetentsPerTurn);
      routeLabel(r.panel.route); probeLabel(r.panel.probeRange ? 'x10' : 'x1');
      fixtureLabel(r.panel.fixtureIndex ? 'STD' : 'DUT');
      guardCarriage.position.set(930 + state.guard.gapMm, -236, G.sample.center[2] + G.sample.size[2] / 2 + 2);
    }
    for (const id of ['cursorA', 'cursorB']) hw.spin(knobs[id], Math.PI / 2 - 2 * Math.PI * state.knobs[id].positionSamples / CC.cursorSamplesPerTurn);
    for (const id of ['acquire', 'memory']) caps[id].position.z = 8 - buttonDepthMm(state.buttons[id].pressedAtSeconds, state.physical.timeSeconds);
    caps.memory.material = r.panel.memory ? orange : blue;
    timeLabel(`${r.panel.selectedTimebaseSeconds.toFixed(3)} s/div`);
    voltsLabel(`${r.panel.selectedVoltsPerDiv.toFixed(2)} V/div`);
    const next = JSON.stringify(r);
    if (next !== signature) { drawLogger(graphTex, r); drawAmmeter(ampTex, r); signature = next; }
    const nextSource = JSON.stringify([r.panel.currentSetUA, r.panel.complianceV, r.panel.contact, r.panel.regulation]);
    if (nextSource !== sourceSignature) { drawSource(sourceTex, r); sourceSignature = nextSource; }
  }

  // Rigid envelope and foot audit from the very dimensions used to build meshes.
  const rigid = [];
  for (const [id] of enclosures) {
    const b = G[id];
    rigid.push({id, min: b.center.map((v, i) => v - b.size[i] / 2), max: b.center.map((v, i) => v + b.size[i] / 2)});
    for (const xs of [-1, 1]) for (const ys of [-1, 1]) {
      const x = b.center[0] + xs * ((b.size[0] - 2) / 2 - 12);
      const y = b.center[1] + ys * ((b.size[1] - 2) / 2 - 12);
      const bottom = b.center[2] - b.size[2] / 2;
      rigid.push({id: `${id}:foot:${xs}:${ys}`, min: [x - 7, y - 7, bottom - 6], max: [x + 7, y + 7, bottom]});
    }
  }
  let maxPenetration = 0;
  function audit() {
    let penetration = 0;
    for (const a of rigid) penetration = Math.max(penetration, benchTop - a.min[2]);
    for (let i = 0; i < rigid.length; i++) for (let j = i + 1; j < rigid.length; j++) {
      const overlap = [0, 1, 2].map(k => Math.min(rigid[i].max[k], rigid[j].max[k]) - Math.max(rigid[i].min[k], rigid[j].min[k]));
      if (overlap.every(v => v > 0)) penetration = Math.max(penetration, Math.min(...overlap));
    }
    for (const id of ['acquire', 'memory']) {
      const depth = 8 - caps[id].position.z;
      penetration = Math.max(penetration, depth - CC.buttonTravelMm, -depth);
    }
    if (state.instrument.hardened) {
      penetration = Math.max(penetration, METROLOGY.guardMinMm - state.guard.gapMm,
        state.guard.gapMm - METROLOGY.guardMaxMm);
    }
    maxPenetration = Math.max(maxPenetration, penetration);
    return {max_recorded_penetration: maxPenetration, units: 'mm',
      coverage: 'rigid enclosures and feet; spring plungers; grounded carriage constrained to a nonintersecting rail',
      exclusions: ['integral fittings and capacitor leads', 'fixed dressed multicore/banana leads'],
      selectorPosition: state.knobs.mode.positionDetents,
      maxChargeBalanceErrorC: state.physical.maxChargeBalanceErrorC};
  }
  update(); audit();
  return {...stage,
    render(view = CC_FRONT) { update(); audit(); stage.render(view); }, audit};
}
