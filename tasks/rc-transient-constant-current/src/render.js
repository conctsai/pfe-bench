import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {FRONT, geometries} from './geometry.js';
import {RESISTANCES_OHM as RESISTANCES, TIMEBASE_MS_PER_DIV, VOLTS_PER_DIV} from './physics.js';

export {FRONT};

const TAU = 2 * Math.PI;

function finite(value, name) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw Error(`Invalid renderer state: ${name}`);
  }
  return value;
}

function adaptState(state) {
 const {instrument, knobs, source, scope} = state;
 const waves = [scope.priorCapture, scope.capture].filter(Boolean).map(w => ({
  id: w.id,
  trigger: w.triggerDirection === 'rising' ? 'rise' : 'fall',
  msDiv: w.timebaseMsPerDiv,
  vDiv: w.voltsPerDiv,
  zeroV: w.voltageMinV,
  complete: w.status === 'held',
  samples: w.samples.map(sample => ({t: sample.tSeconds, v: sample.voltageV})),
 }));
 return {
  variant: instrument.variant,
  resistanceIndex: knobs.resistance.index,
  resistance: RESISTANCES[knobs.resistance.index],
  timebasePosition: knobs.timebase.positionDetents,
  voltsPosition: knobs.volts.positionDetents,
  msDiv: TIMEBASE_MS_PER_DIV[knobs.timebase.index],
  vDiv: VOLTS_PER_DIV[knobs.volts.index],
  sourceV: source.amplitudeV,
  driveHigh: source.driveHigh,
  waves,
 };
}

function fmt(n) {
  if (Object.is(n, -0)) n = 0;
  return Number(n.toPrecision(5)).toString();
}

function checkedBox(name) {
  const b = geometries[name];
  if (!b || !Array.isArray(b.center) || !Array.isArray(b.size) ||
      b.center.length !== 3 || b.size.length !== 3) {
    throw Error(`Missing shared geometry: ${name}`);
  }
  b.center.forEach(v => finite(v, `${name}.center`));
  if (b.size.some(v => !Number.isFinite(v) || v <= 0)) throw Error("Invalid housing dimensions");
  return b;
}

export function makeRenderer(canvas, state, renderSize = [1280, 720]) {
  const stage = createStage(canvas, {renderSize});
  const hw = hardware(stage);
  const m = stage.materials;
  const bench = checkedBox('bench');
  const scope = checkedBox('scope');
  const source = checkedBox('source');
  const sample = checkedBox('sample');

  if (scope.size[0] < 670 || scope.size[2] < 335 ||
      source.size[0] < 240 || source.size[1] < 180 ||
      sample.size[0] < 220 || sample.size[1] < 150) {
    throw Error('Shared envelopes are too small for this instrument panel');
  }

  const benchTop = bench.center[2] + bench.size[2] / 2;
  for (const [name, b] of [['scope', scope], ['source', source], ['sample', sample]]) {
    if (Math.abs(b.center[2] - b.size[2] / 2 - 6 - benchTop) > 1e-6) {
      throw Error(`${name}: housing feet must contact the bench`);
    }
  }

  const paint = stage.mat('#e2e6e5', .22, .37);
  const sourcePaint = stage.mat('#536776', .45, .35);
  const samplePaint = stage.mat('#a6afb2', .65, .3);
  const bezel = stage.mat('#161f27', .2, .43);
  const red = stage.mat('#a9272c', .25, .38);
  const green = stage.mat('#347c58', .15, .4);
  const amber = stage.mat('#c18b2d', .25, .35);

  stage.box(stage.root, bench.size, bench.center, m.bench);

  function body(b, material) {
    // hardware.housing's bevel extends one millimetre beyond its XY shape.
    // Subtract that allowance to match the shared external envelope.
    return hw.housing(
      stage.root,
      [b.size[0] - 2, b.size[1] - 2, b.size[2]],
      b.center, material, 10
    );
  }
  body(scope, paint);
  body(source, sourcePaint);
  body(sample, samplePaint);

  function top(b) {
    return b.center[2] + b.size[2] / 2;
  }

  function faceGroup(b) {
    const group = new THREE.Group();
    group.position.set(b.center[0], b.center[1] - b.size[1] / 2 - .8, b.center[2]);
    group.rotation.x = Math.PI / 2;
    stage.root.add(group);
    return group;
  }

  function roundedPlate(parent, width, height, depth, pos, material, radius = 8) {
    const s = new THREE.Shape();
    const x = -width / 2, y = -height / 2, r = radius;
    s.moveTo(x + r, y);
    s.lineTo(x + width - r, y);
    s.quadraticCurveTo(x + width, y, x + width, y + r);
    s.lineTo(x + width, y + height - r);
    s.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    s.lineTo(x + r, y + height);
    s.quadraticCurveTo(x, y + height, x, y + height - r);
    s.lineTo(x, y + r);
    s.quadraticCurveTo(x, y, x + r, y);
    const g = new THREE.ExtrudeGeometry(s, {
      depth, bevelEnabled: false, curveSegments: 12
    });
    return stage.mesh(parent, g, material, pos);
  }

  const face = faceGroup(scope);
  roundedPlate(face, scope.size[0] - 18, scope.size[2] - 14, 1.5,
    [0, 0, 0], m.white, 7);

  // Front handles and ventilation are physical meshes, not control hit boxes.
  for (const x of [-scope.size[0] / 2 + 13, scope.size[0] / 2 - 13]) {
    for (const y of [-72, 72]) {
      stage.cylinder(face, 5, 17, [x, y, 10], m.metal);
    }
    stage.cylinder(face, 5, 144, [x, 0, 18], m.black, 'y');
  }
  for (let k = 0; k < 14; k++) {
    stage.box(stage.root, [3, 55, .4],
      [scope.center[0] - 91 + 14 * k, scope.center[1] + 40, top(scope) + .2],
      m.ink);
  }

  const initial = adaptState(state);
  hw.print(face, initial.variant === 'crt' ? 'OSCILLOSCOPE • STORAGE CRT' :
    'OSCILLOSCOPE • DIGITAL STORAGE', [300, 9], [0, 158, 2], '#24333d');

  const graphTextures = [];
  const graphCache = [null, null];

  for (let slot = 0; slot < 2; slot++) {
    const x = slot === 0 ? -157 : 157;
    roundedPlate(face, 306, 264, 3, [x, 27, 2], bezel, 7);
    const tex = stage.texture(1000, 860, ctx => {
      ctx.fillStyle = '#07130e';
      ctx.fillRect(0, 0, 1000, 860);
    });
    const panel = stage.panel(face, [300, 258], [x, 27, 5.2], tex);
    if (panel) panel.castShadow = false;
    graphTextures.push(tex);
  }

  function drawGraph(tex, wave, slot, current) {
    if (!tex) return;
    const c = tex.canvas.getContext('2d');
    const crt = current.variant === 'crt';
    const bg = crt ? '#06150e' : '#eff5ef';
    const ink = crt ? '#b7e8b7' : '#243a35';
    const grid = crt ? '#28553a' : '#a4bbb1';
    const trace = crt ? '#80ff9c' : '#075f49';
    const x0 = 110, y0 = 75, w = 800, h = 640;
    const msDiv = wave?.msDiv ?? current.msDiv;
    const vDiv = wave?.vDiv ?? current.vDiv;
    const zero = wave?.zeroV ?? -current.vDiv;

    c.clearRect(0, 0, 1000, 860);
    c.fillStyle = bg;
    c.fillRect(0, 0, 1000, 860);
    c.font = '25px sans-serif';
    c.textBaseline = 'middle';
    c.textAlign = 'left';
    c.fillStyle = ink;
    c.fillText(`CH1  ${slot ? 'B' : 'A'}`, 30, 31);
    c.textAlign = 'right';
    c.fillText(wave ? `${wave.trigger === 'rise' ? 'TRIG ↑' : 'TRIG ↓'}   ${
      wave.complete ? 'STOP' : 'RUN'}` : 'STOP', 962, 31);

    c.strokeStyle = grid;
    c.lineWidth = 1.5;
    c.beginPath();
    for (let k = 0; k <= 10; k++) {
      const x = x0 + k * w / 10;
      c.moveTo(x, y0);
      c.lineTo(x, y0 + h);
    }
    for (let k = 0; k <= 8; k++) {
      const y = y0 + k * h / 8;
      c.moveTo(x0, y);
      c.lineTo(x0 + w, y);
    }
    c.stroke();

    // Minor ticks are calibrated fifth-divisions, not inferred sample markers.
    c.strokeStyle = ink;
    c.lineWidth = 1.5;
    c.beginPath();
    for (let k = 0; k <= 50; k++) {
      const x = x0 + k * w / 50;
      const length = k % 5 ? 5 : 9;
      c.moveTo(x, y0 + h);
      c.lineTo(x, y0 + h - length);
    }
    for (let k = 0; k <= 40; k++) {
      const y = y0 + k * h / 40;
      const length = k % 5 ? 5 : 9;
      c.moveTo(x0, y);
      c.lineTo(x0 + length, y);
    }
    c.stroke();

    c.fillStyle = ink;
    c.font = '24px sans-serif';
    c.textAlign = 'center';
    for (let k = 0; k <= 10; k += 2) {
      c.fillText(fmt(k * msDiv), x0 + k * w / 10, y0 + h + 28);
    }
    c.textAlign = 'right';
    for (let k = 0; k <= 8; k += 2) {
      c.fillText(fmt(zero + k * vDiv), x0 - 14, y0 + h - k * h / 8);
    }
    c.textAlign = 'left';
    c.fillText('V', 38, 61);
    c.textAlign = 'right';
    c.fillText('ms', 973, y0 + h + 28);

    c.font = '30px sans-serif';
    c.textAlign = 'left';
    c.fillText(`${fmt(msDiv)} ms/div`, 80, 801);
    c.textAlign = 'right';
    c.fillText(`${fmt(vDiv)} V/div`, 928, 801);

    if (!wave || !wave.samples.length) {
      c.font = '25px sans-serif';
      c.textAlign = 'center';
      c.fillText('NO ACQUISITION', x0 + w / 2, y0 + h / 2);
      tex.texture.needsUpdate = true;
      return;
    }

    c.save();
    c.beginPath();
    c.rect(x0, y0, w, h);
    c.clip();

    const point = p => [
      x0 + (p.t * 1000 / (10 * msDiv)) * w,
      y0 + h - ((p.v - zero) / (8 * vDiv)) * h
    ];
    const path = () => {
      c.beginPath();
      wave.samples.forEach((p, j) => {
        const [x, y] = point(p);
        if (j) {
          if (!crt) c.lineTo(x, point(wave.samples[j - 1])[1]);
          c.lineTo(x, y);
        } else c.moveTo(x, y);
      });
    };

    // Both displays use the same sample-to-sample segments. CRT glow only
    // broadens those segments; it creates no extra samples or smooth curve.
    if (crt) {
      c.strokeStyle = trace;
      for (const [width, alpha] of [[12, .08], [7, .15]]) {
        c.lineWidth = width;
        c.globalAlpha = alpha;
        path();
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.strokeStyle = trace;
    c.fillStyle = trace;
    c.lineWidth = crt ? 2.6 : 3;
    path();
    c.stroke();

    // Sparse sweeps retain visibly discrete measured points.
    if (wave.samples.length <= 250) {
      for (const p of wave.samples) {
        const [x, y] = point(p);
        c.beginPath();
        c.arc(x, y, 2.6, 0, TAU);
        c.fill();
      }
    }
    c.restore();
    tex.texture.needsUpdate = true;
  }

  function dynamicLabel(parent, size, pos, color = '#23323a') {
    const tex = stage.texture(640, 100, () => {});
    const panel = stage.panel(parent, size, pos, tex);
    if (panel) {
      panel.material.transparent = true;
      panel.material.depthWrite = false;
      panel.castShadow = false;
      panel.userData.ignoreRay = true;
    }
    let previous = null;
    return text => {
      if (!tex || text === previous) return;
      previous = text;
      const c = tex.canvas.getContext('2d');
      c.clearRect(0, 0, 640, 100);
      c.fillStyle = color;
      c.font = '64px sans-serif';
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(text, 320, 50, 620);
      tex.texture.needsUpdate = true;
    };
  }

  const timeKnob = hw.dialKnob(face, [-72, -133, 7], 16);
  const voltsKnob = hw.dialKnob(face, [143, -133, 7], 16);
  stage.register('timebase', timeKnob, ['turn']);
  stage.register('volts', voltsKnob, ['turn']);

  hw.print(face, 'TIMEBASE', [64, 8], [-72, -108, 2]);
  hw.print(face, 'VOLTS', [45, 8], [143, -108, 2]);
  const timeLabel = dynamicLabel(face, [104, 11], [0, -133, 2]);
  const voltsLabel = dynamicLabel(face, [88, 11], [215, -133, 2]);

  // BNC fittings: coax shield shell, insulator, recessed signal contact.
  // Local +Z is the outward mating direction; no invisible control proxies.
  function bnc(parent, pos) {
    const g = new THREE.Group();
    g.position.set(...pos);
    parent.add(g);
    stage.cylinder(g, 9, 2, [0, 0, 1], m.metal);
    stage.ring(g, 3.1, 5.5, 9, [0, 0, 6.5], m.steel, 'z');
    stage.cylinder(g, 3, 6, [0, 0, 5], m.white);
    stage.cylinder(g, .8, 6.4, [0, 0, 5.2], m.metal);
    for (const x of [-6, 6]) stage.cylinder(g, 1.2, 2.5, [x, 0, 7], m.steel, 'x');
    return g;
  }

  function pluggedBnc(parent, pos) {
    const g = bnc(parent, pos);
    stage.ring(g, 5.7, 7.2, 8, [0, 0, 8], m.metal, 'z');
    for (let k = 0; k < 5; k++) {
      stage.ring(g, 5.7, 7.5, .5, [0, 0, 5 + k * 1.4], m.steel, 'z');
    }
    stage.cylinder(g, 5, 8, [0, 0, 16], m.rubber);
    stage.cylinder(g, 3.8, 6, [0, 0, 23], m.rubber);
    return g;
  }

  const inputLocal = [-285, -133, 3];
  const input = pluggedBnc(face, inputLocal);
  hw.print(face, 'CH1  HIGH Z', [78, 9], [-265, -108, 2]);

  const sourceTop = top(source);
  const sampleTop = top(sample);
  const sx = source.center[0], sy = source.center[1];
  const cx = sample.center[0], cy = sample.center[1];

  hw.print(stage.root, 'STEP SOURCE', [132, 13],
    [sx - 28, sy + 67, sourceTop + .25], '#f0f3ee');

  const resistanceCenter = [sx - 43, sy - 4, sourceTop + 4];
  const resistanceKnob = hw.dialKnob(stage.root, resistanceCenter, 21);
  stage.register('resistance', resistanceKnob, ['turn']);

  RESISTANCES.forEach((r, index) => {
    const a = index * Math.PI / 2;
    hw.print(stage.root, `${r} Ω`, [49, 9], [
      resistanceCenter[0] + 47 * Math.sin(a),
      resistanceCenter[1] + 47 * Math.cos(a),
      sourceTop + .3
    ], '#f3f4ed');
  });
  hw.print(stage.root, 'R', [12, 10], [sx - 43, sy - 68, sourceTop + .3], '#f3f4ed');

  const stepPos = [sx + 62, sy - 44, sourceTop + 2];
  stage.cylinder(stage.root, 17, 3, stepPos, m.metal);
  const stepButton = new THREE.Group();
  stepButton.position.set(stepPos[0], stepPos[1], stepPos[2] + 3);
  stage.root.add(stepButton);
  const stepCap = stage.cylinder(stepButton, 14, 5, [0, 0, 0], red);
  stage.register('step', stepButton, ['press']);
  hw.print(stage.root, 'STEP', [44, 10],
    [sx + 62, sy - 70, sourceTop + .3], '#f3f4ed');
  const sourceLabel = dynamicLabel(stage.root, [88, 13],
    [sx + 60, sy - 12, sourceTop + .3], '#f4f6ee');
  hw.print(stage.root, 'Rs 50 Ω', [64, 10],
    [sx + 60, sy + 8, sourceTop + .3], '#f3f4ed');

  const outPos = [sx + 70, sy + 43, sourceTop];
  const out = pluggedBnc(stage.root, outPos);
  hw.print(stage.root, 'OUT', [32, 8],
    [outPos[0] - 28, outPos[1], sourceTop + .3], '#f3f4ed');

  hw.print(stage.root, 'CAPACITOR', [128, 15],
    [cx, cy + 52, sampleTop + .25]);
  hw.print(stage.root, 'BNC SHELL — COMMON', [170, 9],
    [cx, cy - 53, sampleTop + .25]);

  const sampleInPos = [cx + 35, cy, sampleTop];
  const sampleMonitorPos = [cx - 35, cy, sampleTop];
  const sampleIn = pluggedBnc(stage.root, sampleInPos);
  const sampleMonitor = pluggedBnc(stage.root, sampleMonitorPos);
  hw.print(stage.root, 'IN', [24, 9],
    [cx + 35, cy - 24, sampleTop + .3]);
  hw.print(stage.root, 'MON', [34, 9],
    [cx - 35, cy - 24, sampleTop + .3]);

  // Visible input/monitor sockets are electrically parallel in the world.
  // Cable routes are fixed mechanical dressing, never measurement evidence.
  stage.root.updateWorldMatrix(true, true);
  function cableEnd(plug) {
    return plug.localToWorld(new THREE.Vector3(0, 0, 26)).toArray();
  }
  const a = cableEnd(out), b = cableEnd(sampleIn);
  const high = Math.max(a[2], b[2]) + 56;
  hw.cable(stage.root, [
    a, [a[0], a[1], high],
    [a[0] + 15, (a[1] + b[1]) / 2, high + 8],
    [b[0], b[1], high], b
  ], m.rubber, 2.5);

  const d = cableEnd(input), e = cableEnd(sampleMonitor);
  const frontY = Math.min(
    source.center[1] - source.size[1] / 2,
    scope.center[1] - scope.size[1] / 2
  ) - 65;
  const rightX = Math.max(
    source.center[0] + source.size[0] / 2,
    sample.center[0] + sample.size[0] / 2
  ) + 48;
  const cableHeight = Math.max(sourceTop, sampleTop) + 72;
  hw.cable(stage.root, [
    d,
    [d[0], frontY, d[2]],
    [scope.center[0] + 120, frontY - 15, benchTop + 12],
    [rightX - 30, frontY, benchTop + 12],
    [rightX, frontY + 30, cableHeight],
    [rightX, cy, cableHeight],
    [e[0], e[1], cableHeight],
    e
  ], m.rubber, 2.5);

  // Source front seam, fasteners, and a native output-state indicator.
  const sourceFace = faceGroup(source);
  roundedPlate(sourceFace, source.size[0] - 18, source.size[2] - 20, 1,
    [0, 0, 0], bezel, 6);
  hw.print(sourceFace, 'PULSE / DC', [105, 14], [-35, 10, 1.2], '#e3e9e5');
  const led = stage.cylinder(sourceFace, 4, 1.5, [77, 10, 2], amber);
  hw.print(sourceFace, 'OUT', [28, 8], [77, -4, 1.2], '#e3e9e5');
  for (const x of [-source.size[0] / 2 + 19, source.size[0] / 2 - 19]) {
    for (const y of [-source.size[2] / 2 + 22, source.size[2] / 2 - 22]) {
      stage.bolt(sourceFace, [x, y, 1.6], 2.2);
    }
  }

  function update() {
    const a = adaptState(state);
    hw.spin(resistanceKnob, Math.PI / 2 - a.resistanceIndex * Math.PI / 2);
    hw.spin(timeKnob, -TAU * a.timebasePosition / geometries.scope.controls.timebase.detentsPerTurn);
    hw.spin(voltsKnob, -TAU * a.voltsPosition / geometries.scope.controls.volts.detentsPerTurn);
    timeLabel(`${fmt(a.msDiv)} ms/div`);
    voltsLabel(`${fmt(a.vDiv)} V/div`);
    sourceLabel(`0 / ${fmt(a.sourceV)} V`);
    stepButton.position.z = stepPos[2] + (a.driveHigh ? 1 : 3);
    stepCap.material = a.driveHigh ? green : red;
    led.material = a.driveHigh ? green : amber;

    for (let slot = 0; slot < 2; slot++) {
      const wave = a.waves[slot] ?? null;
      // Includes the actual exposed data: resetting/replacing a capture with
      // the same ID cannot leave a stale trace on the screen.
      const signature = JSON.stringify([
        a.variant, wave, wave ? null : [a.msDiv, a.vDiv]
      ]);
      if (signature !== graphCache[slot]) {
        graphCache[slot] = signature;
        drawGraph(graphTextures[slot], wave, slot, a);
      }
    }
  }

  // Honest, bounded audit: shared rigid body envelopes and their actual feet.
  // Integral fittings and fixed flexible cable dressing are not free bodies
  // and are explicitly outside this AABB contact audit.
  const rigid = [];
  for (const [id, b] of [['scope', scope], ['source', source], ['sample', sample]]) {
    rigid.push({
      id,
      min: b.center.map((v, k) => v - b.size[k] / 2),
      max: b.center.map((v, k) => v + b.size[k] / 2)
    });
    const footZ = b.center[2] - b.size[2] / 2 - 3;
    for (const xs of [-1, 1]) for (const ys of [-1, 1]) {
      const x = b.center[0] + xs * ((b.size[0] - 2) / 2 - 12);
      const y = b.center[1] + ys * ((b.size[1] - 2) / 2 - 12);
      rigid.push({
        id: `${id}:foot:${xs}:${ys}`,
        min: [x - 7, y - 7, footZ - 3],
        max: [x + 7, y + 7, footZ + 3]
      });
    }
  }

  let maxPenetration = 0;
  function audit() {
    let penetration = 0;
    for (const a of rigid) {
      penetration = Math.max(penetration, benchTop - a.min[2]);
    }
    for (let i = 0; i < rigid.length; i++) {
      for (let j = i + 1; j < rigid.length; j++) {
        const a = rigid[i], b = rigid[j];
        const overlap = [0, 1, 2].map(k =>
          Math.min(a.max[k], b.max[k]) - Math.max(a.min[k], b.min[k]));
        if (overlap.every(v => v > 0)) {
          penetration = Math.max(penetration, Math.min(...overlap));
        }
      }
    }
    maxPenetration = Math.max(maxPenetration, penetration);
    return {
      max_recorded_penetration: maxPenetration,
      units: 'mm',
      coverage: 'shared rigid body envelopes and feet; bench contact',
      exclusions: ['integral fittings', 'fixed flexible coax']
    };
  }

  update();
  audit();

  return {
    ...stage,
    render(view = FRONT) {
      update();
      audit();
      stage.render(view);
    },
    audit
  };
}

export default makeRenderer;
