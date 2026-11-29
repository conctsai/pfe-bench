import {THREE, createStage} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT} from './geometry.js';
import {lensShiftMm} from './physics.js';
import {FIELD_SIZE, FIELD_ROW, fieldRedRaster} from './eyepiece.js';
import {makeOpticalHead} from './calibration-hardware.js';
import {makeElasticDrive} from './drive-hardware.js';
import {makePupilHardware} from './pupil-hardware.js';

const PI = Math.PI, RAD = PI / 180, CANT = 10 * RAD;
const ORIGIN = [600, 0, 126];
const port = s => [-106, s.variant === 'encoder' ? -4 : 8, G.apparentFieldZMm];
const worldPoint = ([x, y, z]) => [
  ORIGIN[0] + x,
  ORIGIN[1] + y * Math.cos(CANT) - z * Math.sin(CANT),
  ORIGIN[2] + y * Math.sin(CANT) + z * Math.cos(CANT)
];
function closeView(point, zoom, vertical = 76) {
  return {horizontal: 0, vertical, zoom, target: worldPoint(point)};
}
export function meterView(state) {
  return closeView(port(state), 7.2);
}
export function scaleView(state) {
  return closeView([105, 5, 17], state.variant === 'encoder' ? 5.8 : 4.5);
}
export function prismView() {
  return {...closeView([-22, 108, 32+G.cradleLiftMm], 6, 50), horizontal: -24};
}
export function calibrationView() {
  return closeView([-10, 60, 5], 6.5, 80);
}
export function controlsView() {
  return closeView([-13, -52, 2.1], 4, 76);
}
export function driveView() {
  return closeView([126,-109,4.1],8,76);
}
export function pupilView() {
  return closeView([-172,-99,3.1],8,76);
}
export function focusView() {
  return closeView([-106,-112,3.1],6,76);
}

/*
 * Ideal two-meridian objective (fx=66, fy=54) at Z=50+dz; fixed screen Z=110.
 * Fixed f=16 mm viewing loupe at Z=126 makes an apparent magnified field.
 * The 80 mm eyepiece texture is this apparent view, not an 80 mm real image.
 * Its physical radius/ticks do not change with focus; inverse propagation in
 * physics.js includes both meridional powers, image distance and irradiance.
 * Only the forward state.pattern supplies light; no fitted boundary is drawn.
 */
export function makeRenderer(canvas, state, renderSize) {
  const stage = createStage(canvas, {renderSize});
  const {root, materials: m, box, cylinder, ring, mesh, mat,
    texture, panel, bolt} = stage;
  const H = hardware(stage);
  const navy = mat('#244555', .65, .3);
  const enamel = mat('#eee9d8', .2, .42);
  const brass = mat('#bba36a', .75, .29);
  const red = mat('#873d32', .25, .4);
  const green = mat('#4b9164', .25, .35);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#bbd9da', metalness: 0, roughness: .12,
    transparent: true, opacity: .55, depthWrite: false
  });

  box(root, [1060, 650, 24], [600, 0, -22], m.bench);
  H.housing(root, [470, 335, 20], [600, 0, 10], navy, 15);
  for (const x of [-192, 192]) for (const y of [-128, 128]) {
    cylinder(root, 17, 8, [600 + x, y, -4], m.rubber);
    ring(root, 11, 17, 2, [600 + x, y, 1], m.metal, 'z');
  }

  const deck = new THREE.Group();
  deck.position.set(...ORIGIN);
  deck.rotation.x = CANT;
  root.add(deck);
  H.housing(deck, [420, 290, 34], [0, 0, -17], navy, 14);
  box(deck, [396, 268, 2], [0, 0, 1], enamel);

  // Vertical stanchions terminate exactly at the underside of the canted deck.
  for (const x of [-172, 172]) for (const y of [-105, 105]) {
    const p = worldPoint([x, y, -35]);
    cylinder(root, 10, p[2] - 20, [p[0], p[1], (p[2] + 20) / 2], m.metal);
    cylinder(root, 19, 5, [p[0], p[1], 22.5], navy);
    ring(root, 10, 13, 5, [p[0], p[1], 32], brass, 'z');
  }
  function rod(parent, a, b, r, material) {
    const d = new THREE.Vector3(...b).sub(new THREE.Vector3(...a));
    const o = cylinder(parent, r, d.length(),
      a.map((v, i) => (v + b[i]) / 2), material);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
    return o;
  }
  rod(root, [428, -88, 30], [772, -88, 64], 4, navy);
  rod(root, [428, -88, 64], [772, -88, 30], 4, navy);
  H.print(deck, 'ABBE  •  D', [83, 11], [-149, -132, 2.1]);
  const opticalHead = makeOpticalHead(stage, deck, H, {navy, enamel, brass, glass});
  const elasticDrive=makeElasticDrive(stage,deck,H,{navy,enamel,brass});

  const [px, py] = port(state);
  if (state.variant === 'encoder') {
    box(deck, [108, 108, 9], [px, py, 6.5], m.black);
    for (const dx of [-46, 46]) for (const dy of [-46, 46])
      bolt(deck, [px + dx, py + dy, 11.7], 2.5);
  } else {
    cylinder(deck, 54, 9, [px, py, 6.5], navy);
    for (let i = 0; i < 4; i++) {
      const a = PI / 4 + i * PI / 2;
      bolt(deck, [px + 48 * Math.cos(a), py + 48 * Math.sin(a), 11.7], 2.5);
    }
  }
  cylinder(deck, 43, 9, [px, py, 15.5], m.black);
  ring(deck, 40, 48, 110, [px, py, 75], navy, 'z');
  for (const z of [24,29,34,100,115,125])
    ring(deck, 48, 49.5, 1.2, [px, py, z], m.black, 'z');
  ring(deck, 40, 51, 2, [px, py, 131], brass, 'z');
  ring(deck, 40, 49, 3, [px, py, 134], m.rubber, 'z');
  H.print(deck, `R ${(G.relayFocalLengthMm*Math.tan(G.fieldHalfDeg*RAD)).toFixed(3)} mm`, [40, 5], [px, py - 44, 135.6], '#eee9d8');
  H.print(deck, 'X', [5,5], [px+44,py,135.6], '#eee9d8');
  H.print(deck, 'Y', [5,5], [px,py+44,135.6], '#eee9d8');
  const lens = cylinder(deck, 37, 2.4, [px, py, G.objectiveDatumZMm], glass);
  const lensCarrier = ring(deck, 37, 38.5, 3, [px, py, G.objectiveDatumZMm], brass, 'z');
  lens.name='focus-lens';lensCarrier.name='focus-lens-carrier';
  const pupilHardware=makePupilHardware(stage,deck,H,px,py);
  // Actual fixed image/screen and etched reticle, with no focus-dependent
  // magnifier motion. The coating's RMS scatter is specified in geometry.js.
  const imageHalf=G.relayFocalLengthMm*Math.tan(G.fieldHalfDeg*RAD);
  const imageScreen=cylinder(deck,imageHalf,.04,[px,py,G.imagePlaneZMm-.02],enamel);
  imageScreen.name='fixed-image-screen';
  const reticle=mesh(deck,new THREE.CircleGeometry(imageHalf,64),glass,[px,py,G.imagePlaneZMm]);
  reticle.name='fixed-reticle-plane';
  for(const dims of [[2*imageHalf,.012,.001],[.012,2*imageHalf,.001]])
    box(deck,dims,[px,py,G.imagePlaneZMm+.001],m.ink);
  const loupe=cylinder(deck,12,1,[px,py,G.imagePlaneZMm+G.viewingFocalLengthMm],glass);
  loupe.name='fixed-viewing-loupe';
  ring(deck,12,14,1.5,[px,py,loupe.position.z],brass,'z');

  const field = texture(512, 512, () => {});
  const fieldPlane = panel(deck, [80, 80], [px, py, G.apparentFieldZMm], field);
  if(fieldPlane)fieldPlane.name='apparent-eyepiece-field';
  if (fieldPlane) {
    fieldPlane.material.transparent = true;
    fieldPlane.castShadow = false;
  }
  let displayedPixels = new Uint8Array(FIELD_SIZE*FIELD_SIZE);
  function paintField() {
    displayedPixels = fieldRedRaster(state.pattern, state.power);
    if (!field) return;
    const c = field.canvas.getContext('2d');
    const image=c.createImageData(FIELD_SIZE,FIELD_SIZE);
    for(let i=0;i<displayedPixels.length;i++) {
      const v=displayedPixels[i],k=4*i;
      image.data[k]=v;image.data[k+1]=Math.round(v*.91);
      image.data[k+2]=Math.round(v*.54);image.data[k+3]=255;
    }
    c.putImageData(image,0,0);
    c.save();c.globalCompositeOperation='destination-in';
    c.beginPath();c.arc(256,256,255,0,2*PI);c.fill();c.restore();
    c.save();
    c.beginPath(); c.arc(256, 256, 255, 0, 2 * PI); c.clip();
    // Etched optical reticle, not an automatically tracked boundary.
    for (const [color, width] of [['#101410', 3], ['#9d9e84', 1]]) {
      c.strokeStyle = color; c.lineWidth = width; c.beginPath();
      c.moveTo(256, 0); c.lineTo(256, 512);
      c.moveTo(0, 256); c.lineTo(512, 256);
      // Fixed physical screen ticks, 0.8 mm apart; not input-angle marks.
      for (const mm of [-1.6, -.8, .8, 1.6]) {
        const offset=mm/imageHalf*255.5;
        const x = 256 + offset;
        c.moveTo(x, 250); c.lineTo(x, 262);
        const y=256-offset;
        c.moveTo(250,y);c.lineTo(262,y);
      }
      c.stroke();
    }
    c.restore(); field.texture.needsUpdate = true;
  }

  // Every target is a visible mesh, with its visible details as children.
  function control(id, x, y, r) {
    cylinder(deck, 8, 3, [x, y, 3.5], m.steel);
    const k = cylinder(deck, r, 11, [x, y, 10.5], m.black);
    cylinder(k, r - 1.6, 1.5, [0, 0, 6.25], m.metal);
    for (let i = 0; i < 40; i++) {
      const a = i * PI / 20;
      const ridge = box(k, [1.3, 1.5, 9],
        [r * Math.cos(a), r * Math.sin(a), 0], m.black);
      ridge.rotation.z = a;
    }
    box(k, [r * .65, 1.2, .3], [r * .46, 0, 7.15], m.ink);
    stage.register(id, k, ['turn']);
    return k;
  }
  const angleKnob = control('angle', 73, -105, 23);
  const focusKnob = control('focus', -106, -105, 19);
  const cellKnob = control('cell', -13, -109, 16);
  const zeroKnob = control('zero', -13, -37, 12);
  const rollKnob = control('roll', -13, 15, 12);
  H.print(deck, 'θ', [48, 7], [-13, 33, 2.1]);
  H.print(deck, 'S / R', [35, 7], [-13, -83, 2.1]);
  H.print(deck, 'S / R', [32, 6], [-13, -139, .1], '#eee9d8');
  H.print(deck, '0', [36, 7], [-13, -15, 2.1]);
  H.print(deck, 'θ', [13, 11], [73, -73, 2.1]);
  H.print(deck, `p ${G.tangentPitchMm.toFixed(3)} mm/rev`, [66, 6], [73, -139, .1], '#eee9d8');
  H.print(deck, 'z', [43, 8], [-106, -76, 2.1]);
  cylinder(deck, 13, 3, [164, -105, 3.5], m.metal);
  const powerButton = cylinder(deck, 10, 9, [164, -105, 9.5], red);
  H.print(powerButton, 'I / O', [13, 5], [0, 0, 4.6], '#ffffff');
  stage.register('power', powerButton, ['press']);
  H.print(deck, `Na ${G.wavelengthNm.toFixed(1)} nm`, [63, 8], [163, -80, 2.1]);

  let drum = null, encoder = null;
  if (state.variant === 'scale') {
    drum = new THREE.Group();
    drum.position.set(105, 5, 12);
    deck.add(drum);
    cylinder(deck, 75, 7, [105, 5, 5.5], navy);
    cylinder(drum, 72, 5, [0, 0, 0], enamel);
    ring(drum, 71, 73, 5, [0, 0, 0], brass, 'z');
    const scale = texture(1024, 1024, c => {
      c.clearRect(0, 0, 1024, 1024);
      c.strokeStyle = '#182930'; c.fillStyle = '#182930';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      // Nonlinear direct-n graduations: 12:1 gearing to internal prism angle.
      for (let k = 1250; k <= 1620; k++) {
        const n = k / 1000;
        if (n >= G.prismIndex) continue;
        const theta = Math.asin(n / G.prismIndex) / RAD;
        const a = PI / 2 + 12 * (theta - 55) * RAD;
        const major = k % 10 === 0, mid = k % 5 === 0;
        const r1 = major ? 412 : mid ? 434 : 446, r2 = 477;
        c.lineWidth = major ? 2.8 : 1.6; c.beginPath();
        c.moveTo(512 + r1 * Math.cos(a), 512 - r1 * Math.sin(a));
        c.lineTo(512 + r2 * Math.cos(a), 512 - r2 * Math.sin(a)); c.stroke();
        if (major) {
          c.save();
          c.translate(512 + 379 * Math.cos(a), 512 - 379 * Math.sin(a));
          c.rotate(PI / 2 - a); c.font = '23px sans-serif';
          c.fillText(n.toFixed(2), 0, 0); c.restore();
        }
      }
    });
    const face = panel(drum, [144, 144], [0, 0, 2.6], scale);
    if (face) { face.material.transparent = true; face.castShadow = false; }
    cylinder(deck, 27, 7, [105, 5, 15], navy);
    H.print(deck, 'nD', [25, 12], [105, 5, 18.6], '#efe7d3');
    // Fixed knife-edge witness ends just above the outer graduation circle.
    box(deck, [17, 10, 6], [105, 81, 12], navy);
    box(deck, [.7, 13, .5], [105, 76, 15.3], m.ink);
    H.print(deck, 'nD 0.001', [48, 7], [44, -65, 2.1]);
  } else {
    H.housing(deck, [153, 104, 13], [105, 13, 10.5], m.black, 9);
    box(deck, [137, 56, 2], [105, 11, 18], m.metal);
    encoder = texture(768, 256, () => {});
    panel(deck, [131, 50], [105, 11, 19.1], encoder);
    H.print(deck, 'θ', [107, 9], [105, 50, 17.2], '#eee8d6');
    H.print(deck, `θ / deg        nP ${G.prismIndex.toFixed(3)}`, [125, 8], [105, -28, 17.2], '#eee8d6');
  }

  let maxPenetration = 0;
  function auditMotion() {
    const z = lens.position.z;
    // Exact coaxial clearance test; rotation leaves the circular bounds fixed.
    const p = Math.max(0, 38.5 - 40, 20 - (z - 1.5), z + 1.5 - G.imagePlaneZMm);
    maxPenetration = Math.max(maxPenetration,p,pupilHardware.audit(z),opticalHead.audit(),elasticDrive.audit());
  }
  function render(view = FRONT) {
    angleKnob.rotation.z = -2 * PI * (state.winding?.angle ?? 0);
    focusKnob.rotation.z = -2 * PI * (state.winding?.focus ?? 0);
    cellKnob.rotation.z = -2 * PI * (state.winding?.cell ?? 0);
    zeroKnob.rotation.z = -2 * PI * (state.winding?.zero ?? 0);
    rollKnob.rotation.z = -2 * PI * (state.winding?.roll ?? 0);
    lens.position.z = lensCarrier.position.z = G.objectiveDatumZMm + lensShiftMm(state.focus);
    pupilHardware.update(lens.position.z);
    opticalHead.update(state);
    elasticDrive.update(state);
    powerButton.material = state.power ? green : red;
    if (drum) drum.rotation.z = -12 * (state.thetaDeg - 55) * RAD;
    if (encoder) {
      const c = encoder.canvas.getContext('2d');
      c.fillStyle = '#162424'; c.fillRect(0, 0, 768, 256);
      if (state.power) {
        c.fillStyle = '#c8e4b4'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.font = '132px monospace'; c.fillText(`${state.thetaDeg.toFixed(2)}°`, 384, 136);
      }
      encoder.texture.needsUpdate = true;
    }
    paintField(); auditMotion(); stage.render(view);
  }
  return {
    ...stage, render,
    // Author reference reads actual 8-bit texture pixels, not state.pattern.
    // The central etched line is present in real pixels; policy masks it.
    // Headless contact tests use the exact same quantized painter input.
    readEyepiece(row=FIELD_ROW) {
      if (!Number.isInteger(row)||row<0||row>=FIELD_SIZE)throw Error('Invalid native raster row');
      if (!field) return displayedPixels.slice(row*FIELD_SIZE,(row+1)*FIELD_SIZE);
      const rgba = field.canvas.getContext('2d').getImageData(0, row, FIELD_SIZE, 1).data;
      return Uint8Array.from({length: FIELD_SIZE}, (_, x) => rgba[4 * x]);
    },
    readCertificate() {
      return {referenceIndex: Number(G.referenceIndex.toFixed(4)),
        prismIndex: Number(G.prismIndex.toFixed(3))};
    },
    audit() {
      auditMotion();
      return {
        max_recorded_penetration: maxPenetration,
        scope: 'mm; moving focus lens/carrier vs bore and axial limits; illumination slit ' +
          'vs visible end stops; goniometer platform/shoe clearance; mirror follower and tangent pin/slot contact; ' +
          'elastic coupling envelope vs deck, certificate and dial. Knobs and ' +
          'drum rotate in fixed envelopes; elevated mirror lever clears the dial. Static ' +
          'fasteners, intended hinge/thread joints and optical virtual image excluded.'
      };
    }
  };
}
