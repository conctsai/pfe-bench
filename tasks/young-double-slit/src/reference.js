import {referenceTools} from '../shared/bench-metrology.js';
import {G, sourceView, slitView, screenView, fringeView, consoleView} from './geometry.js';

export function createPolicy(state, renderer, view, read) {
 const {camera,summary,note,turnTo,front}=referenceTools(state,renderer,view);
 // Only native panel readings. Never inspect specimen, optical image arrays,
 // unrounded poses or a predicted fringe period. State is used for views only.
 const display=()=>{const r=read();return {power:r.power,wavelengthNm:r.wavelengthNm,
  distanceMM:r.distanceMM,slitOffsetMM:r.slitOffsetMM,screenYawDeg:r.screenYawDeg,foilYawDeg:r.foilYawDeg,
  probeMM:r.probeMM,counts:r.counts};};
 const set=(id,value,field,pitch)=>turnTo(id,value,()=>display()[field],pitch);
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  if(view().zoom<pose.zoom-.001)yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* actions() {
  note('overview','Young\'s Double Slit Experiment: Maintaining the initial screen deviation angle, measuring the slit spacing based on the observed fringe positions and geometric calibration.',false);
  yield* photo('source','Reading the wavelength label of the laser; do not look directly at the light outlet.',sourceView(state));
  const wavelengthNm=display().wavelengthNm;
  yield front();
  if(!display().power)yield camera.hit('power','press');
  yield* photo('slit','Reading SLIT X and fixed MASK AZIMUTH; the optical axis origin and the test piece normal reference are marked separately.',slitView(state));
  const {slitOffsetMM,foilYawDeg}=display();
  yield front();
  // Public, specimen-independent rail setting. This is still a single-L span.
  yield* set('distance',state.variant==='bench'?800:550,'distanceMM',G.distance.pitch);
  yield* photo('screen','Tilt screen contact probe: X is the screen surface tangential coordinate, L and YAW are located in the bottom row of the instrument.',screenView(state));
  const {distanceMM,screenYawDeg}=display();
  const calibrated={wavelengthNm,distanceMM,slitOffsetMM,screenYawDeg,foilYawDeg};
  summary.readings.push({kind:'geometry',...calibrated});
  yield front();
  yield* photo('calibration','Control Box Nameplate and Light Path Calibration: Given wavelength, axial length L, and screen normal zero position',consoleView(state));
  yield front();
  yield* photo('fringes','Inspect the fringes at their physical scale, the contact sampling head, and the millimeter ruler. Camera zoom leaves the screen tilt fixed.',fringeView(state));
  yield front();
  yield* photo('scan','Step the X SCAN control from −6 to +6 mm. Record the encoder reading and integer intensity at each position.',screenView(state));
  yield* set('probe',-6,'probeMM',G.probe.pitch);
  const samples=[];
  for(let i=0;i<=150;i++) {
   const r=display();samples.push({x:r.probeMM,I:r.counts});
   if(i<150)yield camera.hit('probe','turn',.08/G.probe.pitch);
  }
  const peaks=[];
  for(let i=1;i<samples.length-1;i++) {
   const a=samples[i-1],b=samples[i],c=samples[i+1];
   if(b.I>80 && b.I>a.I && b.I>=c.I) {
    const dx=.5*(a.I-c.I)/(a.I-2*b.I+c.I)*(c.x-a.x)/2;
    peaks.push(b.x+dx);
   }
  }
  if(peaks.length<4)throw Error('Insufficient resolved fringes in native photometer readings');
  const first=Math.round(peaks[0]*100)/100,last=Math.round(peaks.at(-1)*100)/100;
  yield* set('probe',first,'probeMM',G.probe.pitch);
  const left=display();
  yield* photo('left','Left bright fringe at X = '+left.probeMM.toFixed(2)+' mm, I = '+left.counts,screenView(state));
  yield* set('probe',last,'probeMM',G.probe.pitch);
  const right=display(), intervals=peaks.length-1;
  yield* photo('right','Right bright fringe at X = '+right.probeMM.toFixed(2)+' mm, I = '+right.counts+', spanning '+intervals+' bright-fringe intervals.',screenView(state));
  // Arithmetic only from visible calibration and encoder readings. The
  // tangent component of (outgoing - incoming) wavevector is evaluated in
  // the MATERIAL foil plane, not assumed to be along bench X. Its constant
  // incident term cancels in the measured interval difference.
  const psi=screenYawDeg*Math.PI/180,chi=foilYawDeg*Math.PI/180;
  const tau=u=>{
   const x=u*Math.cos(psi)-slitOffsetMM,q=distanceMM+u*Math.sin(psi);
   return (x*Math.cos(chi)+q*Math.sin(chi))/Math.hypot(x,q)-Math.sin(chi);
  };
  const angularSpan=tau(right.probeMM)-tau(left.probeMM);
  const spacing=intervals*wavelengthNm*1e-6/angularSpan;
  summary.readings.push({kind:'scan',samples},{kind:'endpoints',left,right,intervals,angularSpan});
  note('result','The original reading on the screen has been recorded; maintain this screen distance and submit the measurement results based on the calibrated geometry.',true,6);
  yield {action:'answer',spacing};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
