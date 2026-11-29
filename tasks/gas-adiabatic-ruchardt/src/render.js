import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {FRONT, G} from './geometry.js';

export function makeRenderer(canvas, state, renderSize) {
  const stage = createStage(canvas, {renderSize});
  const {root, materials: m, box, cylinder, ring, mesh} = stage;
  const h = hardware(stage);
  const brass = stage.mat('#ba9854', .75, .29);
  const enamel = stage.mat('#376272', .48, .32);
  const red = stage.mat('#b44235', .25, .4);
  const green = stage.mat('#39885b', .25, .4);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#d3eceb', transparent: true, opacity: .19,
    roughness: .12, metalness: 0, side: THREE.DoubleSide,
    depthWrite: false
  });
  const contacts = [];
  let maxPenetration = 0;
  let lastChecks = {};

  function group(pos, parent = root) {
    const g = new THREE.Group();
    g.position.set(...pos);
    parent.add(g);
    return g;
  }
  function yRing(parent, inner, outer, length, pos, material) {
    const r = ring(parent, inner, outer, length, pos, material, 'z');
    r.geometry.rotateX(Math.PI / 2);
    return r;
  }
  function label(text, size, pos, parent = root, color = '#26363b') {
    return h.print(parent, text, size, pos, color, 'y');
  }
  function texturePanel(parent, size, pos, draw) {
    const tex = stage.texture(768, 512, draw);
    const p = stage.panel(parent, size, pos, tex, 'y');
    if (p) {
      p.material.transparent = true;
      p.castShadow = false;
    }
    return tex;
  }
  function bounds(o) {
    return new THREE.Box3().setFromObject(o);
  }
  function contact(name, lower, upper) {
    contacts.push({name, lower, upper});
  }

  // Bench and load-bearing cradle. Bottle bottom rests on four rubber pads.
  const bench = box(root, [590, 350, 22], [0, 35, -11], m.bench);
  box(root, [350, 9, 24], [0, -145, -10], enamel);
  label('CLEMENT–DESORMES  /  RIGID GAS VESSEL',
    [326, 13], [0, -149.6, -9], root, '#eef2e8');

  const bottom = G.tank[2] - G.tankHeight / 2;
  const top = G.tank[2] + G.tankHeight / 2;
  const cradle = cylinder(root, G.tankRadius + 16, 12,
    [G.tank[0], G.tank[1], bottom - 14], enamel);
  for (const x of [-64, 64]) for (const y of [-48, 48]) {
    const foot = cylinder(root, 11, bottom - 20,
      [G.tank[0] + x, G.tank[1] + y, (bottom - 20) / 2], m.rubber);
    contact('cradle foot / bench', bench, foot);
    contact('cradle plate / foot', foot, cradle);
  }

  // Closed, hollow lathed shell: substantial bottom, shoulder and open neck.
  // The independent cap seals the neck at the shared vessel top.
  const r = G.tankRadius, height = G.tankHeight;
  const profile = [
    [0, 0], [r - 10, 0], [r - 3, 4], [r, 11],
    [r, height - 49], [r - 5, height - 36],
    [49, height - 19], [35, height - 12], [35, height],
    [31, height], [31, height - 14], [46, height - 23],
    [r - 9, height - 39], [r - 4, height - 51],
    [r - 4, 12], [r - 11, 5], [0, 5]
  ].map(([x, z]) => new THREE.Vector2(x, z));
  const shellGeometry = new THREE.LatheGeometry(profile, 112);
  shellGeometry.rotateX(Math.PI / 2);
  const bottle = mesh(root, shellGeometry, glass,
    [G.tank[0], G.tank[1], bottom]);
  bottle.castShadow = false;
  bottle.renderOrder = 2;
  for (const x of [-54, 54]) for (const y of [-38, 38]) {
    const pad = cylinder(root, 10, 8,
      [G.tank[0] + x, G.tank[1] + y, bottom - 4], m.rubber);
    contact('pad / cradle', cradle, pad);
    contact('glass bottom / pad', pad, bottle);
  }
  ring(root, 34, 38, 5, [G.tank[0], G.tank[1], top - 4], m.metal, 'z');
  const cap = cylinder(root, 39, 10, [G.tank[0], G.tank[1], top + 5], m.metal);
  contact('cap / glass neck', bottle, cap);
  cylinder(root, 29, 2, [G.tank[0], G.tank[1], top + 11], brass);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    stage.bolt(root, [G.tank[0] + 33 * Math.cos(a),
      G.tank[1] + 33 * Math.sin(a), top + 10.5], 2);
  }
  box(root, [75, 2, 22], [0, G.tank[1] - r - 1, 111], m.white);
  label('BOROSILICATE', [67, 8], [0, G.tank[1] - r - 2.1, 116]);
  label('LOW PRESSURE', [66, 7], [0, G.tank[1] - r - 2.1, 106]);

  // Cap takeoff, independently operated stopcock, and unobstructed vent port.
  h.cable(root, [[0, 65, top + 5], [0, 20, top + 5],
    [G.vent[0], G.vent[1], G.vent[2] - 10]], brass, 4);
  const valve = group(G.vent);
  cylinder(valve, 10, 20, [0, 0, 0], brass);
  cylinder(valve, 6, 8, [0, 0, 13], m.steel);
  cylinder(valve, 5, 28, [22, 0, 0], brass, 'x');
  ring(valve, 2.7, 5.7, 5, [37, 0, 0], m.metal, 'x');
  const lever = group([0, 0, 20], valve);
  box(lever, [43, 11, 6], [12, 0, 0], red);
  cylinder(lever, 8, 7, [0, 0, 0], m.black);
  stage.bolt(lever, [0, 0, 4], 3);
  stage.register('vent', lever, ['press']);
  box(root, [66, 3, 22], [G.vent[0], G.vent[1] - 15, 232], m.white);
  label('VENT', [42, 10], [G.vent[0], G.vent[1] - 16.6, 236]);
  label('OPEN  /  CLOSED', [60, 6], [G.vent[0], G.vent[1] - 16.6, 227]);

  // Manual bolus pump; only its real piston grip is an interactive surface.
  const pump = group(G.pump);
  const pumpBase = box(pump, [130, 58, 12], [0, 0, -52], enamel);
  contact('pump base / bench', bench, pumpBase);
  for (const x of [-33, 33]) {
    box(pump, [13, 35, 27], [x, 0, -30.5], m.black);
    stage.bolt(pump, [x, -23, -45], 2.5);
    stage.bolt(pump, [x, 23, -45], 2.5);
  }
  cylinder(pump, 17, 94, [0, 0, 0], m.metal, 'x');
  cylinder(pump, 20, 6, [-48, 0, 0], brass, 'x');
  cylinder(pump, 20, 6, [48, 0, 0], brass, 'x');
  cylinder(pump, 4, 27, [-63, 0, 0], m.steel, 'x');
  const grip = group([-79, 0, 0], pump);
  cylinder(grip, 8, 49, [0, 0, 0], m.rubber, 'y');
  cylinder(grip, 10, 6, [0, -25, 0], m.black, 'y');
  cylinder(grip, 10, 6, [0, 25, 0], m.black, 'y');
  stage.register('pump', grip, ['press']);
  label('PUMP', [53, 12], [0, -18, 0], pump);
  h.cable(root, [[G.pump[0] + 51, G.pump[1], G.pump[2]],
    [-112, 4, 72], [-112, 120, 130], [-73, 122, 248],
    [-18, 85, top + 13], [-18, 65, top + 5]], m.rubber, 3.2);
  cylinder(root, 6, 9, [-18, 65, top + 12], brass);

  // Gauge stand and pressure takeoff.
  const gaugeBase = box(root, [94, 62, 12], [172, -13, 6], enamel);
  contact('instrument base / bench', bench, gaugeBase);
  cylinder(root, 7, 149, [172, 0, 86.5], m.metal);
  for (const z of [G.gauge[2], G.thermometer[2]]) {
    cylinder(root, 5, 39, [172, -19.5, z], m.metal, 'y');
  }
  h.cable(root, [[18, 65, top + 5], [18, 96, 260],
    [106, 108, 257], [172, 68, 224], [172, -21, 180],
    [172, -35, 161]], brass, 2.8);
  cylinder(root, 6, 9, [18, 65, top + 12], brass);

  function makeGauge(pos, radius, depth, title, unit, lo, hi, step) {
    const g = group(pos);
    const body = cylinder(g, radius, depth, [0, 0, 0], m.black, 'y');
    cylinder(g, radius - 2, 2, [0, depth / 2 + 1, 0], m.metal, 'y');
    yRing(g, radius - 4, radius, 6, [0, -depth / 2, 0], m.steel);
    cylinder(g, radius - 4, 2, [0, -depth / 2, 0], m.white, 'y');
    const digital = state.variant === 'digital';
    const tex = texturePanel(g, [2 * radius - 8, 2 * radius - 8],
      [0, -depth / 2 - 1.15, 0], (c, cv) => {
        c.clearRect(0, 0, cv.width, cv.height);
      });
    function face(value) {
      if (!tex) return;
      const c = tex.canvas.getContext('2d');
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.clearRect(0, 0, 768, 512);
      c.scale(1.5, 1);
      c.fillStyle = '#f3f0e5';
      c.beginPath(); c.arc(256, 256, 255, 0, Math.PI * 2); c.fill();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillStyle = '#243239'; c.font = 'bold 29px sans-serif';
      c.fillText(title, 256, digital ? 139 : 172);
      if (digital) {
        c.fillStyle = '#abbcab'; c.fillRect(62, 203, 388, 107);
        c.strokeStyle = '#59655c'; c.lineWidth = 5; c.strokeRect(62, 203, 388, 107);
        c.fillStyle = '#172b23'; c.font = 'bold 76px monospace';
        c.fillText(value, 256, 258);
      } else {
        for (let v = lo, i = 0; v <= hi + 1e-7; v += step, i++) {
          const a = ((v - lo) / (hi - lo) * 270 - 135) * Math.PI / 180;
          const major = i % 10 === 0;
          c.strokeStyle = '#243239'; c.lineWidth = major ? 3 : 1.5;
          c.beginPath();
          c.moveTo(256 + 224 * Math.sin(a), 256 - 224 * Math.cos(a));
          c.lineTo(256 + (major ? 204 : 214) * Math.sin(a),
            256 - (major ? 204 : 214) * Math.cos(a)); c.stroke();
          if (major) {
            c.font = '25px sans-serif';
            c.fillText(String(Math.round(v)), 256 + 179 * Math.sin(a),
              256 - 179 * Math.cos(a));
          }
        }
      }
      c.font = '27px sans-serif'; c.fillStyle = '#243239';
      c.fillText(unit, 256, 352);
      c.font = '19px sans-serif';
      c.fillText(digital ? 'PRESSURE / TEMPERATURE' : 'DIRECT INDICATION', 256, 390);
      tex.texture.needsUpdate = true;
    }
    const needleFrame = group([0, -depth / 2 - 1.6, 0], g);
    needleFrame.rotation.x = Math.PI / 2;
    const needle = group([0, 0, 0], needleFrame);
    const shape = new THREE.Shape();
    shape.moveTo(-1.3, -radius * .17);
    shape.lineTo(1.3, -radius * .17);
    shape.lineTo(.65, radius * .79);
    shape.lineTo(0, radius * .88);
    shape.lineTo(-.65, radius * .79); shape.closePath();
    mesh(needle, new THREE.ShapeGeometry(shape), red);
    cylinder(needleFrame, 3, 1, [0, 0, .6], m.black);
    needleFrame.visible = !digital;
    let previous = null;
    return {
      body,
      update(value, digits) {
        if (digital) {
          const text = (Math.abs(value) < .5 * 10 ** -digits ? 0 : value).toFixed(digits);
          if (text !== previous) { face(text); previous = text; }
        } else {
          if (previous === null) { face(''); previous = ''; }
          const fraction = Math.max(0, Math.min(1, (value - lo) / (hi - lo)));
          needle.rotation.z = -(fraction * 270 - 135) * Math.PI / 180;
        }
      }
    };
  }
  const pressure = makeGauge(G.gauge, 44, 26, 'PRESSURE', 'kPa (g)', -5, 30, .5);
  const temperature = makeGauge(G.thermometer, 30, 18, 'GAS TEMP', '°C', -10, 50, 1);

  // Calibrated reference is native apparatus signage, not derived experiment data.
  for (const x of [-215, -129]) {
    cylinder(root, 4, 140, [x, 46, 76], m.metal);
  }
  box(root, [122, 12, 68], [-172, 46, 155], enamel);
  const reference = texturePanel(root, [114, 60], [-172, 39.8, 155], (c, cv) => {
    c.fillStyle = '#eeeade'; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = '#253940'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.font = 'bold 53px sans-serif'; c.fillText('AMBIENT REFERENCE', 384, 91);
    c.font = '63px monospace'; c.fillText(`${state.ambientKPa.toFixed(2)} kPa abs`, 384, 240);
    c.font = '51px monospace'; c.fillText(`${state.ambientC.toFixed(1)} °C`, 384, 385);
  });
  void reference;

  function update() {
    pressure.update(state.gaugeKPa, 2);
    temperature.update(state.gasC, 1);
    lever.rotation.z = state.vent ? Math.PI / 2 : 0;
    lever.children[0].material = state.vent ? green : red;
    root.updateWorldMatrix(true, true);
    const gaps = contacts.map(c => ({
      contact: c.name, gap_mm: bounds(c.upper).min.z - bounds(c.lower).max.z
    }));
    const gaugeGap = bounds(pressure.body).min.z - bounds(temperature.body).max.z;
    const penetration = Math.max(0, -gaugeGap, ...gaps.map(c => -c.gap_mm));
    maxPenetration = Math.max(maxPenetration, penetration < 1e-7 ? 0 : penetration);
    const b = bounds(bottle);
    lastChecks = {
      contact_gaps: gaps,
      gauge_case_clearance_mm: gaugeGap,
      vessel_height_mm: b.max.z - b.min.z,
      vessel_diameter_mm: b.max.x - b.min.x,
      vessel_dimensions_match: Math.abs(b.max.z - b.min.z - G.tankHeight) < .001 &&
        Math.abs(b.max.x - b.min.x - 2 * G.tankRadius) < .001,
      vent_pose_matches_state: Math.abs(lever.rotation.z -
        (state.vent ? Math.PI / 2 : 0)) < 1e-9,
      native_sensor_inputs_finite: Number.isFinite(state.gaugeKPa) && Number.isFinite(state.gasC),
      controls_registered: ['vent', 'pump'].every(id => stage.targets.has(id)),
      scope: 'Load-bearing contacts, neck seal, case clearance and rigid vessel dimensions'
    };
  }
  const renderStage = stage.render;
  update();
  return {
    ...stage,
    render(view = FRONT) { update(); renderStage(view); },
    audit() {
      update();
      return {max_recorded_penetration: maxPenetration, ...structuredClone(lastChecks)};
    }
  };
}

export function meterView() {
 return {horizontal:0,vertical:0,zoom:6,target:[172,-65,161]};
}

export function ambientView() {
 return {horizontal:0,vertical:0,zoom:5.2,target:[-172,39.8,155]};
}
