import {THREE, createStage, project} from '../shared/stage.js';
import {hardware} from '../shared/hardware.js';
import {geometries as G, contactPenetration} from './geometry.js';
import {VIDEO, OPTICS, DISPLAY, VIDEO_FRONT, VIDEO_CLOSEUPS, imageToDisplay, displayToImage} from './video-geometry.js';
import {distortRay} from './video-optics.js';
import {makeAngularLens} from './video-lens-render.js';

export function makeVideoRenderer(canvas, state, renderSize, read) {
  const stage = createStage(canvas, {renderSize});
  const {root, materials: m, box, cylinder, mesh, texture, panel, register} = stage;
  const h = hardware(stage);
  const blue = stage.mat('#286a9f', .5, .35);
  const red = stage.mat('#ae493b', .45, .4);
  const alloy = stage.mat('#718692', .7, .35);
  const green = stage.mat('#5bb586', .1, .5);
  const group = (parent, position = [0, 0, 0]) => {
    const g = new THREE.Group(); g.position.set(...position); parent.add(g); return g;
  };
  const label = (parent, text, size, pos, color = '#e9efed', axis = 'z') =>
    h.print(parent, text, size, pos, color, axis);
  function bar(parent, a, b, radius = 3, material = m.metal) {
    const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b);
    const delta = q.clone().sub(p);
    const o = mesh(parent, new THREE.CylinderGeometry(radius, radius, delta.length(), 16),
      material, p.clone().add(q).multiplyScalar(.5).toArray());
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), delta.normalize());
    return o;
  }

  // Same rail coordinates, contact faces and launcher travel as the released
  // apparatus; the video design uses guided, ideal low-inertia bearing wheels.
  box(root, [1300, 720, 36], [-40, -35, -18], m.bench);
  box(root, [1180, 7, 34], [0, -391.5, -18], alloy);
  box(root, [900, G.rail.width, G.rail.depth], [0, 0, G.rail.topZ - G.rail.depth / 2], m.metal);
  for (const y of [-46, 46]) box(root, [900, 3, 17], [0, y, 48], alloy);
  for (const x of [-350, 350]) {
    box(root, [88, 165, 12], [x, 0, 12], alloy);
    box(root, [54, 70, 22], [x, 0, 29], m.black);
    for (const y of [-62, 62]) {
      cylinder(root, 14, 5, [x, y, 2.5], m.rubber);
      cylinder(root, 5, 11, [x, y, 10], m.steel);
    }
  }
  for (const y of [-33, 33]) box(root, [12, 30, 35], [-456, y, 79.5], alloy);
  box(root, [12, 96, 35], [456, 0, 79.5], alloy);

  // A real calibration strip in the same horizontal plane as both markers.
  // Its origin, handedness and scale match the webcam's rectified X readout.
  for (const x of [-380, 380]) {
    cylinder(root, 4, 94, [x, 80, 49], m.steel);
    box(root, [32, 30, 4], [x, 80, 2], m.black);
  }
  box(root, [920, 23, 2], [0, 80, 98.9], m.white);
  const ruler = texture(1840, 92, c => {
    c.fillStyle = '#f1eedf'; c.fillRect(0, 0, 1840, 92);
    c.strokeStyle = c.fillStyle = '#233742'; c.textAlign = 'center';
    c.font = '27px sans-serif'; c.lineWidth = 2;
    for (let x = -450; x <= 450; x += 10) {
      const p = (x + 460) * 2, major = x % 100 === 0;
      c.beginPath(); c.moveTo(p, 91); c.lineTo(p, major ? 43 : 65); c.stroke();
      if (major) c.fillText(String(x), p, 33);
    }
    c.textAlign = 'right'; c.font = '22px sans-serif'; c.fillText('mm →', 1825, 30);
  });
  panel(root, [920, 23], [0, 80, VIDEO.markerZ], ruler);

  // A stationary conductive fin passes through each cart's noncontact magnet
  // gap. The moving pole pairs and their support bridges are included in the
  // printed total cart masses, not extra masses in the impulse calculation.
  const brakeFin = box(root, [880, VIDEO.brakeFinThicknessMM, 31], [0, VIDEO.brakeFinY, 70.5], alloy);
  brakeFin.name = 'brake-conductor-fin';
  for(const x of [-420,420]) {
    box(root,[26,22,4],[x,VIDEO.brakeFinY,2],m.steel);
    box(root,[8,8,51],[x,VIDEO.brakeFinY,29.5],m.steel);
  }
  const carts = [], wheels = [], rotorAssemblies = [], brakePoles = [];
  const initialX = state.carts.map(c => c.x);
  state.carts.forEach((cart, i) => {
    const g = group(root), color = i ? red : blue;
    g.name = cart.id; g.userData.cartId = cart.id;
    carts.push(g);
    const structural = [];
    const chassis = box(g, [88, 60, 18], [0, 0, 81], color);
    chassis.name = `${cart.id}-chassis`; chassis.userData.rotorObstacle = true;
    structural.push(chassis);
    box(g, [82, 56, 2], [0, 0, 91], alloy);
    label(g, 'PLAIN JOURNALS', [65, 6], [0, -23.5, 92.1], '#ecf0e9');
    for (const side of [-1, 1])
      box(g, [G.cart.bumper.thickness, G.cart.bumper.width, G.cart.bumper.height],
        [side * 45.5, 0, G.cart.bumper.centerZ], m.rubber);
    const set = [];
    for (const x of [-28, 28]) for (const y of [-VIDEO.wheelOffsetYMM, VIDEO.wheelOffsetYMM]) {
      // Positive axial running clearance from every rotor to the chassis and
      // fixed hangers. Shafts stay fixed and span the entire rotating bush.
      const side = Math.sign(y);
      const hanger = box(g, [6, 3, 9], [x, side * 28.5, 70.5], m.steel);
      hanger.name = `${cart.id}-hanger-${x}-${side}`; hanger.userData.rotorObstacle = true;
      structural.push(hanger);
      const shaft = cylinder(g, VIDEO.journalRadiusMM, VIDEO.shaftLengthMM,
        [x, side * VIDEO.shaftOffsetYMM, VIDEO.wheelCenterZ], m.steel, 'y');
      shaft.name = `${cart.id}-shaft-${x}-${side}`; shaft.userData.intendedJournalContact = true;
      const wheel = group(g, [x, y, VIDEO.wheelCenterZ]);
      wheel.name = `${cart.id}-rotor-${x}-${side}`;
      wheel.userData.rotatingAssembly = true; wheel.userData.side = side;
      function ring(inner, outer, thickness, material) {
        const shape = new THREE.Shape(); shape.absarc(0, 0, outer, 0, 2 * Math.PI, false);
        const hole = new THREE.Path();
        if (inner === VIDEO.journalRadiusMM) {
          // The physical journal is a nominal circular contact. Circumscribe
          // its rendering polygon so rotating facets cannot cut into the
          // nominal shaft envelope; this changes no radius used in the model.
          const n = 128, radius = inner / Math.cos(Math.PI / n);
          for (let j = 0; j < n; j++) {
            const angle = -j * 2 * Math.PI / n;
            if (j) hole.lineTo(radius * Math.cos(angle), radius * Math.sin(angle));
            else hole.moveTo(radius * Math.cos(angle), radius * Math.sin(angle));
          }
          hole.closePath();
        } else hole.absarc(0, 0, inner, 0, 2 * Math.PI, true);
        shape.holes.push(hole);
        const geometry = new THREE.ExtrudeGeometry(shape, {depth: thickness, bevelEnabled: false, curveSegments: 32});
        geometry.translate(0, 0, -thickness / 2); geometry.rotateX(Math.PI / 2);
        return mesh(wheel, geometry, material);
      }
      ring(4.4, VIDEO.wheelRadiusMM, 6, m.rubber);
      ring(1.6, 4.4, 6.2, m.metal);
      const bush = ring(VIDEO.journalRadiusMM, 1.6, 6.3, i ? alloy : m.black);
      bush.name = `${wheel.name}-bush`; bush.userData.journalBore = true;
      for (const z of [-3, 3]) box(wheel, [.8, 6.4, 2.6], [0, 0, z], m.black);
      rotorAssemblies.push({wheel, bush, shaft, structural, side});
      set.push(wheel);
    }
    wheels.push(set);
    // The brake is between the wheel axles, with positive clearance from the
    // rotating envelopes and fin. Fixed parts intentionally meet at their
    // mounting faces; no conductor-to-pole mechanical contact occurs.
    const bridge=box(g,[20,42,4],[0,49,92],alloy);
    bridge.name=`${cart.id}-brake-bridge`;
    const mount=box(g,[20,4,12],[0,30,86],alloy);
    mount.name=`${cart.id}-brake-mount`;
    for(const side of [-1,1]) {
      const pole=box(g,[20,6,20],[0,VIDEO.brakeFinY+side*(VIDEO.brakePoleGapMM/2+3),80],side<0?red:blue);
      pole.name=`${cart.id}-brake-pole-${side}`;brakePoles.push(pole);
    }
    label(g, 'MAG BRAKE', [19,5], [0,53,94.1], '#f5ecd7');
    for (let k = 0; k < (i ? 3 : 1); k++)
      box(g, [50, 37, 1.5], [0, 0, 92.75 + 1.5 * k], m.steel);
    cylinder(g, 3, 7, [0, 0, 95.5], m.steel);
    cylinder(g, 12, 1, [0, 0, 99.4], color);
    const fiducial = texture(256, 256, c => {
      c.clearRect(0, 0, 256, 256);
      for (const [radius, ink] of [[126, i ? '#ae493b' : '#286a9f'], [77, '#ffffff'], [21, '#101820']]) {
        c.fillStyle = ink; c.beginPath(); c.arc(128, 128, radius, 0, 2 * Math.PI); c.fill();
      }
      c.fillStyle = '#ffffff'; c.font = 'bold 40px sans-serif'; c.textAlign = 'center';
      c.textBaseline = 'middle'; c.fillText(cart.label, 128, 29);
    });
    panel(g, [24, 24], [0, 0, VIDEO.markerZ], fiducial);
    label(g, `${cart.label}   ${Math.round(cart.massKg * 1000)} g`, [57, 11], [0, -30.15, 81], '#f6f1e4', 'y');
    register(cart.id, g, ['pick']);
  });

  const launcher = group(root); launcher.name = 'launcher-moving-assembly';
  const anchor = cylinder(launcher, 12, 6, [0, 0, 75], m.metal, 'x');
  const pad = box(launcher, [5, 24, 14], [0, 0, 75], m.steel);
  const rod = cylinder(launcher, 2, 1, [0, 0, 75], m.steel, 'x');
  box(root, [180, 107, 8], [-541, -41, 47], alloy);
  let coil = null, coilKey = '';
  function springPose(pose) {
    launcher.position.y = pose.padY;
    const end = pose.padX - G.launcher.pad.thickness;
    const length = G.launcher.springFreeLengthMM - pose.compressionMM;
    const start = end - length;
    anchor.position.x = start - 3;
    pad.position.x = pose.padX - 2.5;
    rod.position.x = (start + end) / 2; rod.scale.x = length;
    const key = `${start}/${end}`;
    if (key === coilKey) return;
    coilKey = key;
    if (coil) { launcher.remove(coil); coil.geometry.dispose(); }
    const points = [];
    for (let j = 0; j <= 240; j++) {
      const t = j / 240, angle = t * 18 * Math.PI * 2;
      points.push(new THREE.Vector3(start + t * length, 11 * Math.cos(angle), 75 + 11 * Math.sin(angle)));
    }
    coil = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 240, 1, 8, false), m.steel);
    coil.castShadow = true; launcher.add(coil);
  }
  const pod = group(root, [-401, -137, 0]);
  h.housing(pod, [119, 77, 28], [0, 0, 20], alloy, 7);
  const launchButton = cylinder(pod, 11, 7, [-30, 0, 40.5], red);
  register('launch', launchButton, ['press']);
  label(pod, 'RELEASE', [39, 8], [-30, -24, 35.2]);
  const springKnob = h.dialKnob(pod, [27, 0, 39], 17);
  register('spring', springKnob, ['turn']);
  label(pod, 'SPRING', [37, 8], [27, -24, 35.2]);
  const springText = texture(384, 64, () => {});
  panel(pod, [65, 10], [17, 27, 35.2], springText);
  h.cable(root, [[-446, -113, 29], [-466, -94, 36], [-480, -27, 61]], m.rubber, 2);

  // Wide-field overhead equidistant camera. Support, housing/lens and
  // actual ray-render optical axis use one coupled mounting geometry.
  const rig = group(root), rigTop=VIDEO.cameraZ+28, elbowX=VIDEO.cameraX+10;
  box(rig, [95, 85, 10], [480, 145, 5], m.black);
  bar(rig, [480, 145, 10], [480, 145, rigTop], 8);
  bar(rig, [480, 145, rigTop], [elbowX, 145, rigTop], 6);
  bar(rig, [elbowX, 145, rigTop], [elbowX, VIDEO.cameraY, VIDEO.cameraZ+20], 5);
  const cameraBody = group(rig, [VIDEO.cameraX, VIDEO.cameraY, VIDEO.cameraZ]);
  cameraBody.rotation.y = Math.atan2(VIDEO.cameraX - VIDEO.cameraAimX, VIDEO.cameraZ - VIDEO.markerZ);
  box(cameraBody, [46, 31, 18], [0, 0, 14], m.black);
  cylinder(cameraBody, 10, 8, [0, 0, 4], m.black);
  cylinder(cameraBody, 7, .5, [0, 0, 0], blue);
  cylinder(cameraBody, 2, 1, [15, -16, 14], green, 'y');
  label(cameraBody, 'EQ CAM', [34, 7], [0, -15.6, 14], '#e9efed', 'y');
  h.cable(root, [[VIDEO.cameraX+23,VIDEO.cameraY+12,VIDEO.cameraZ+14],
    [elbowX,147,rigTop+6],[483,151,rigTop+3],[490,152,25],
    [355,-247,9],[175,-303,36]],m.rubber,2.1);

  // In-world frame digitizer: the touch cursor is a manual image coordinate,
  // never an automatic cart coordinate, velocity, fit or restitution display.
  // Body bottom Z=20 rests on the base top; the base's 6 mm rubber feet
  // meet the bench at Z=0. Forward placement leaves both carts accessible.
  h.housing(root, [460, 120, 14], [50, -315, 13], alloy, 8);
  const recorder = group(root, VIDEO.recorderPosition);
  recorder.rotation.x = Math.PI / 2;
  h.housing(recorder, [442, 232, 50], [0, 0, 0], m.black, 8);
  const oc=read().opticalCalibration;
  label(recorder,`${oc.model} · f ${oc.focalPX} px/rad · U0 ${oc.centerUPX}  V0 ${oc.centerVPX} px`,
    [403,7],[0,-63.5,26.3],'#f4e8c4');
  const screen = texture(DISPLAY.width, DISPLAY.height, () => {});
  box(recorder, [414, 159, 1], [0, 20, 26], m.metal);
  // The null-canvas test path has exactly the same physical touch surface.
  const glass = panel(recorder, DISPLAY.size, DISPLAY.position, screen) ??
    mesh(recorder, new THREE.PlaneGeometry(...DISPLAY.size), m.black, DISPLAY.position);
  glass.castShadow = false;
  register('image', glass, ['press']);
  for (const [id, text, x, material] of [
    ['record', 'REC/STOP', -190, red], ['reset', 'CLEAR', -137, alloy],
    ['previous', '−1', -82, alloy], ['next', '+1', -29, alloy],
  ]) {
    cylinder(recorder, 11, 2, [x, -79, 27], m.metal);
    const button = cylinder(recorder, 8.5, 5, [x, -79, 30], material);
    register(id, button, ['press']);
    label(recorder, text, [43, 7], [x, -101, 26.2]);
  }
  const frameKnob = h.dialKnob(recorder, [62, -79, 30], 15);
  register('frame', frameKnob, ['turn']);
  label(recorder, 'FRAME · 50/rev', [89, 7], [62, -101, 26.2]);
  const cursorKnob = h.dialKnob(recorder, [157, -79, 30], 15);
  register('cursor-x', cursorKnob, ['turn']);
  label(recorder, 'X FINE · 20 px/rev', [91, 7], [157, -101, 26.2]);

  // Actual WebGL view of the apparatus at the selected *recorded* pose. No
  // hand-drawn substitute image, trace interpolation or guessed trajectory.
  const cameraCanvas = canvas && canvas.dataset?.ulabBuildOnly !== '1'
    ? document.createElement('canvas') : null;
  // Reference-side observation copies the actual main-view raster, not the
  // higher-resolution private camera buffer or any saved physical poses.
  const observationCanvas = cameraCanvas ? document.createElement('canvas') : null;
  const webcam = cameraCanvas ? new THREE.WebGLRenderer({canvas: cameraCanvas, antialias: true}) : null;
  webcam?.setSize(VIDEO.sensorWidth, VIDEO.sensorHeight, false);
  if (webcam) webcam.outputColorSpace = THREE.SRGBColorSpace;
  const lens = new THREE.PerspectiveCamera(2*Math.atan(VIDEO.rayTextureSize/(2*VIDEO.focalLengthPX))*180/Math.PI,
    1,1,2000);
  lens.up.set(0,1,0);lens.position.set(VIDEO.cameraX,VIDEO.cameraY,VIDEO.cameraZ);
  lens.lookAt(VIDEO.cameraAimX,VIDEO.cameraY,VIDEO.markerZ);lens.updateMatrixWorld(true);
  const angularLens=makeAngularLens(THREE,webcam,OPTICS,VIDEO);

  function cartPose(xs) {
    xs.forEach((x, i) => {
      carts[i].position.x = x;
      wheels[i].forEach(w => { w.rotation.y = (x - initialX[i]) / VIDEO.wheelRadiusMM; });
    });
  }
  let screenKey = '', lastSpringText = '', maxPenetration = 0;
  function synchronize() {
    cartPose(state.carts.map(c => c.x)); springPose(state.launch);
    h.spin(springKnob, -2 * Math.PI * state.launch.knobTurns);
    h.spin(frameKnob, -2 * Math.PI * state.recorder.cursor / VIDEO.framesPerTurn);
    h.spin(cursorKnob, -2 * Math.PI * state.recorder.imageCursor.u / VIDEO.cursorPixelsPerTurn);
    launchButton.position.z = state.launch.phase === 'contact' ? 38 : 40.5;
    const qText = `q  ${state.launch.compressionMM.toFixed(1)} mm`;
    if (springText && qText !== lastSpringText) {
      lastSpringText = qText;
      const c = springText.canvas.getContext('2d');
      c.fillStyle = '#344b58'; c.fillRect(0, 0, 384, 64);
      c.fillStyle = '#edf0df'; c.font = '44px monospace'; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(qText, 192, 32); springText.texture.needsUpdate = true;
    }
    const d = read();
    const frame = state.recorder.mode === 'live' ? null : state.recorder.frames[state.recorder.selected];
    const key = JSON.stringify([d, frame?.launch ?? state.launch,
      frame ? [frame.xA, frame.xB] : state.carts.map(cart => cart.x)]);
    if (screen && key !== screenKey) {
      screenKey = key;
      if (frame) { cartPose([frame.xA, frame.xB]); springPose(frame.launch); }
      root.updateWorldMatrix(true, true);
      angularLens.render(stage.scene,lens);
      // Restore the live scene immediately: playback cannot freeze its carts.
      cartPose(state.carts.map(c => c.x)); springPose(state.launch);
      const c = screen.canvas.getContext('2d');
      c.fillStyle = '#132934'; c.fillRect(0, 0, DISPLAY.width, DISPLAY.height);
      c.textBaseline = 'middle'; c.textAlign = 'left'; c.font = '36px monospace';
      c.fillStyle = d.mode === 'recording' ? '#ffa487' : '#cae4de';
      c.fillText(d.mode === 'recording' ? 'REC' : d.mode === 'live' ? 'LIVE' : d.full ? 'FULL / PLAY' : 'PLAY', 24, 30);
      c.fillStyle = '#f4f3db'; c.font = '43px monospace';
      c.fillText(`t ${d.timeS.toFixed(3)} s`, 475, 30);
      c.textAlign = 'right'; c.font = '36px monospace';
      c.fillText(d.frame === null ? '50 fps' : `F ${d.frame} / ${d.totalFrames - 1}`, 1512, 30);
      // Crop to the track and calibration strip, excluding the live launcher
      // control panel. Preserve the native sensor aspect ratio in this ROI.
      if (cameraCanvas) c.drawImage(cameraCanvas, 0, DISPLAY.cropTop, VIDEO.sensorWidth, DISPLAY.cropHeight,
        DISPLAY.imageX, DISPLAY.imageY, DISPLAY.imageWidth, DISPLAY.imageHeight);
      const cross = imageToDisplay(d.cursorUPX, d.cursorVPX);
      c.save(); c.beginPath(); c.rect(DISPLAY.imageX, DISPLAY.imageY, DISPLAY.imageWidth, DISPLAY.imageHeight); c.clip();
      c.strokeStyle = '#ffe879'; c.lineWidth = 2;
      // An open-center reticle leaves the actual fiducial center visible.
      c.beginPath();
      c.moveTo(cross.x, DISPLAY.imageY); c.lineTo(cross.x, cross.y - 9);
      c.moveTo(cross.x, cross.y + 9); c.lineTo(cross.x, DISPLAY.imageY + DISPLAY.imageHeight);
      c.moveTo(cross.x - 18, cross.y); c.lineTo(cross.x - 5, cross.y);
      c.moveTo(cross.x + 5, cross.y); c.lineTo(cross.x + 18, cross.y);
      c.stroke(); c.restore();
      c.textAlign = 'left'; c.font = '44px monospace'; c.fillStyle = '#ffe879';
      c.fillText(`MANUAL  U ${String(d.cursorUPX).padStart(4, '0')} px    V ${String(d.cursorVPX).padStart(4, '0')} px`, 30, 528);
      c.fillStyle='#c4d6d7';c.font='23px sans-serif';
      const pairs=d.calibration.map(p=>`${p.xMM}:(${p.uPX.toFixed(1)},${p.vPX.toFixed(1)})`).join('   ');
      c.fillText(`ROW CAL Y0 Z${d.calibrationPlaneZMM} mm · X:(U,V) px   ${pairs}`,30,562);
      screen.texture.needsUpdate = true;
    }
    maxPenetration = Math.max(maxPenetration, contactPenetration(state));
    root.updateWorldMatrix(true, true);
  }
  const stageRender = stage.render, stageDestroy = stage.destroy;
  function hit(x, y, action = null) {
    const found = stage.hit(x, y, action);
    if (found?.id !== 'image' || (action !== null && action !== 'press')) return found;
    const p = glass.worldToLocal(new THREE.Vector3(...found.point));
    const point = displayToImage((p.x / DISPLAY.size[0] + .5) * DISPLAY.width,
      (.5 - p.y / DISPLAY.size[1]) * DISPLAY.height);
    return point ? {...found, id: `image-point:${point.u}:${point.v}`} : null;
  }
  function rotorClearanceReport() {
    root.updateMatrixWorld(true);
    const interval = (object, side) => {
      const b = new THREE.Box3().setFromObject(object);
      return side > 0 ? [b.min.y, b.max.y] : [-b.max.y, -b.min.y];
    };
    let clearance = Infinity, engagement = Infinity, railMargin = Infinity;
    for (const assembly of rotorAssemblies) {
      const {wheel, bush, shaft, structural, side} = assembly;
      const rotor = interval(wheel, side), sleeve = interval(bush, side), axle = interval(shaft, side);
      const fixedEdge = Math.max(...structural.map(part => interval(part, side)[1]));
      clearance = Math.min(clearance, rotor[0] - fixedEdge);
      engagement = Math.min(engagement, sleeve[0] - axle[0], axle[1] - sleeve[1]);
      railMargin = Math.min(railMargin, G.rail.width / 2 - rotor[1]);
    }
    return {min_rotor_structural_axial_gap_mm: clearance,
      min_shaft_engagement_margin_mm: engagement, min_rotor_rail_side_margin_mm: railMargin};
  }
  function brakeClearanceReport() {
    root.updateMatrixWorld(true);
    const fin = new THREE.Box3().setFromObject(brakeFin);
    let sideGap=Infinity, endMargin=Infinity, bridgeGap=Infinity;
    for(const pole of brakePoles) {
      const b=new THREE.Box3().setFromObject(pole);
      sideGap=Math.min(sideGap,Math.max(fin.min.y-b.max.y,b.min.y-fin.max.y));
      endMargin=Math.min(endMargin,b.min.x-fin.min.x,fin.max.x-b.max.x);
    }
    for(const cart of carts) {
      const bridge=cart.children.find(c=>c.name.endsWith('-brake-bridge'));
      bridgeGap=Math.min(bridgeGap,new THREE.Box3().setFromObject(bridge).min.z-fin.max.z);
    }
    return {min_brake_pole_fin_gap_mm:sideGap,min_brake_fin_end_margin_mm:endMargin,
      min_brake_bridge_fin_gap_mm:bridgeGap};
  }
  return {
    ...stage, hit,
    // Author projection of a manually chosen visible image coordinate, not
    // feature detection. It accesses neither carts nor stored frame arrays.
    imagePoint(u, v, view) {
      const p = imageToDisplay(u, v);
      const world = glass.localToWorld(new THREE.Vector3(
        (p.x / DISPLAY.width - .5) * DISPLAY.size[0],
        (.5 - p.y / DISPLAY.height) * DISPLAY.size[1], 0));
      return project(view, world.toArray());
    },
    observePixels() {
      if (!canvas || !observationCanvas)
        throw Error('Current rendered pixels are unavailable; no coordinate fallback is permitted');
      observationCanvas.width = canvas.width; observationCanvas.height = canvas.height;
      const c = observationCanvas.getContext('2d', {willReadFrequently: true});
      c.drawImage(canvas, 0, 0);
      return c.getImageData(0, 0, canvas.width, canvas.height);
    },
    render(view = VIDEO_FRONT) { synchronize(); stageRender(view); },
    audit() {
      return {
        units: 'mm', current_penetration: contactPenetration(state),
        max_recorded_penetration: Math.max(maxPenetration, state.diagnostics.max_recorded_penetration),
        wheel_rail_clearance: VIDEO.wheelCenterZ - VIDEO.wheelRadiusMM - G.rail.topZ,
        ...rotorClearanceReport(), ...brakeClearanceReport(),
        recorder_support_gap_mm: VIDEO.recorderPosition[2] - 232 / 2 - (13 + 14 / 2),
        base_feet_clearance_mm: 13 - 14 / 2 - 6,
        camera_axis_disagreement: new THREE.Vector3(0, 0, -1)
          .applyQuaternion(cameraBody.getWorldQuaternion(new THREE.Quaternion()))
          .distanceTo(lens.getWorldDirection(new THREE.Vector3())),
        calibration_max_residual_px: Math.max(...read().calibration.map(p => {
          const q=new THREE.Vector3(p.xMM,0,VIDEO.markerZ).project(lens);
          const raw=distortRay(OPTICS.centerUPX+q.x*VIDEO.rayTextureSize/2,
            OPTICS.centerVPX-q.y*VIDEO.rayTextureSize/2,OPTICS);
          return Math.max(Math.abs(raw.u-p.uPX),Math.abs(raw.v-p.vPX));
        })),
      };
    },
    closeups: structuredClone(VIDEO_CLOSEUPS),
    destroy() { angularLens.destroy();webcam?.dispose(); stageDestroy(); },
  };
}
