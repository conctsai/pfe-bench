// All drawing coordinates and mechanical dimensions are millimetres; Z is up.
const freeze = o => {
 if (o && typeof o === 'object') { Object.values(o).forEach(freeze); Object.freeze(o); }
 return o;
};
export const G = freeze({
 frequency: {min:30, max:90, pitch:5, resolution:.01},
 amplitude: {min:0, max:1.6, pitch:.10, resolution:.01},
 settlingS:.18,
 index:2.26,
 interactionMm:.10,
 sensor: {pixels:4096, pitchMm:.01, sigmaMm:.12, halfWidthMm:20.48},
 toleranceRelative:.015,
 // Dimensions checked against the shared hardware.dialKnob meshes.
 knob: {radius:20, height:7, topZ:4.7, ridgeHalfRadial:.55,
  ridgeHalfTangential:.6, dialRadius:38,
  mount:{inner:21,outer:24,height:2,z:-6}},
 button: {radius:9, height:5, travelMm:.6, returnTauS:.08,
  mount:{inner:9.2,outer:11,height:3,z:-2.8}},
 face: {thickness:1.2,offsetZ:.2},
 mechanicalGateMm:.002,
 base: {size:[1040,860,30], center:[600,55,-15]},
 layouts: {
  bench: {
   wavelengthNm:632.8, distanceMm:520,
   beamX:600, exitY:-80, beamZ:132,
   laserY:-250, laserLength:140,
   source: {size:[252,334,82], center:[300,-63,47]},
   receiver: {size:[276,340,96], center:[904,40,54]},
   sourceFace: {size:[220,76], center:[300,12,89]},
   meterFace: {size:[242,172], center:[904,96,103]},
   controls: {
    frequency:[245,-111,95], amplitude:[354,-111,95],
    laser:[244,-186,92], rf:[354,-186,92], order:[904,-82,109]
   },
   calibration:[455,-277,2],
   calibrationSize:[104,86]
  },
  module: {
   wavelengthNm:532, distanceMm:360,
   beamX:730, exitY:-80, beamZ:124,
   laserY:-195, laserLength:90,
   housing: {size:[760,660,46], center:[600,20,29]},
   sourceFace: {size:[240,72], center:[426,216,54]},
   meterFace: {size:[240,168], center:[426,64,54]},
   controls: {
    frequency:[365,-104,60], amplitude:[487,-104,60],
    laser:[347,-231,57], rf:[426,-231,57], order:[505,-231,57]
   },
   calibration:[730,-274,62.2],
   calibrationSize:[200,28]
  }
 }
});
export const layoutFor = variant => G.layouts[variant];
export const FRONT = freeze({horizontal:12, vertical:53, zoom:.82, target:[600,50,45]});

// Signed edge-to-edge distances, rather than guessed clearances. Dial rings
// have a 38 mm radius; buttons have a 9 mm radius. Feet clear the base by 6 mm.
export function mechanicalClearance(variant) {
 const L=layoutFor(variant), c=Object.entries(L.controls);
 let between=Infinity;
 for(let i=0;i<c.length;i++) for(let j=i+1;j<c.length;j++) {
  const r=id=>['frequency','amplitude'].includes(id)?38:G.button.radius;
  between=Math.min(between,Math.hypot(c[i][1][0]-c[j][1][0],c[i][1][1]-c[j][1][1])-r(c[i][0])-r(c[j][0]));
 }
 let rim=Infinity;
 for(const [id,p] of c) {
  const body=L.housing??(id==='order'?L.receiver:L.source);
  const r=['frequency','amplitude'].includes(id)?38:G.button.radius;
  for(let k=0;k<2;k++) rim=Math.min(rim,body.size[k]/2-Math.abs(p[k]-body.center[k])-r);
 }
 return {betweenControlsMm:between,controlToRimMm:rim,
  opticalPathMm:L.distanceMm, sensorWidthMm:G.sensor.pixels*G.sensor.pitchMm,
  firstOrderWorstMarginMm:G.sensor.halfWidthMm-.35-3.5*G.sensor.sigmaMm
   -L.distanceMm*Math.tan(Math.asin(L.wavelengthNm*1e-9*G.frequency.max*1e6/3300))};
}

// Continuous, full-travel envelopes, not a set of sampled safe poses.
// Both encoder travels exceed one revolution, so every azimuth is reached.
export function controlSweep(variant,id) {
 const p=layoutFor(variant).controls[id];
 if(!p) throw Error('Unknown mechanical control');
 const rotary=['frequency','amplitude'].includes(id),s=rotary?G.knob:G.button;
 const radius=rotary?Math.hypot(s.radius+s.ridgeHalfRadial,s.ridgeHalfTangential):s.radius;
 const zMin=-s.height/2-(rotary?0:s.travelMm),zMax=rotary?s.topZ:s.height/2;
 const settings=rotary?G[id]:null;
 return {id,kind:rotary?'rotation':'translation',center:[...p],radius,
  min:[p[0]-radius,p[1]-radius,p[2]+zMin],
  max:[p[0]+radius,p[1]+radius,p[2]+zMax],
  travel:rotary?{turns:[0,(settings.max-settings.min)/settings.pitch]}
   :{downMm:[0,s.travelMm]},
  mount:{...s.mount,center:[p[0],p[1],p[2]+s.mount.z]}};
}

// Signed minimum separating translation for axis-aligned envelopes.
// Positive = overlap depth, negative = a separating clearance. For nested
// boxes this still measures escape distance, not just intersection width.
export function signedBoxOverlap(a,b) {
 return Math.min(...[0,1,2].flatMap(k=>[a.max[k]-b.min[k],b.max[k]-a.min[k]]));
}
