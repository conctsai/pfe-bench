import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {FRONT, geometries} from './geometry.js';

export {FRONT};

const copy = value => structuredClone(value);

function describeGeometry() {
 const {rail,cart,gates,launcher,timer} = geometries;
 return {
  rail,
  cart: {
   length: cart.centerSeparation, bodyLength: cart.body.length, width: cart.body.width,
   halfLength: cart.halfContactLength, soleHeight:5,
   bodyHeight: cart.body.height-5, bodyZ:cart.body.bottomZ+(cart.body.height+5)/2,
   bumperLength:cart.bumper.thickness, bumperHeight:cart.bumper.height,
   bumperWidth:cart.bumper.width, bumperZ:cart.bumper.centerZ,
   flagWidth:cart.flag.width, flagBottomZ:cart.flag.bottomZ,
   flagHeight:cart.flag.height, flagThickness:cart.flag.thickness,
  },
  gates: gates.positions.map(g => ({id:g.id, x:g.x, beamZ:gates.beamZ,
   postY:gates.innerHalfWidth+gates.postWidth/2, postWidth:gates.postWidth, postHeight:gates.topZ})),
  launcher: {anchorX:launcher.seatedRearFaceX-165, axisZ:launcher.pad.centerZ,
   plateThickness:launcher.pad.thickness, plateWidth:launcher.pad.width,
   plateHeight:launcher.pad.height, springRadius:launcher.springRadiusMM,
   wireRadius:1.15, windings:20},
  timer: {timeQuantumMs:timer.timerResolutionMS, velocityQuantum:timer.velocityResolutionMPS},
 };
}

export const CLOSEUPS = {
 timer: {horizontal:0, vertical:3, zoom:4.2, target:[35,-274.7,97]},
 launcher: {horizontal:5, vertical:30, zoom:2.4, target:[-365,-40,90]},
};

function adaptState(state) {
 const {launch} = state;
 return {
  instrument:state.instrument,
  carts:state.carts.map(cart=>({...cart,id:cart.id.slice(-1),mass:cart.massKg})),
  records:Object.fromEntries(state.gates.map(gate=>[gate.id,gate.records])),
  launch:{
   plungerX:launch.padX, plungerY:launch.padY, turns:launch.knobTurns,
   latched:launch.phase==='cocked', firing:launch.phase==='contact',
  },
  airOn:state.air.enabled,
 };
}

function decimalPlaces(quantum) {
  for (let n = 0; n <= 8; n++) {
    const scaled = quantum * 10 ** n;
    if (Math.abs(scaled - Math.round(scaled)) < 1e-7) return n;
  }
  return 8;
}

function quantizedText(value, quantum) {
  const rounded = Math.round(value / quantum) * quantum;
  return (Object.is(rounded, -0) ? 0 : rounded)
    .toFixed(decimalPlaces(quantum));
}

function completedSample(record) {
 return {
  direction: record.direction,
  ms: record.unit === 'ms' ? Math.abs(record.value) : null,
  velocity: record.unit === 'm/s' ? Math.abs(record.value) : null,
 };
}

export function makeRenderer(canvas, state, renderSize = [1280, 720]) {
  const d = describeGeometry();
  const stage = createStage(canvas, {renderSize});
  const h = hardware(stage);
  const m = stage.materials;
  const root = stage.root;
  const {
    box, cylinder, mesh, ring, bolt, texture, panel, register,
  } = stage;

  const anodized = stage.mat('#647984', 0.8, 0.28);
  const railMetal = stage.mat('#c4cdd1', 0.88, 0.25);
  const blue = stage.mat('#24628a', 0.65, 0.3);
  const red = stage.mat('#a44235', 0.6, 0.32);
  const screenBlack = stage.mat('#10201c', 0.15, 0.55);
  const brass = stage.mat('#bb9751', 0.78, 0.28);
  const green = stage.mat('#7da655', 0.1, 0.4);
  const buttonRed = stage.mat('#b02f28', 0.15, 0.35);
  const darkGlass = stage.mat('#183535', 0.35, 0.18);

  function group(parent, position = [0, 0, 0]) {
    const g = new THREE.Group();
    g.position.set(...position);
    parent.add(g);
    return g;
  }

  function line(parent, a, b, radius = 1, material = m.metal) {
    const start = new THREE.Vector3(...a);
    const end = new THREE.Vector3(...b);
    const delta = end.clone().sub(start);
    const length = delta.length();
    if (length <= 0) return null;
    const o = mesh(
      parent,
      new THREE.CylinderGeometry(radius, radius, length, 16),
      material,
      start.clone().add(end).multiplyScalar(0.5).toArray()
    );
    o.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), delta.normalize()
    );
    return o;
  }

  function yRing(parent, inner, outer, length, pos, material) {
    const o = ring(parent, inner, outer, length, pos, material, 'z');
    // stage.ring only supplies X/Z axes. Rotate this geometry explicitly.
    o.geometry.rotateX(Math.PI / 2);
    return o;
  }

  function label(parent, text, size, position, color, axis = 'z') {
    return h.print(parent, text, size, position, color, axis);
  }

  // Bench top is Z=0. Housing feet and levelling pads rest on this plane.
  box(root, [1300, 720, 36], [-40, -35, -18], m.bench);
  box(root, [1180, 7, 34], [0, -391.5, -18], anodized);

  const railLength = d.rail.maxX - d.rail.minX;
  const railCenter = (d.rail.minX + d.rail.maxX) / 2;

  // Levelled air rail: plenum, machined top, side channels, and end faces.
  box(
    root, [railLength, d.rail.width, d.rail.depth],
    [railCenter, 0, d.rail.topZ - d.rail.depth / 2], railMetal
  );
  for (const y of [-d.rail.width / 2 - 1, d.rail.width / 2 + 1]) {
    box(
      root, [railLength - 4, 2, 15],
      [railCenter, y, d.rail.topZ - 13], anodized
    );
    box(
      root, [railLength - 18, 0.8, 2],
      [railCenter, y * 1.023, d.rail.topZ - 13], m.ink
    );
  }
  for (let x = d.rail.minX + 18; x < d.rail.maxX - 12; x += 22) {
    for (const y of [-21, 21]) {
      cylinder(root, 0.55, 0.12, [x, y, d.rail.topZ + 0.06], m.ink);
    }
  }

  for (const x of [d.rail.minX + 92, d.rail.maxX - 92]) {
    box(root, [94, 172, 12], [x, 0, 12], anodized);
    box(root, [60, 74, 20], [x, 0, 28], m.black);
    for (const y of [-67, 67]) {
      cylinder(root, 15, 5, [x, y, 2.5], m.rubber);
      cylinder(root, 5, 9, [x, y, 9.5], m.steel);
      cylinder(root, 11, 4, [x, y, 17], m.black);
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        cylinder(
          root, 0.8, 3.5,
          [x + 10 * Math.cos(a), y + 10 * Math.sin(a), 17],
          m.metal
        );
      }
      bolt(root, [x + 26, y, 18.6], 2.4);
      bolt(root, [x - 26, y, 18.6], 2.4);
    }
  }

  for (const [x, side] of [
    [d.rail.minX - 5, -1],
    [d.rail.maxX + 5, 1],
  ]) {
    if (side < 0) {
      // Split stop leaves a real central passage for the spring and pusher.
      for (const y of [-32, 32]) {
        box(root, [10, 32, 51], [x, y, d.rail.topZ + 1.5], anodized);
      }
    } else {
      box(root, [10, 96, 51], [x, 0, d.rail.topZ + 1.5], anodized);
    }
    for (const y of [-35, 35]) {
      bolt(root, [x + side * 5.6, y, d.rail.topZ + 4], 3, 'x');
    }
    // Inner metal face is exactly the declared hard-stop plane.
    label(
      root, 'AIR TRACK', [63, 8],
      [x - side * 0.2, -48.1, d.rail.topZ - 7],
      '#d8e3e8', 'y'
    );
  }

  // A small level vial: instrument furniture, not a task hint.
  const level = group(root, [310, -51, 52]);
  box(level, [53, 14, 9], [0, 0, 0], m.black);
  box(level, [39, 8, 1], [0, 0, 5], green);
  for (const x of [-5, 5]) box(level, [0.6, 8, 0.3], [x, 0, 5.7], m.ink);
  mesh(
    level, new THREE.SphereGeometry(2.8, 24, 16), m.white, [0, 0, 5.5]
  ).scale.set(1.5, 0.8, 0.35);

  // Air connection and manifold; no extra unimplemented controls.
  cylinder(root, 6, 12, [420, 49, 47], brass, 'y');
  yRing(root, 3.2, 6.5, 3, [420, 56, 47], brass);
  h.cable(root, [
    [420, 57, 47], [449, 104, 35], [488, 98, 15], [502, 135, 10],
  ], m.rubber, 4);
  h.housing(root, [86, 67, 32], [492, 164, 22], m.black, 7);
  label(root, 'AIR', [35, 10], [492, 164, 39], '#e2e7e8');
  const airLamp = cylinder(root, 3, 1.8, [516, 146, 39], green);

  // Carts share their complete longitudinal collision envelope.
  const cartGroups = new Map();
  const massLabels = new Map();
  for (const [id, material] of [['a', blue], ['b', red]]) {
    const g = group(root);
    cartGroups.set(id, g);

    box(
      g, [d.cart.bodyLength, d.cart.width, d.cart.soleHeight],
      [0, 0, geometries.cart.body.bottomZ + d.cart.soleHeight / 2], m.black
    );
    box(
      g, [d.cart.bodyLength, d.cart.width, d.cart.bodyHeight],
      [0, 0, d.cart.bodyZ], material
    );
    box(
      g, [d.cart.bodyLength - 6, d.cart.width - 5, 3],
      [0, 0, geometries.cart.body.bottomZ + d.cart.soleHeight + d.cart.bodyHeight + 1.5],
      anodized
    );

    // The rubber faces meet at center separation cart.length = 94 mm.
    for (const sign of [-1, 1]) {
      const bumperX = sign * (d.cart.bodyLength / 2 + d.cart.bumperLength / 2);
      box(
        g,
        [d.cart.bumperLength, d.cart.bumperWidth, d.cart.bumperHeight],
        [bumperX, 0, d.cart.bumperZ], m.rubber
      );
      for (const y of [-12, 12]) {
        cylinder(
          g, 2.5, 1,
          [sign * (d.cart.bodyLength / 2 + 0.5), y, d.cart.bumperZ],
          m.steel, 'x'
        );
      }
    }

    const top = geometries.cart.body.bottomZ + d.cart.soleHeight + d.cart.bodyHeight + 3;
    for (const x of [-29, 29]) {
      for (const y of [-23, 23]) bolt(g, [x, y, top + 0.6], 2.5);
    }

    // Ballast plates are fixed bodywork, not movable measurement props.
    for (let k = 0; k < (id === 'b' ? 3 : 1); k++) {
      box(
        g, [55, 46, 2.5],
        [0, 0, top + 1.25 + 2.5 * k], id === 'b' ? m.steel : anodized
      );
    }

    const flagStemTop = d.cart.flagBottomZ;
    box(
      g, [8, 6, flagStemTop - top],
      [0, 0, (flagStemTop + top) / 2], m.steel
    );
    box(
      g, [d.cart.flagWidth, d.cart.flagThickness, d.cart.flagHeight],
      [0, 0, d.cart.flagBottomZ + d.cart.flagHeight / 2], m.black
    );
    label(
      g, `${d.cart.flagWidth} mm`, [18, 5],
      [0, -d.cart.flagThickness / 2 - 0.12, d.cart.flagBottomZ + 9],
      '#e9edef', 'y'
    );

    label(
      g, id.toUpperCase(), [18, 16],
      [-23, -d.cart.width / 2 - 0.12, d.cart.bodyZ],
      '#f4f3ea', 'y'
    );

    const massTexture = texture(384, 96, ctx => {
      ctx.clearRect(0, 0, 384, 96);
    });
    if (massTexture) {
      const p = panel(
        g, [37, 10],
        [14, -d.cart.width / 2 - 0.13, d.cart.bodyZ],
        massTexture, 'y'
      );
      p.material.transparent = true;
      p.material.depthWrite = false;
      p.castShadow = false;
      p.userData.ignoreRay = true;
    }
    massLabels.set(id, {texture:massTexture, previous:null});

    register(`cart-${id}`, g, ['pick']);
  }

  const gateLamps = new Map();

  // Open photogate frames. The central sensing path is unobstructed by
  // visual furniture; the only cart feature at beam height is its flag.
  for (const gate of d.gates) {
    const g = group(root, [gate.x, 0, 0]);
    box(g, [44, 161, 8], [0, 0, 4], m.black);

    for (const y of [-gate.postY, gate.postY]) {
      box(
        g, [gate.postWidth, 16, gate.postHeight - 8],
        [0, y, (gate.postHeight + 8) / 2], anodized
      );
      bolt(g, [0, y, gate.postHeight + 0.6], 2.5);
      box(g, [23, 19, 25], [0, y, gate.beamZ], m.black);

      const innerY = y + (y < 0 ? 10.5 : -10.5);
      yRing(g, 3.3, 6.3, 2, [0, innerY, gate.beamZ], m.metal);
      cylinder(g, 3, 1.1, [0, innerY, gate.beamZ], darkGlass, 'y');
    }

    box(
      g, [gate.postWidth, 146, 12],
      [0, 0, gate.postHeight + 6], anodized
    );
    label(
      g, gate.id === 'gate-left' ? '1' : '2', [10, 12],
      [0, -73.2, gate.postHeight + 5], '#e5ecee', 'y'
    );
    const lamp = cylinder(
      g, 2.2, 1.2,
      [0, -75.2, gate.beamZ + 7], green, 'y'
    );
    gateLamps.set(gate.id, lamp);

    // Signal lead attached to the receiver, routed outside the swept carts.
    h.cable(root, [
      [gate.x + 9, -70, gate.beamZ - 7],
      [gate.x + 26, -88, 80],
      [gate.x + 30, -116, 13],
      [gate.id === 'gate-left' ? -88 : 156, -176, 12],
      [gate.id === 'gate-left' ? -66 : 132, -198, 61],
    ], m.rubber, 2.2);
  }

  // Spring launcher: the world supplies actual plunger position. The coil
  // does not perform an independent visual animation or relocate the cart.
  const launcher = group(root);
  const l = d.launcher;
  cylinder(
    launcher, 11, 6, [l.anchorX - 3, 0, l.axisZ], m.metal, 'x'
  );
  const plunger = box(
    launcher, [l.plateThickness, l.plateWidth, l.plateHeight],
    [0, 0, l.axisZ], m.steel
  );
  const rod = cylinder(launcher, 2.2, 1, [0, 0, l.axisZ], m.steel, 'x');
  let coil = null;
  let lastCoilLength = null;

  const launchPod = group(root, [d.rail.minX + 49, -137, 0]);
  h.housing(launchPod, [119, 77, 28], [0, 0, 20], anodized, 7);
  cylinder(launchPod, 15, 3, [-30, 0, 35.5], m.metal);
  const launchButton = cylinder(
    launchPod, 11, 7, [-30, 0, 40.5], buttonRed
  );
  register('launch', launchButton, ['press']);
  label(launchPod, 'RELEASE', [38, 8], [-30, -24, 35.2], '#e8eef0');

  const springKnob = h.dialKnob(launchPod, [27, 0, 39], 17);
  register('spring', springKnob, ['turn']);
  label(launchPod, 'SPRING', [37, 8], [27, -24, 35.2], '#e8eef0');

  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const tick = box(
      launchPod, [2.7, 0.7, 0.25],
      [27 + 23 * Math.cos(a), 23 * Math.sin(a), 34.3],
      m.white
    );
    tick.rotation.z = a;
  }

  // Mechanical linkage sheath between the release control and latch.
  h.cable(root, [
    [d.rail.minX + 3, -115, 29],
    [d.rail.minX - 15, -91, 36],
    [d.rail.minX - 15, -27, 66],
    [l.anchorX - 4, -15, l.axisZ],
  ], m.rubber, 2.5);
  const latchLever = box(
    launcher, [4, 24, 5], [l.anchorX, -20, l.axisZ + 8], brass
  );

  // Timer enclosure, vertically facing -Y.
  h.housing(root, [315, 126, 16], [35, -235, 14], anodized, 8);
  for (const x of [-72, 142]) {
    box(root, [12, 50, 20], [x, -232, 31], m.black);
  }

  const timer = group(root, [35, -235, 90]);
  timer.rotation.x = Math.PI / 2;
  h.housing(timer, [292, 116, 72], [0, 0, 0], m.black, 9);
  box(timer, [262, 66, 2], [0, 7, 37.5], m.metal);
  box(timer, [254, 59, 1], [0, 7, 39], screenBlack);
  label(
    timer, 'DUAL OPTICAL TIMER', [154, 10],
    [-35, 47, 37.4], '#d5e0e5'
  );

  const screenTexture = texture(1536, 384, ctx => {
    ctx.fillStyle = '#11231e';
    ctx.fillRect(0, 0, 1536, 384);
  });
  if (screenTexture) {
    const p = panel(timer, [251, 56], [0, 7, 39.7], screenTexture);
    p.castShadow = false;
    // The actual glass panel remains ray-occluding.
  }

  cylinder(timer, 13, 2.5, [108, -40, 38.5], m.metal);
  const resetButton = cylinder(timer, 9, 4, [108, -40, 41.5], m.black);
  register('reset', resetButton, ['press']);
  label(timer, 'RESET', [34, 7], [66, -40, 37.4], '#d5e0e5');
  label(
    timer, `FLAG ${d.cart.flagWidth} mm`, [72, 8],
    [-91, -40, 37.4], '#d5e0e5'
  );

  // Side sockets, grille and non-interactive fasteners.
  for (const x of [-95, 95]) {
    cylinder(timer, 7, 3, [x, 59, 3], m.metal, 'y');
    yRing(timer, 3, 5.5, 2, [x, 61, 3], m.black);
  }
  for (let k = 0; k < 11; k++) {
    box(timer, [1, 27, 2], [146.1, -21 + k * 3.8, -6], m.ink);
  }

  // Small top carry handle; well outside the display.
  line(root, [-39, -229, 149], [-39, -229, 166], 3.3, m.black);
  line(root, [109, -229, 149], [109, -229, 166], 3.3, m.black);
  line(root, [-39, -229, 166], [109, -229, 166], 3.3, m.black);

  let screenKey = '';
  let maxPenetration = 0;
  let lastAudit = null;

  function updateMassLabel(id, mass) {
    const slot = massLabels.get(id);
    const text = mass === null ? '' : `${Math.round(mass * 1000)} g`;
    if (!slot.texture || text === slot.previous) return;
    slot.previous = text;
    const ctx = slot.texture.canvas.getContext('2d');
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = '#f1f1e8';
    ctx.font = '64px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, ctx.canvas.width / 2, ctx.canvas.height / 2);
    slot.texture.texture.needsUpdate = true;
  }

  function updateSpring(faceX) {
    plunger.position.x = faceX - l.plateThickness / 2;
    const endX = faceX - l.plateThickness;
    const length = endX - l.anchorX;

    // Invalid overlaps are reported by the audit, not repaired visually.
    rod.visible = length > 0;
    if (length > 0) {
      rod.position.x = (endX + l.anchorX) / 2;
      // The cylinder was constructed with unit length along X.
      rod.scale.x = length;
    }

    if (lastCoilLength === length) return;
    lastCoilLength = length;

    if (coil) {
      launcher.remove(coil);
      coil.geometry.dispose();
      coil = null;
    }
    if (length <= 0) return;

    const points = [];
    const count = l.windings * 32;
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const angle = t * l.windings * Math.PI * 2;
      points.push(new THREE.Vector3(
        l.anchorX + t * length,
        l.springRadius * Math.cos(angle),
        l.axisZ + l.springRadius * Math.sin(angle)
      ));
    }
    // Added directly so replaced geometries do not accumulate in the
    // stage resource list. The final geometry is disposed by stage.destroy.
    coil = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points), count, l.wireRadius, 10, false
      ),
      m.steel
    );
    coil.castShadow = true;
    coil.receiveShadow = true;
    launcher.add(coil);
  }

  function updateScreen(s) {
    const data = d.gates.map(g => ({
      id: g.id,
      rows: s.records[g.id]
        .map(completedSample)
        .filter(Boolean)
        .slice(0,4),
    }));
    const key = JSON.stringify([s.instrument, data]);
    if (key === screenKey || !screenTexture) return;
    screenKey = key;

    const ctx = screenTexture.canvas.getContext('2d');
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    ctx.fillStyle = '#10231d';
    ctx.fillRect(0, 0, W, H);

    ctx.strokeStyle = '#4b6958';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(W / 2, 16);
    ctx.lineTo(W / 2, H - 16);
    ctx.stroke();

    for (let channel = 0; channel < data.length; channel++) {
      const x0 = channel * W / 2;
      const native = s.instrument === 'velocity';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#a9c1a3';
      ctx.font = '34px sans-serif';
      ctx.fillText(`CH ${channel + 1}`, x0 + 27, 38);
      ctx.textAlign = 'right';
      ctx.fillText(native ? 'm/s' : 'ms     DIR', x0 + W / 2 - 27, 38);

      ctx.strokeStyle = '#355441';
      ctx.beginPath();
      ctx.moveTo(x0 + 24, 68);
      ctx.lineTo(x0 + W / 2 - 24, 68);
      ctx.stroke();

      for (let row = 0; row < 4; row++) {
        const sample = data[channel].rows[row];
        const y = 112 + row * 73;

        ctx.textAlign = 'left';
        ctx.fillStyle = '#779276';
        ctx.font = '29px monospace';
        ctx.fillText(String(row + 1), x0 + 28, y);

        ctx.textAlign = 'right';
        ctx.font = '57px monospace';
        ctx.fillStyle = sample ? '#d3edbb' : '#627c63';

        if (!sample) {
          ctx.fillText('—', x0 + W / 2 - 35, y);
        } else if (native) {
          const value = quantizedText(
            Math.abs(sample.velocity), d.timer.velocityQuantum
          );
          ctx.fillText(
            `${sample.direction < 0 ? '−' : '+'}${value}`,
            x0 + W / 2 - 35, y
          );
        } else {
          ctx.fillText(
            quantizedText(sample.ms, d.timer.timeQuantumMs),
            x0 + W / 2 - 139, y
          );
          ctx.fillText(
            sample.direction > 0 ? '→' : '←',
            x0 + W / 2 - 35, y
          );
        }
      }
    }
    screenTexture.texture.needsUpdate = true;
  }

  function sampleContacts(s) {
    const [a, b] = s.carts;
    const half = d.cart.halfLength;
    const violations = {
      cart_cart: Math.max(0, a.x + half - (b.x - half)),
      a_left_stop: Math.max(0, d.rail.minX - (a.x - half)),
      a_right_stop: Math.max(0, a.x + half - d.rail.maxX),
      b_left_stop: Math.max(0, d.rail.minX - (b.x - half)),
      b_right_stop: Math.max(0, b.x + half - d.rail.maxX),
      launcher_anchor: Math.max(
        0, l.anchorX + l.plateThickness - s.launch.plungerX
      ),
    };

    // Pusher face and cart bumper share Y/Z contact area.
    const verticalContact =
      Math.abs(l.axisZ - d.cart.bumperZ) <
      (l.plateHeight + d.cart.bumperHeight) / 2;

    if (verticalContact && Math.abs(s.launch.plungerY) < (l.plateWidth + d.cart.bumperWidth) / 2) {
      const p0 = s.launch.plungerX - l.plateThickness;
      const p1 = s.launch.plungerX;
      for (const cart of s.carts) {
        violations[`plunger_${cart.id}`] = Math.max(
          0,
          Math.min(p1, cart.x + half) - Math.max(p0, cart.x - half)
        );
      }
    }

    const current = Math.max(0, ...Object.values(violations));
    maxPenetration = Math.max(maxPenetration, current);
    lastAudit = {current_penetration:current, contacts:violations};
  }

  function synchronize() {
    const s = adaptState(state);

    for (const cart of s.carts) {
      cartGroups.get(cart.id).position.x = cart.x;
      updateMassLabel(cart.id, cart.mass);
    }

    launcher.position.y = s.launch.plungerY;
    updateSpring(s.launch.plungerX);
    // Positive API turns are clockwise when facing the top-mounted knob.
    h.spin(springKnob, -2 * Math.PI * s.launch.turns);
    launchButton.position.z = s.launch.firing ? 38 : 40.5;
    latchLever.rotation.x = s.launch.latched ? 0 : -0.55;

    airLamp.material = s.airOn ? green : m.rubber;

    for (const gate of d.gates) {
      // A simple physical beam-status lamp, not a measurement/readout.
      // This is the flag's exact geometric blockage interval.
      const blocked = s.carts.some(cart =>
        gate.x >= cart.x - d.cart.flagWidth / 2 &&
        gate.x <= cart.x + d.cart.flagWidth / 2
      );
      gateLamps.get(gate.id).material = blocked ? buttonRed : green;
    }

    updateScreen(s);
    sampleContacts(s);
    root.updateWorldMatrix(true, true);
  }

  const stageRender = stage.render;
  const stageDestroy = stage.destroy;
  let destroyed = false;

  function render(view = FRONT) {
    if (destroyed) return;
    synchronize();
    stageRender(view);
  }

  function audit() {
    if (!destroyed) sampleContacts(adaptState(state));
    return {
      units: 'mm',
      max_recorded_penetration: Math.max(maxPenetration,state.diagnostics.max_recorded_penetration),
      ...copy(lastAudit ?? {current_penetration:0, contacts:{}}),
    };
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    stageDestroy();
  }

  synchronize();

  return {
    ...stage,
    render,
    audit,
    destroy,
    // Private author/operator conveniences; neither is an agent readout.
    descriptors: copy(d),
    closeups: copy(CLOSEUPS),
  };
}

export const createRenderer = makeRenderer;
export default makeRenderer;
