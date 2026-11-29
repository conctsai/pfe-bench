import {createStage, THREE,project} from '../shared/stage.js';
import {srgbByte} from './physics.js';
import {hardware} from '../shared/hardware.js';
import {G, FRONT, getAperture} from './geometry.js';

const D = {
  x: G.filter[0],
  z: G.axisZ,
  railZ: 25,
  plateR: 20,
  rimR: 23,
  slitHeight: 2*G.slitHalfHeightMM,
  monitor: G.monitor.position,
  controller: G.controller.position
};
const TAU = 2 * Math.PI;
const clamp = x => Math.max(0, Math.min(1, x));

export function meterView() {
  return {
    horizontal: 0, vertical: 6, zoom: 6.7,
    target: [D.monitor[0], D.monitor[1]-14, D.monitor[2]]
  };
}
export function filterView(state) {
  return {
    horizontal: 62, vertical: 12, zoom: 9.2,
    target: [D.x, state.centerMM+8, D.z]
  };
}
export function railView() {
  return {...FRONT, horizontal: 11, vertical: 31, zoom: 1.16,
    target: [710, -10, 107]};
}

export function makeRenderer(canvas, state, renderSize) {
  const s = createStage(canvas, {renderSize});
  const h = hardware(s);
  const {root, materials: m, box, cylinder, ring, mesh, panel} = s;
  const f = G.focalMM;
  const xs = [D.x - 2*f, D.x - f, D.x, D.x + f, D.x + 2*f];
  // This capability is private: never copied onto public state or audit output.
  const aperture = getAperture(state);
  const r = state.variant === 'iris' ? aperture?.radiusMM : aperture?.halfWidthMM;
  if (!Number.isFinite(r) || r < 2.2 || r > 5)
    throw Error('Missing private aperture radius/half-width');

  const navy = s.mat('#193f59', .55, .32);
  const anodized = s.mat('#30363d', .75, .3);
  const brass = s.mat('#b3a26c', .8, .3);
  const red = s.mat('#af302b', .2, .4);
  const green = s.mat('#42b972', .1, .32);
  const glass = new THREE.MeshPhysicalMaterial({
    color: '#a4d9df', metalness: 0, roughness: .12,
    transparent: true, opacity: .26, depthWrite: false
  });

  function group(parent, pos) {
    const g = new THREE.Group();
    g.position.set(...pos); parent.add(g); return g;
  }
  function text(str, size, pos, color = '#28343e', axis = 'z') {
    return h.print(root, str, size, pos, color, axis);
  }
  function mount(x, top, width = 44) {
    box(root, [width, 65, 16], [x, 0, 42], navy);
    box(root, [12, 14, top-50], [x, 0, (top+50)/2], m.metal);
    for (const y of [-24, 24]) s.bolt(root, [x, y, 50.6], 3);
  }

  // Breadboard and recessed optical rail.
  box(root, [1200, 380, 18], [680, 0, -9], m.bench);
  for (const x of [145, 1215]) for (const y of [-145, 145])
    cylinder(root, 18, 18, [x, y, -27], m.rubber);
  box(root, [780, 72, 16], [600, 0, 8], anodized);
  box(root, [760, 65, 18], [600, 0, D.railZ], m.metal);
  for (const y of [-29, 29])
    box(root, [760, 2, 1], [600, y, 34.5], m.ink);
  for (let x = 230; x <= 970; x += 10) {
    const major = (x-300)%50 === 0;
    box(root, [.45, major ? 9 : 5, .15], [x, -21, 34.1], m.ink);
    if (major)
      text(String(x-300), [17, 5], [x, -11, 34.2]);
  }
  text('mm', [14, 5], [960, -11, 34.2]);
  for (const x of [270, 530, 670, 930])
    for (const y of [-75, 75]) {
      cylinder(root, 3.2, .3, [x, y, .16], m.ink);
      ring(root, 3.3, 4, .3, [x, y, .16], m.metal, 'z');
    }

  // Programmable source plane at x = Fourier plane - 2f.
  mount(xs[0], D.z-24);
  box(root, [24, 64, 48], [xs[0]-12, 0, D.z], navy);
  cylinder(root, 15, 3, [xs[0]+1.5, 0, D.z], m.black, 'x');
  ring(root, 10, 16, 2, [xs[0]+4, 0, D.z], m.metal, 'x');
  const sourceFace = cylinder(root, 9.8, .4,
    [xs[0]+4.8, 0, D.z], m.ink, 'x');
  const sourceGlow = s.mat('#9e2320', .05, .5);
  sourceFace.material = sourceGlow;
  text('SLM', [19, 7],
    [xs[0]-12, -32.15, D.z+12], '#e0e8eb', 'y');
  text(`${G.wavelengthNM} nm`, [22, 5],
    [xs[0]-12, -32.15, D.z-3], '#d4e3ec', 'y');

  // Lens surfaces and retaining cells. Clear radial mounting gaps.
  for (const x of [xs[1], xs[3]]) {
    mount(x, D.z-28);
    ring(root, 23, 28, 8, [x, 0, D.z], anodized, 'x');
    ring(root, 22.8, 23, 2, [x+3, 0, D.z], brass, 'x');
    cylinder(root, 22.7, 3, [x, 0, D.z], glass, 'x');
    for (const angle of [0, 120, 240]) {
      const a = angle*Math.PI/180;
      s.bolt(root, [x+4.6, 25.3*Math.cos(a),
        D.z+25.3*Math.sin(a)], 1.3, 'x');
    }
    text(`f = ${f} mm`, [40, 7], [x, -21, 50.2]);
  }

  // Translated aperture plate: shape plane has horizontal Y and vertical Z.
  mount(D.x, 54, 52);
  const lateral=group(root,[D.x,state.centerMM,0]);
  // Hollow vertical guide and captured rod have a 0.3 mm radial clearance.
  ring(lateral,3.5,7,50,[0,0,79],m.metal,'z');
  const carriage = group(lateral, [0,0,D.z+state.heightMM]);
  cylinder(carriage,3.2,50,[0,0,-D.rimR-25],m.steel,'z');
  ring(carriage, D.plateR, D.rimR, 4, [0, 0, 0], brass, 'x');

  const outline = new THREE.Shape();
  outline.absarc(0, 0, D.plateR, 0, TAU, false);
  const hole = new THREE.Path();
  if (state.variant === 'iris') hole.absellipse(aperture.offsetYMM,aperture.offsetZMM,r,aperture.verticalRadiusMM,0,TAU,true,0);
  else {
    const v = D.slitHeight/2;
    hole.moveTo(-r, -v); hole.lineTo(-r, v);
    hole.lineTo(r, v); hole.lineTo(r, -v); hole.closePath();
  }
  outline.holes.push(hole);
  const plateGeometry = new THREE.ExtrudeGeometry(outline, {
    depth: .6, bevelEnabled: false, curveSegments: 96
  });
  plateGeometry.translate(0, 0, -.3);
  plateGeometry.applyMatrix4(new THREE.Matrix4().makeBasis(
    new THREE.Vector3(0, 1, 0),
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(1, 0, 0)
  ));
  mesh(carriage, plateGeometry, anodized);
  // Retaining screws are outside every possible opening.
  for (const a of [0, Math.PI/2, Math.PI, 3*Math.PI/2])
    s.bolt(carriage, [2.6, 21.5*Math.cos(a), 21.5*Math.sin(a)], 1, 'x');

  // Readback of the calibrated lateral actuator position.
  const positionDisplay = s.texture(448, 132, () => {});
  box(root, [33, 26, 4], [D.x, -91, 2], anodized);
  box(root, [10, 12, 49], [D.x, -91, 28.5], navy);
  box(root, [47, 30, 2], [D.x, -91, 54], anodized);
  panel(root, [44, 13], [D.x, -93, 55.1], positionDisplay);
  function drawPosition() {
    if (!positionDisplay) return;
    const c = positionDisplay.canvas.getContext('2d');
    c.fillStyle = '#102025'; c.fillRect(0, 0, 448, 132);
    c.fillStyle = '#bff4db'; c.textAlign = 'center';
    c.font = '54px monospace';
    c.fillText((state.centerMM >= 0 ? '+' : '') + state.centerMM.toFixed(2)+' mm', 224, 94);
    positionDisplay.texture.needsUpdate = true;
  }
  cylinder(root, 3, 28, [D.x, -49, 80], m.steel, 'y');
  box(root, [15, 12, 26], [D.x, -29, 67], navy);
  const centerKnob = s.knob(root, [D.x, -67, 80], 11, 'y');
  s.register('center', centerKnob, ['turn']);
  text('mm', [37, 7], [D.x, -78, 57]);
  const heightKnob=s.knob(root,[D.x+45,-67,80],11,'y');
  s.register('height',heightKnob,['turn']);
  const heightDisplay=s.texture(448,132,()=>{});
  box(root,[47,30,2],[D.x+55,-91,54],anodized);
  panel(root,[44,13],[D.x+55,-93,55.1],heightDisplay);
  function drawHeight(){
   if(!heightDisplay)return;
   const c=heightDisplay.canvas.getContext('2d');c.fillStyle='#102025';c.fillRect(0,0,448,132);
   c.fillStyle='#bff4db';c.textAlign='center';c.font='54px monospace';
   c.fillText((state.heightMM>=0?'+':'')+state.heightMM.toFixed(2)+' mm',224,94);
   heightDisplay.texture.needsUpdate=true;
  }

  // Camera plane at Fourier plane + 2f.
  mount(xs[4], D.z-23);
  box(root, [35, 55, 46], [xs[4]+17.5, 0, D.z], navy);
  ring(root, 13, 21, 5, [xs[4]-2.5, 0, D.z], m.black, 'x');
  cylinder(root, 12.8, .5, [xs[4]-.25, 0, D.z], m.ink, 'x');
  for (let z = D.z-14; z <= D.z+14; z += 7)
    box(root, [20, .5, 2], [xs[4]+19, -27.8, z], m.ink);
  text('CAMERA', [39, 7], [xs[4]+17, -28, D.z+18], '#e4edf0', 'y');

  // Top-facing grating controller and its native calibrated readout.
  h.housing(root, [160, 92, 34], D.controller, navy);
  const top = D.controller[2]+18;
  const grating = h.dialKnob(root, [390, -140, top+5], 18);
  s.register('grating', grating, ['turn']);
  for (let i = 0; i < 32; i++) {
    const a = TAU*i/32, rad = 25;
    const tick = box(root, [i%4 ? 2.5 : 4.5, .6, .15],
      [390+rad*Math.cos(a), -140+rad*Math.sin(a), top+.2], m.white);
    tick.rotation.z = a;
  }
  text('cycles/mm', [51, 8], [390, -101, top+.2], '#e4edf0');
  text(`${G.gratingPitch} cyc/mm / rev`, [76, 7],
    [390, -171, top+.2], '#dbe8ef');
  const power = cylinder(root, 8, 5, [461, -150, top+2.5], red);
  s.register('power', power, ['press']);
  text('LASER', [30, 6], [461, -167, top+.2], '#e4edf0');
  const lamp = cylinder(root, 2.7, 1, [461, -132, top+.5], green);

  const readout = s.texture(384, 128, () => {});
  panel(root, [55, 19], [456, -110, top+.3], readout);
  function drawReadout() {
    if (!readout) return;
    const c = readout.canvas.getContext('2d');
    c.fillStyle = '#122022'; c.fillRect(0, 0, 384, 128);
    c.fillStyle = '#bff4db'; c.textAlign = 'center';
    c.font = 'bold 65px monospace';
    c.fillText(String(state.freqPerMM), 192, 66);
    c.font = '25px sans-serif'; c.fillText('cycles/mm', 192, 108);
    readout.texture.needsUpdate = true;
  }

  // Native monitor, fixed photometric scale for both images.
  const [mx, my, mz] = D.monitor;
  box(root, [82, 58, 8], [mx, my+10, 4], anodized);
  box(root, [18, 16, 72], [mx, my+10, 44], m.metal);
  box(root, [226, 25, 144], D.monitor, navy);
  box(root, [212, 1, 129], [mx, my-13, mz], m.black);
  const screen = s.texture(1024, 576, () => {});
  panel(root, [202, 114], [mx, my-13.6, mz+1], screen, 'y');
  text('I / II', [125, 5],
    [mx, my-13.7, mz-65], '#bdcdd8', 'y');

  function linearByte(v) {
    v = clamp(Number.isFinite(v) ? v : 0);
    return Math.round(255*(v <= .0031308 ? 12.92*v :
      1.055*Math.pow(v, 1/2.4)-.055));
  }
  function drawScreen() {
    if (!screen) return;
    const c = screen.canvas.getContext('2d'), q = G.inputAmplitude;
    c.fillStyle = '#0b1015'; c.fillRect(0, 0, 1024, 576);
    c.textAlign = 'left'; c.fillStyle = '#c8d5df';
    c.font = '24px sans-serif';
    c.fillText('I', 32, 39);
    c.textAlign = 'right';
    c.fillText(state.freqPerMM+' cycles/mm', 992, 39);
    c.textAlign = 'left'; c.fillText('II', 32, 278);
    const n = state.pattern.length || 128;
    for (let i = 0; i < n; i++) {
      const source=state.sourceImage[i];
      for (const [v, y] of [[source, 54],
        [state.pattern[i], 294]]) {
        const b = srgbByte(v);
        c.fillStyle = `rgb(${b},${b},${b})`;
        const left = 32+Math.floor(960*i/n);
        c.fillRect(left, y, Math.ceil(960/n), 177);
      }
    }
    // Four complete carrier periods; coordinate scale changes with input.
    if (state.freqPerMM > 0) {
      const lengthMM = 4/state.freqPerMM;
      c.strokeStyle = '#aebbc4'; c.lineWidth = 2;
      c.beginPath(); c.moveTo(32, 499); c.lineTo(992, 499);
      for (let i = 0; i <= 4; i++) {
        const x = 32+240*i;
        c.moveTo(x, 492); c.lineTo(x, 506);
      }
      c.stroke(); c.fillStyle = '#c8d5df'; c.font = '20px monospace';
      for (let i = 0; i <= 4; i++) {
        c.textAlign = i === 0 ? 'left' : i === 4 ? 'right' : 'center';
        const label = (lengthMM*i/4).toFixed(4) + (i === 4 ? ' mm' : '');
        c.fillText(label, 32+240*i, 526);
      }
    }
    for(let i=0;i<5;i++){
     const left=80+178*i,b=srgbByte(state.referenceImage[i]);
     c.fillStyle=`rgb(${b},${b},${b})`;c.fillRect(left,544,142,27);
     c.fillStyle='#c8d5df';c.textAlign='center';c.font='15px monospace';
     c.fillText(String([0,.25,.5,.75,1][i]),left+71,542);
    }
    screen.texture.needsUpdate = true;
  }

  // Cables run behind the optical mounts, away from all translated parts.
  h.cable(root, [[xs[0]-24, 18, D.z], [260, 85, 70],
    [295, 115, 8], [335, -75, 8], [335, -100, 39]], m.rubber, 2);
  h.cable(root, [[xs[4]+35, 15, D.z], [1000, 75, 90],
    [1020, -65, 15], [950, -100, 70], [mx+80, my+13, mz-45]],
    m.rubber, 2.5);

  let maxPenetration = 0;
  function render(view) {
    lateral.position.y=state.centerMM;carriage.position.z=D.z+state.heightMM;
    h.spin(grating, -TAU*state.winding.grating);
    h.spin(centerKnob, -TAU*state.winding.center);
    h.spin(heightKnob,-TAU*state.winding.height);
    sourceGlow.color.set(state.power ? '#cf3326' : '#281a19');
    lamp.material = state.power ? green : m.black;
    // Swept column footprint stays within the guide's 35 mm half-width.
    maxPenetration = Math.max(maxPenetration,
      Math.max(0,Math.abs(state.centerMM)+7-35));
    drawReadout(); drawPosition();drawHeight(); drawScreen();
    s.render(view);
  }
  function audit() {
    return {
      max_recorded_penetration: maxPenetration,
      scope: 'Translated aperture column versus guide lateral envelope; '+
        'co-moving plate/rim have tangent radial boundaries. Rotary controls '+
        'remain in fixed isolated envelopes. Optical stations are f-spaced.'
    };
  }
  // Reference-only photograph sampling from the ACTUAL final framebuffer.
  // Neither optical samples nor unknown dimensions are returned here.
  function photograph(view){
   if(!canvas||!screen)throw Error('A measured reference requires a rendered canvas');
   const copy=document.createElement('canvas');copy.width=canvas.width;copy.height=canvas.height;
   const c=copy.getContext('2d',{willReadFrequently:true});c.drawImage(canvas,0,0);
   function pixel(x,y){
    const p=project(view,[mx-101+202*x/1024,my-13.6,mz+1+57-114*y/576]);
    if(p.x<0||p.x>1||p.y<0||p.y>1)throw Error('Monitor measurement is outside the image');
    const px=Math.round(p.x*copy.width),py=Math.round(p.y*copy.height);
    const rgba=c.getImageData(px-1,py-1,3,3).data;
    let sum=0;for(let i=0;i<rgba.length;i+=4)sum+=rgba[i];return sum/9;
   }
   return {reference:[0,1,2,3,4].map(i=>pixel(151+178*i,556)),
    source:Array.from({length:128},(_,i)=>pixel(32+960*(i+.5)/128,140)),
    output:Array.from({length:128},(_,i)=>pixel(32+960*(i+.5)/128,380))};
  }
  return {...s, render, audit,photograph};
}
