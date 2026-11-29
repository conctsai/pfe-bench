import {createStage, THREE} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {getGratingAngle} from './physics.js';
import {buildOptics} from './optics-render.js';
import {nativeValue, createNativeReader} from './native.js';

const TAU = 2 * Math.PI;
const L = {
  ...G.controls,
  ports: [G.slits.entrance.center, G.slits.exit.center],
  meter: G.readouts.signal,
  card: G.calibrationCard.surface,
};
const view = (target, zoom, vertical = 76) => ({
  ...FRONT, horizontal: 0, vertical, zoom, target: [...target],
});
export const meterView = () => view([655, -157, 75], 2.16);
export const drumView = () => view([476, -161, 75], 5.0, 85);
export const detectorView = () => view([833, -153, 76], 4.9, 84);
export const slitView = () => ({...view(L.ports[0], 30, 52), horizontal:-126.87});
export const exitSlitView = () => ({...view(L.ports[1], 30, 52), horizontal:126.87});
export const calibrationView = () => view(L.card, 5.5, 84);
export const heightView = () => view([G.launch.bodyCenter[0],30,61], 5, 82);

export function makeRenderer(canvas, state, renderSize) {
  const stage = createStage(canvas, {renderSize});
  const {
    root, materials: m, box, cylinder, ring, mesh, texture, panel, register,
  } = stage;
  const hw = hardware(stage);
  const blue = stage.mat('#244e64', .55, .32);
  const pale = stage.mat('#cbd7d9', .5, .37);
  const scaleFace = stage.mat('#eee9d9', .03, .82);
  const brass = stage.mat('#b79751', .7, .3);
  const dark = stage.mat('#101b24', .2, .7);
  const green = stage.mat('#416e5c', .25, .4);
  const red = stage.mat('#954b38', .2, .4);
  let lastPresentation = null;
  const readNative = createNativeReader(stage, () => lastPresentation);

  function label(text, size, pos, color = '#253744') {
    return hw.print(root, text, size, pos, color);
  }
  function dynamicPanel(size, pos, width, height, draw) {
    const tex = texture(width, height, draw);
    const p = panel(root, size, pos, tex);
    if (p) { p.castShadow = false; p.userData.ignoreRay = true; }
    let previous = '';
    return value => {
      const key = JSON.stringify(value);
      if (!tex || key === previous) return;
      previous = key;
      draw(tex.canvas.getContext('2d'), tex.canvas, value);
      tex.texture.needsUpdate = true;
    };
  }
  function display(size, pos, caption, digits = 3) {
    box(root, [size[0] + 6, size[1] + 6, 1], [pos[0], pos[1], pos[2] - .6], m.black);
    return dynamicPanel(size, pos, 640, 220, (c, el, value = '—') => {
      c.fillStyle = '#d0ddc8'; c.fillRect(0, 0, el.width, el.height);
      c.fillStyle = '#263b33'; c.textAlign = 'center';
      c.font = '30px sans-serif'; c.fillText(caption, 320, 42);
      c.font = `${digits > 5 ? 83 : 100}px monospace`;
      c.fillText(String(value), 320, 161);
    });
  }

  // Separate feet, chassis, and faceplate; rotating controls clear the faceplate.
  box(root, G.bench.size, G.bench.center, m.bench);
  hw.housing(root, G.console.size, G.console.center, blue);
  box(root, [730, 139, 2], [625, -157, 73], pale);
  label('GRATING MONOCHROMATOR', [214, 12], [786, -218, 75.2]);

  // Same metric geometry as the forward optics, including real vertical slit
  // planes, finite focusing mirrors, grating pole and unobstructed beam paths.
  const optics = buildOptics(stage, state);

  hw.housing(root,G.launch.bodySize,G.launch.bodyCenter,blue);
  box(root,[112,96,1.2],[G.launch.bodyCenter[0],30,60.2],pale);
  const heightKnob=hw.dialKnob(root,G.launch.control,18);
  register('height',heightKnob,['turn']);
  label('HEIGHT',[76,7],[G.launch.bodyCenter[0],41,61.2]);
  label('0.50 mm/rev',[86,6],[G.launch.bodyCenter[0],-12,61.2]);
  const heightReadout=display([84,22],G.launch.readout,'LAUNCH  mm',5);
  hw.cable(root,[[389,42,25],[408,52,20],[418,112,28]],m.rubber,2.5);

  // Precision screw head. The rotating 150-division drum reads 0.01 mm.
  ring(root, 50, 55, 1, [415, -157, 75.5], m.black, 'z');
  const scanRotor = new THREE.Group();
  scanRotor.name = 'scan-input-drum';
  scanRotor.position.set(...L.scan); root.add(scanRotor);
  cylinder(scanRotor, 48, 10, [0, 0, 0], m.black);
  cylinder(scanRotor, 45, .7, [0, 0, 5.35], scaleFace);
  for (let j = 0; j < 75; j++) {
    const a = j * TAU / 75;
    const r = box(scanRotor, [1.1, 2, 7], [47 * Math.cos(a), 47 * Math.sin(a), 0]);
    r.rotation.z = a;
  }
  if (state.variant === 'micrometer') {
    const divisions = Math.round(G.scanPitch / .01);
    for (let j = 0; j < divisions; j++) {
      const a = Math.PI / 2 + j * TAU / divisions;
      const major = j % 10 === 0, len = major ? 5 : j % 5 === 0 ? 3.7 : 2.2;
      const tick = box(scanRotor, [major ? .38 : .28, len, .12],
        [(44 - len / 2) * Math.cos(a), (44 - len / 2) * Math.sin(a), 5.78], m.ink);
      tick.rotation.z = a - Math.PI / 2;
      if (major) {
        const p = hw.print(scanRotor, (j * .01).toFixed(2), [10, 4.5],
          [33 * Math.cos(a), 33 * Math.sin(a), 5.87]);
        if (p) p.rotation.z = a - Math.PI / 2;
      }
    }
    hw.print(scanRotor, 'mm', [17, 7], [0, 0, 5.9]);
  } else {
    box(scanRotor, [2, 24, .2], [0, 22, 5.85], m.ink);
  }
  // Raised stationary index: within 0.2 mm of the scale plane, but radially
  // outside the full 48 mm rotating envelope. No low-faceplate parallax index.
  box(root, [6, 7, 12.6], [415, -101, 81.1], m.black);
  const index = new THREE.Shape();
  index.moveTo(-3, 0); index.lineTo(0, -6.2); index.lineTo(3, 0); index.closePath();
  const fixedIndex = mesh(root, new THREE.ShapeGeometry(index), brass, [415, -101, 87.9]);
  fixedIndex.name = 'scan-fixed-index';
  register('scan', scanRotor, ['turn']);
  label(state.variant === 'micrometer' ? 'SCAN  ·  0.01 mm/div' : 'SCAN',
    [105, 8], [415, -223, 75.2]);

  let scanReadout = null, coarsePointer = null;
  // A 1:18 mechanical reduction drives a 240-degree, twelve-turn coarse dial.
  // It indicates unwrapped screw turns, not follower angle or wavelength.
  const coarseAngle = turns => Math.PI * (7 / 6 - turns / 9);
  if (state.variant === 'micrometer') {
    cylinder(root, 42, 1.4, [548, -144, 75.7], m.black);
    cylinder(root, 40, .5, [548, -144, 76.7], scaleFace);
    for (let j = 0; j <= 24; j++) {
      const a = coarseAngle(j / 2), major = j % 2 === 0;
      const len = major ? 4 : 2;
      const tick = box(root, [len, .3, .1],
        [548 + (37 - len / 2) * Math.cos(a), -144 + (37 - len / 2) * Math.sin(a), 77.1], m.ink);
      tick.rotation.z = a;
      if (major) label(String(j / 2), [8, 4.5],
        [548 + 29 * Math.cos(a), -144 + 29 * Math.sin(a), 77.2]);
    }
    label('TURNS', [26, 5], [548, -157, 77.2]);
    coarsePointer = new THREE.Group(); root.add(coarsePointer);
    coarsePointer.name = 'coarse-turn-pointer';
    coarsePointer.position.set(548, -144, 78);
    box(coarsePointer, [25, .7, .2], [13, 0, 0], red);
    cylinder(root, 2.4, .8, [548, -144, 78.4], m.black);
    label('DATUM  6.00 mm', [101, 7.5], [548, -198, 75.2]);
    label('1 rev = 1.50 mm', [101, 7.5], [548, -215, 75.2]);
  } else {
    scanReadout = display([99, 34], [547, -139, 75.2], 'ENCODER  mm', 6);
    label('1 rev = 1.50 mm', [101, 8], [547, -169, 75.2]);
  }

  const slitKnob = hw.dialKnob(root, L.slit, 23);
  register('slit', slitKnob, ['turn']);
  label('SLITS', [46, 8], [645, -120, 75.2]);
  label('0.05 mm/rev', [82, 7], [645, -101, 75.2]);
  const slitReadout = display([81, 24], [645, -205, 75.2], 'KNIFE GAP  mm', 5);

  const buttons = {};
  for (const [id, pos, mat] of [
    ['power', L.power, green], ['source', L.source, blue],
  ]) {
    box(root, [38, 28, 2], [pos[0], pos[1], 75.5], m.black);
    buttons[id] = box(root, [30, 20, 5], pos, mat);
    register(id, buttons[id], ['press']);
    label(id.toUpperCase(), [45, 8], [pos[0], pos[1] - 23, 75.2]);
  }
  const sourceReadout = display([62, 23], [290, -83, 75.2], 'SOURCE', 6);

  // Calibrated detector meter: analog scale plus native millivolt digits.
  box(root, [234, 110, 1.5], [833, -151, 74.8], m.black);
  const signalReadout = dynamicPanel([226, 102], L.meter, 1000, 460,
    (c, el, value = {on: false, signal: 0}) => {
      c.fillStyle = '#eeeadd'; c.fillRect(0, 0, el.width, el.height);
      const cx = 500, cy = 360, r = 305;
      const angle = n => Math.PI * (1.16 + .68 * n / 120);
      c.lineWidth = 3; c.strokeStyle = '#263541'; c.fillStyle = '#263541';
      c.beginPath(); c.arc(cx, cy, r, angle(0), angle(120)); c.stroke();
      c.textAlign = 'center'; c.textBaseline = 'middle';
      for (let n = 0; n <= 120; n += 5) {
        const a = angle(n), major = n % 20 === 0;
        c.beginPath();
        c.moveTo(cx + r * Math.cos(a), cy + r * Math.sin(a));
        c.lineTo(cx + (r - (major ? 25 : 13)) * Math.cos(a),
          cy + (r - (major ? 25 : 13)) * Math.sin(a)); c.stroke();
        if (major) {
          c.font = '27px sans-serif';
          c.fillText(n, cx + (r + 36) * Math.cos(a), cy + (r + 36) * Math.sin(a));
        }
      }
      c.font = '28px sans-serif'; c.fillText('DETECTOR   mV', 500, 225);
      c.font = '28px sans-serif'; c.textAlign = 'right';
      c.fillText(`TC ${G.detectorTauS.toFixed(2)} s`,970,31);
      c.textAlign = 'center';
      const a = angle(Math.max(0, Math.min(120, value.on ? value.signal : 0)));
      c.strokeStyle = '#b14c38'; c.lineWidth = 5; c.beginPath();
      c.moveTo(cx, cy); c.lineTo(cx + (r - 8) * Math.cos(a),
        cy + (r - 8) * Math.sin(a)); c.stroke();
      c.fillStyle = '#263541'; c.beginPath(); c.arc(cx, cy, 12, 0, TAU); c.fill();
      c.fillStyle = '#d0ddc8'; c.fillRect(664, 349, 300, 81);
      c.fillStyle = '#263b33'; c.font = '48px monospace';
      c.fillText(value.display ?? 'OFF', 815, 391);
    });

  // Independent, engraved reference card: standards only.
  box(root, [207, 139, 3], [L.card[0], L.card[1], 1.5], m.metal);
  const cardTexture = texture(1000, 680, c => {
    c.fillStyle = '#e9e5d8'; c.fillRect(0, 0, 1000, 680);
    c.strokeStyle = '#63747c'; c.lineWidth = 3; c.strokeRect(22, 22, 956, 636);
    c.fillStyle = '#263744'; c.textAlign = 'center';
    c.font = '40px sans-serif'; c.fillText('Hg  •  REFERENCE LINES', 500, 91);
    c.font = '29px sans-serif'; c.fillText('reference wavelengths · nm', 500, 143);
    c.font = '49px monospace';
    G.hgLines.map(line=>line.lambdaNM.toFixed(3)).forEach((v, i) =>
      c.fillText(v, 500, 239 + 88 * i));
    c.font = '25px sans-serif'; c.fillText('MONOCHROMATOR CALIBRATION', 500, 612);
  });
  panel(root, [201, 133], L.card, cardTexture);
  for (const dx of [-90, 90]) for (const dy of [-57, 57])
    stage.bolt(root, [L.card[0]+dx, L.card[1]+dy, 3.6], 2);

  let maxPenetration = 0;
  function update() {
    const values = Object.fromEntries(['scan','slit','detector','status','standards','height','beam']
      .map(channel=>[channel,nativeValue(state,channel)]));
    const travel = (state.scanMM - G.scanMin) / G.scanPitch;
    scanRotor.rotation.z = -TAU * travel;
    hw.spin(slitKnob, -TAU * state.winding.slit);
    hw.spin(heightKnob, -TAU * state.winding.height);
    heightReadout(values.height.display);
    optics.update(getGratingAngle(state));
    maxPenetration = Math.max(maxPenetration, -optics.audit().minimumGapMM, 0);
    if (coarsePointer) coarsePointer.rotation.z = coarseAngle(travel);
    if (scanReadout) scanReadout(values.scan.display);
    slitReadout(values.slit.display);
    sourceReadout(values.status.display);
    const detector = values.detector;
    signalReadout({on: detector.signalMV !== null,
      signal: detector.signalMV ?? 0, display: detector.display});
    buttons.power.material = values.status.power ? green : red;
    return values;
  }
  update();
  return {
    ...stage,
    render(v) {
      const values = update(); stage.render(v);
      lastPresentation = {view:structuredClone(v), values};
    },
    readNative,
    audit() {
      update();
      return {
        max_recorded_penetration: maxPenetration,
        scope: 'mm; both moving slit-jaw pairs, edge-to-edge. Scan rotor clears '
          + 'faceplate by 3 mm and fixed bezel radially by 2 mm; raised index '
          + 'has at least 1.7 mm radial clearance and is within 0.2 mm of the scale plane. '
          + 'Optical center paths and finite mirror/slit clearances are checked '
          + 'against actual meshes in physics.test.mjs; attached mount joints excluded.',
      };
    },
  };
}
