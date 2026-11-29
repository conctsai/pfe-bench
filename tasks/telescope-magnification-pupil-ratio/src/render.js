// Physical_Exp/telescope-magnification/render.js
import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G} from './geometry.js';

const P = {
  objective: 400,
  screen: [803, 112.6, 250], screenSize: [336, 180],
  guides: [-52, 2],
  screwY: -82, screwZ: 50,
};
const TAU = Math.PI * 2;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

export function meterView(state) {
  return {horizontal: 0, vertical: 0, zoom: 3.4, target: [...P.screen]};
}
export function railView(state) {
  return {horizontal: 8, vertical: 57, zoom: 3.1, target: [542, -65, 57]};
}
export function objectiveView(state) {
  return {horizontal: -12, vertical: 18, zoom: 5.25, target: [300, -58, 101]};
}

export function makeRenderer(canvas, state, renderSize) {
  const s = createStage(canvas, {renderSize});
  const h = hardware(s), m = s.materials, root = s.root;
  const teal = s.mat('#286c70', .55, .32);
  const brass = s.mat('#bd9855', .7, .3);
  const green = s.mat('#80daae', .1, .4);
  const glass = s.mat('#9bc9de', .05, .16);
  glass.transparent = true; glass.opacity = .25; glass.depthWrite = false;
  const group = (pos = [0, 0, 0]) => {
    const g = new THREE.Group(); g.position.set(...pos); root.add(g); return g;
  };
  const label = (text, size, pos, axis = 'z', color = '#dce9e7') =>
    h.print(root, text, size, pos, color, axis);
  const ringX = (parent, ri, ro, len, pos, mat = m.black) =>
    s.ring(parent, ri, ro, len, pos, mat, 'x');

  // Bench, calibrated bed and two genuinely separate guide rods.
  s.box(root, [850, 420, 24], [595, 5, -12], m.bench);
  h.housing(root, [360, 156, 16], [531, -35, 22], m.blue);
  for (const y of P.guides) {
    s.cylinder(root, 5, 330, [531, y, 36], m.steel, 'x');
    for (const x of [366, 696]) {
      s.box(root, [12, 20, 16], [x, y, 38], m.black);
      s.bolt(root, [x, y, 46.6], 2.5);
    }
  }
  const railTex = s.texture(2048, 180, c => {
    c.fillStyle = '#e8e4ce'; c.fillRect(0, 0, 2048, 180);
    c.fillStyle = '#19282e'; c.strokeStyle = '#19282e';
    const at = d => (d - 70) / 240 * 2048;
    c.font = '32px sans-serif'; c.textAlign = 'center';
    for (let d = 70; d <= 310; d++) {
      const x = at(d), major = d % 10 === 0;
      c.lineWidth = major ? 3 : 1.4;
      c.beginPath(); c.moveTo(x, 8);
      c.lineTo(x, major ? 65 : d % 5 === 0 ? 46 : 28); c.stroke();
      if (major) c.fillText(String(d), x, 109);
    }
    c.font = '25px sans-serif'; c.fillText('LENS SEPARATION   /   mm', 1024, 161);
  });
  s.box(root, [240, 27, 1], [590, -111, 30.5], m.metal);
  s.panel(root, [240, 27], [590, -111, 31.02], railTex);

  // Lead screw and exposed thread; travelling nut has radial clearance.
  const screw = group([536, P.screwY, P.screwZ]);
  s.cylinder(screw, 3, 340, [0, 0, 0], m.steel, 'x');
  const helix = [];
  const segmentsPerThread = 96;
  const threadSegments = Math.ceil(330 / G.lengthPitch * segmentsPerThread);
  for (let i = 0; i <= threadSegments; i++) {
    const x = 330 * i / threadSegments, a = x * TAU / G.lengthPitch;
    helix.push(new THREE.Vector3(x - 166, 3.3 * Math.cos(a), 3.3 * Math.sin(a)));
  }
  s.mesh(screw, new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(helix), threadSegments, .35, 6, false), brass);
  for (const x of [362, 702]) {
    ringX(root, 4.2, 10, 8, [x, P.screwY, 50], m.black);
    s.box(root, [12, 20, 10], [x, P.screwY, 35], m.black);
  }
  const tubeKnob = s.knob(root, [717, P.screwY, 50], 16, 'x');
  s.cylinder(root, 3, 11, [711.5, P.screwY, 50], m.steel, 'x');
  s.register('tube', tubeKnob, ['turn']);
  label('TUBE', [30, 8], [722, -111, 31.1]);
  label(`${G.lengthPitch} mm / rev`, [59, 8], [721, -126, 31.1], 'z', '#263943');

  function carriage(x, moving) {
    const g = group([x, 0, 0]);
    for (const y of P.guides) {
      ringX(g, 5.4, 9, 24, [0, y, 36], m.black);
      s.box(g, [20, 12, 13], [0, y, 51.5], m.black);
    }
    s.box(g, [28, moving ? 107 : 74, 6],
      [0, moving ? -36.5 : -25, 61], teal);
    s.box(g, [24, 30, moving ? 40 : 38],
      [0, -25, moving ? 84 : 83], m.black);
    for (const y of P.guides) s.bolt(g, [0, y, 64.6], 2.3);
    if (moving) {
      ringX(g, 4.2, 8, 24, [0, P.screwY, 50], brass);
      s.box(g, [1, 24, 1.4], [0, -102, 34], m.ink);
      s.box(g, [3, 9, 22], [0, -90, 46], m.metal);
    }
    return g;
  }
  carriage(424, false);
  const eyeCarriage = carriage(P.objective + state.lengthMM, true);

  function lens(parent, radius, x, converging) {
    const profile=[];
    function halfThickness(r) {
      return 1 + 1.55*(converging ? 1-r*r : r*r);
    }
    for (let i=0; i<=24; i++) {
      const r=i/24;
      profile.push(new THREE.Vector2(radius*r,-halfThickness(r)));
    }
    for (let i=24; i>=0; i--) {
      const r=i/24;
      profile.push(new THREE.Vector2(radius*r,halfThickness(r)));
    }
    const shape=new THREE.LatheGeometry(profile,72);
    shape.rotateZ(-Math.PI/2);
    const optic=s.mesh(parent,shape,glass,[x,-25,130]);
    optic.castShadow=false;
  }

  // Objective and eyepiece are separate parts with nested hollow sleeves.
  ringX(root, 24, 28, 72, [426, -25, 130], teal);
  ringX(root, 18.5, 28, 5, [387.5, -25, 130], brass);
  ringX(root, 18.5, 23.8, 5, [397.5, -25, 130], m.black);
  lens(root,18.2,P.objective,true);
  ringX(root, 21.4, 28, 5, [383, -25, 130], m.black);

  // A deforming annulus represents the opaque iris diaphragm itself.
  const segments = 128, vertices = [], triangles = [];
  for (let side = 0; side < 2; side++) for (let j = 0; j <= segments; j++) {
    const a = TAU * j / segments;
    for (const r of [state.apertureMM / 2, 21])
      vertices.push((side ? .4 : -.4), r * Math.cos(a), r * Math.sin(a));
  }
  const row = (segments + 1) * 2;
  const quad = (a, b, c, d) => triangles.push(a, b, c, a, c, d);
  for (let j = 0; j < segments; j++) {
    const a = 2 * j, b = a + row;
    quad(a, a + 2, a + 3, a + 1);
    quad(b, b + 1, b + 3, b + 2);
    quad(a, b, b + 2, a + 2);
    quad(a + 1, a + 3, b + 3, b + 1);
  }
  const irisGeo = new THREE.BufferGeometry();
  irisGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  irisGeo.setIndex(triangles); irisGeo.computeVertexNormals();
  const irisMat = s.mat('#39444b', .65, .46); irisMat.side = THREE.DoubleSide;
  s.mesh(root, irisGeo, irisMat, [383, -25, 130]);
  const irisKnob = s.knob(root, [383, -65, 130], 9, 'y');
  s.cylinder(root, 2.5, 9, [383, -57, 130], m.steel, 'y');
  s.register('iris', irisKnob, ['turn']);
  label('IRIS', [28, 7], [383, -76, 149], 'y');
  label('OBJECTIVE', [57, 8], [425, -53.2, 132], 'y');

  const slidingTube = ringX(root, 20, 22, 1, [0, -25, 130], m.black);
  const eyepiece = group();
  ringX(eyepiece, 16, 26, 24, [0, -25, 130], teal);
  ringX(eyepiece, 15.8, 25, 5, [14.5, -25, 130], brass);
  ringX(eyepiece, 15.8, 23, 9, [21.5, -25, 130], m.rubber);
  lens(eyepiece,15.4,0,state.variant==='kepler');
  h.print(eyepiece, 'EYE', [19, 7], [0, -51.2, 132], '#e4eded', 'y');

  // Illuminated collimator and its physical power control.
  h.housing(root, [78, 105, 30], [278, -25, 21], m.black);
  s.box(root, [60, 76, 108], [278, -25, 90], teal);
  ringX(root, 17, 23, 18, [317, -25, 130], m.black);
  s.cylinder(root, 16.7, 1, [325, -25, 130], glass, 'x');
  label('COLLIMATED TARGET', [66, 9], [278, -63.1, 111], 'y');
  label(`${G.targetStepDeg}° / index`, [62, 9], [278, -63.1, 91], 'y');
  h.housing(root, [112, 61, 14], [280, -131, 16], m.black);
  const power = s.cylinder(root, 10, 5, [249, -131, 26], m.rubber);
  s.register('power', power, ['press']);
  h.print(root, 'I / O', [15, 6], [249, -131, 28.6], '#e9eeee');
  const led = s.cylinder(root, 3, 1, [277, -131, 24], green);
  label('TARGET', [39, 8], [304, -131, 23.1]);
  h.cable(root, [[318, -126, 16], [339, -116, 8], [339, -53, 8],
    [316, -40, 21]], m.rubber, 2);

  // Ideal angular relay: image is computed only from the world's feature profiles.
  s.box(root, [360, 14, 208], [803, 122, 250], m.black);
  s.box(root, [338, 2, 182], [803, 113.8, 250], m.metal);
  s.box(root, [30, 22, 138], [803, 133, 77], m.black);
  h.housing(root, [160, 86, 14], [803, 133, 13], teal);
  for (const x of [632, 974]) for (const z of [155, 345])
    s.bolt(root, [x, 114.4, z], 2.5, 'y');
  label('DUAL-LENS TELESCOPE', [262, 11],
    [803, 114.8, 349], 'y');
  label(state.variant === 'galileo' ? 'GALILEAN' : 'KEPLERIAN',
    [112, 9], [803, 114.8, 150], 'y');

  const W = 1536, H = 820, left = 80, right = W - 80;
  const half = G.fieldHalfDeg;
  const px = a => left + (a + half) * (right - left) / (2 * half);
  function drawField(c) {
    c.fillStyle = '#111e25'; c.fillRect(0, 0, W, H);
    c.fillStyle = '#d9e6df'; c.font = '30px sans-serif';
    c.textAlign = 'left'; c.fillText('ANGULAR RELAY', 38, 46);
    c.textAlign = 'right'; c.fillText('degrees', W - 38, 46);
    c.fillStyle = state.power ? '#203a38' : '#182625';
    c.fillRect(left, 78, right - left, 550);
    c.save(); c.beginPath(); c.rect(left, 78, right - left, 550); c.clip();
    const marks = state.power ? state.marks : [];
    const profiles = marks.map(mark => ({
      x: px(mark.angleDeg),
      sigma: Math.max(.55, Math.abs(mark.sigmaDeg) * (right - left) / (2 * half)),
      intensity: Math.max(0, mark.intensity), id: mark.id
    }));
    // Finite-width profiles retain their measured attenuation and blur.
    for (let x = left; x < right; x++) {
      let light = 0;
      for (const p of profiles) {
        const q = (x + .5 - p.x) / p.sigma;
        if (Math.abs(q) < 8) light += 2.6*p.intensity/p.sigma * Math.exp(-.5 * q * q);
      }
      c.fillStyle = `rgba(204,241,192,${clamp(light, 0, 1)})`;
      c.fillRect(x, 111, 1, 426);
    }
    c.textAlign = 'center'; c.font = '27px monospace';
    for (const p of profiles) {
      if (p.x + 8 * p.sigma < left || p.x - 8 * p.sigma > right) continue;
      c.save();
      c.filter = `blur(${Math.min(W, .45*p.sigma)}px)`;
      c.globalAlpha = clamp(p.intensity, 0, 1);
      c.fillStyle = '#d0efc2'; c.fillText(String(p.id), p.x, 593);
      c.restore();
    }
    c.restore();
    c.strokeStyle = '#e7e2c5'; c.fillStyle = '#e7e2c5'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(left, 655); c.lineTo(right, 655); c.stroke();
    c.font = '31px sans-serif'; c.textAlign = 'center';
    for (let n = Math.ceil(-half * 4); n <= Math.floor(half * 4); n++) {
      const a = n / 4, major = n % 4 === 0, x = px(a);
      c.beginPath(); c.moveTo(x, 655);
      c.lineTo(x, major ? 685 : n % 2 === 0 ? 675 : 666); c.stroke();
      if (major) c.fillText(a > 0 ? `+${a}` : String(a), x, 726);
    }
    c.font = '26px sans-serif'; c.fillStyle = '#a9c1bc';
    c.fillText(`TARGET INDEX INTERVAL  ${G.targetStepDeg}°`, W / 2, 788);
  }
  const fieldTex = s.texture(W, H, drawField);
  const fieldPanel = s.panel(root, P.screenSize, P.screen, fieldTex, 'y');
  if (fieldPanel) fieldPanel.castShadow = false;

  let recorded = 0;
  function update() {
    const e = P.objective + state.lengthMM, end = e - 13;
    eyeCarriage.position.x = e; eyepiece.position.x = e;
    slidingTube.position.x = (412 + end) / 2;
    slidingTube.scale.z = 1;
    // The ring's extrusion is along X after construction.
    slidingTube.scale.x = end - 412;
    screw.rotation.x=-TAU*state.winding.tube;
    h.spin(tubeKnob, screw.rotation.x);
    h.spin(irisKnob, -TAU * state.winding.iris);
    const attr = irisGeo.attributes.position;
    for (let side = 0; side < 2; side++) for (let j = 0; j <= segments; j++) {
      const i = side * row + j * 2, a = TAU * j / segments;
      attr.setY(i, state.apertureMM / 2 * Math.cos(a));
      attr.setZ(i, state.apertureMM / 2 * Math.sin(a));
    }
    attr.needsUpdate = true; irisGeo.computeVertexNormals();
    irisGeo.computeBoundingSphere();
    green.emissive.set(state.power ? '#45bb7b' : '#000000');
    green.emissiveIntensity = state.power ? .7 : 0;
    if (fieldTex) {
      drawField(fieldTex.canvas.getContext('2d'));
      fieldTex.texture.needsUpdate = true;
    }
    // Analytic swept clearances, in mm, between independent moving components.
    const gaps = [
      24 - 22, 21.4 - 21, 5.4 - 5, 4.2 - 3.65,
      e - 12 - 462, e - 12 - end, end - 412,
      e - 14 - (424 + 14), state.apertureMM / 2,
      21 - state.apertureMM / 2
    ];
    recorded = Math.max(recorded, ...gaps.map(g => Math.max(0, -g)));
  }
  update();
  return {
    ...s,
    render(view) { update(); s.render(view); },
    audit() {
      return {
        max_recorded_penetration: recorded,
        scope: 'Analytic moving telescope envelopes: nested barrels, objective/eyepiece axial clearance, iris rim/opening, guide bushes, lead-screw nut and carriage separation. Static mounting contacts, fasteners and optical relay graphics excluded.'
      };
    }
  };
}
