import {referenceTools} from '../shared/bench-metrology.js';
import {G} from './geometry.js';
import {specimenView, dimensionView, sourceView, receiverView, constantsView, cuffView, thicknessMicrometerView} from './render.js';
import {readThicknessImage} from './thickness-image-reading.js';

export function createPolicy(state, renderer, view, readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // All numerical observations below are exactly the quantized instrument displays.
 // state is used by referenceTools for chapter indexing, and by views for the form.
 const read=()=>readDisplay();
 const mechanicalH=state.thicknessReadout==='micrometer';let hPixels=null;
 const setFrequency=(f,id='coarse')=>turnTo(id,Math.round(f*10)/10,
  ()=>read().frequencyHz,id==='fine'?G.frequency.finePitch:G.frequency.coarsePitch);
 function* photo(name,caption,pose) {
  note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* sample(f,id='coarse') {
  yield* setFrequency(f,id);
  yield wait(3);
  const r=read();
  if(!r.power || r.measuring || r.overload || !Number.isFinite(r.amplitudeUM))
   throw Error('Need an unclamped beam and an in-range pickup');
  const point={frequencyHz:r.frequencyHz,amplitudeUM:r.amplitudeUM};
  summary.readings.push(point);
  return point;
 }
 function* scan(lo,hi,step,id) {
  yield* setFrequency(lo); // Large return uses the coarse shaft, not the fine shaft.
  let best=null;
  for(let i=0;i<=Math.round((hi-lo)/step);i++) {
   const m=yield* sample(lo+i*step,id);
   if(!best || m.amplitudeUM>best.amplitudeUM) best=m;
  }
  return best;
 }
 function* actions() {
  note('overview','Free Beam Bend Resonance: First measure the geometric dimensions and mass, then determine the dynamic Young\'s modulus using the amplitude peak.',false);
  // Look down before focusing the rear plaque; do not focus through the beam.
  yield {action:'look',horizontal:-12,vertical:31};
  yield* photo('constants','Inspect the flexible suspension, free ends, and noncontact drive and pickup specifications on the nameplate. The guide gives the free-beam characteristic roots, node positions, and inversion formula.',constantsView());
  yield front();
  yield* photo('specimen','Inspect the rectangular specimen, suspension threads, air-gap acoustic drive, and noncontact pickup.',specimenView(state));
  yield front();
  if(!read().power) yield camera.hit('power','press');
  if(!read().measuring) yield camera.hit('measure','press');
  for(const id of ['length','width','thickness']) yield camera.hit(id,'turn',-20);
  const observed=read();
  // In the opt-in branch the digital h property is never selected or consulted.
  const d=mechanicalH?{lengthMM:observed.lengthMM,widthMM:observed.widthMM,contact:observed.contact}:observed;
  if(!Object.values(d.contact).every(Boolean)) throw Error('Dimension jaws did not reach contact');
  if(mechanicalH) {
   yield front();
   const pose=thicknessMicrometerView({variant:state.variant},d);
   yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,8);
   note('thickness-micrometer','With the anvils touching the specimen, read thickness h from the 0.5 mm sleeve marks and 50 thimble divisions of 0.01 mm each.');
   yield {action:'look',zoom:pose.zoom/8};
   hPixels=readThicknessImage(renderer.captureNativePixels());
   d.thicknessMM=hPixels.reading_mm;
   summary.readings.push({kind:'h-native-pixels',...hPixels});
   summary.chapters.at(-1).caption=`For h, the sleeve reads ${hPixels.sleeve_mm.toFixed(1)} mm and the thimble reads ${hPixels.thimble_divisions.toFixed(2)} divisions, giving ${hPixels.reading_mm.toFixed(2)} mm. Each 0.01 mm division spans about ${hPixels.pixels_per_division.toFixed(2)} pixels, giving a conservative reading bound of ±${hPixels.thickness_error_bound_mm.toFixed(4)} mm.`;
   yield front();
   yield* photo('thickness-contact','The screw of the mechanical h head drives the upper contact. The lower anvil sits in a retaining guide. Both anvils now hold the stationary beam and the h service interlock is released.',
    {target:[pose.target[0],pose.target[1]+6,pose.target[2]-16],horizontal:14,vertical:40,zoom:6});
   yield front();
  }
  summary.readings.push({lengthMM:d.lengthMM,widthMM:d.widthMM,thicknessMM:d.thicknessMM});
  yield* photo('dimensions',mechanicalH?
   `Contact is confirmed. The digital readings give length ${d.lengthMM.toFixed(1)} mm and width ${d.widthMM.toFixed(2)} mm. Read h separately on the mechanical thimble.`:
   `Contact indicator lighting: length of ${d.lengthMM.toFixed(1)} mm, width of ${d.widthMM.toFixed(2)} mm, thickness of ${d.thicknessMM.toFixed(2)} mm.`,dimensionView(state));
  yield front();
  const locks=read().supportLocks;
  if(locks.left||locks.right) {
   summary.readings.push({supportLocks:{...locks}});
   for(const side of ['left','right']) if(read().supportLocks[side]) yield camera.hit(side+'Lock','press');
   summary.readings.push({supportLocks:{...read().supportLocks}});
   yield* photo('cuffs','Both clamps are released. The near handle reads OPEN and the upper and lower rollers have each retracted 4 mm. The threads support the beam. The h contacts must hold it stationary before the handles can change position.',cuffView(state));
   yield front();
  }
  for(const [id,fraction] of [['left',.2241575],['right',.7758425]]) {
   const target=Math.round(fraction*d.lengthMM*10)/10;
   yield* turnTo(id,target,()=>read()[id+'MM'],G.support.pitch);
  }
  yield* turnTo('gap',1,()=>read().gapMM,G.gap.pitch);
  yield* photo('supports','According to the operating instructions, move two suspension wires to positions 0.22416L and 0.77584L from the left end. The two sliding frames have limit positions, and they should not collide with each other.',specimenView(state));
  yield front();
  yield camera.hit('measure','press');
  yield wait(3);
  const mass=read();
  if(!mass.massStable) throw Error('Wait for the load cells to settle');
  summary.readings.push({massG:mass.massG,leftMM:mass.leftMM,rightMM:mass.rightMM});
  yield* photo('mass',`Release all claws and read the mass of ${mass.massG.toFixed(2)} g in the flexible wire weighing channel.`,dimensionView(state));
  yield front();
  if(read().excitation!=='centre') yield camera.hit('excitation','press');
  yield* turnTo('drive',1,()=>read().drive,G.drive.pitch);
  yield* photo('sweep','Select sound excitation to suppress the second bending mode; sweep through points one by one, with a wait of 3 seconds at each point, and only compare the screen amplitude.',sourceView(state));
  yield front();
  const coarse=yield* scan(70,450,10,'coarse');
  const refined=yield* scan(coarse.frequencyHz-10,coarse.frequencyHz+10,1,'fine');
  const peak=yield* scan(refined.frequencyHz-1,refined.frequencyHz+1,.2,'fine');
  yield* sample(peak.frequencyHz);
  yield* photo('fine',`After fine-tuning, the peak frequency reached ${peak.frequencyHz.toFixed(1)} Hz, and the peak vibration displacement was ${peak.amplitudeUM.toFixed(3)} μm; the deformation of the beam did not cause visual magnification.`,receiverView(state));
  yield front();
  if(hPixels) {
   const dm=G.massResolutionG/2/mass.massG,dL=G.jaws.length.resolution/2/d.lengthMM,
    db=G.jaws.width.resolution/2/d.widthMM,dh=hPixels.thickness_error_bound_mm/d.thicknessMM,
    df=(.2/2+G.frequency.resolution/2)/peak.frequencyHz;
   const high=(1+dm)*(1+dL)**3*(1+df)**2/((1-db)*(1-dh)**3);
   const low=(1-dm)*(1-dL)**3*(1-df)**2/((1+db)*(1+dh)**3);
   const bound=Math.max(high-1,1-low);
   summary.readings.push({kind:'public-readout-error-bound',thickness_mm:d.thicknessMM,
    pixels_per_division:hPixels.pixels_per_division,thickness_error_bound_mm:hPixels.thickness_error_bound_mm,
    modulus_relative_readout_bound:bound,original_relative_criterion:G.modulusTolerance,
    scope:'Readout quantization, fine-scan spacing and native scale localization; unchanged mechanical-model approximations excluded'});
   if(!(bound<G.modulusTolerance)) throw Error('Observed micrometer image cannot support the original modulus criterion');
  }
  const L=d.lengthMM*1e-3,b=d.widthMM*1e-3,h=d.thicknessMM*1e-3,m=mass.massG*1e-3;
  const modulus=48*Math.PI**2*m*L**3*peak.frequencyHz**2
   /(4.730040744862704**4*b*h**3)/1e9;
  note('result',`Based on the first-order root of the free beam of 4.73004 and the measured dimensions, mass, and frequency, the dynamic Young's modulus is approximately ${modulus.toFixed(2)} GPa.`,true,6);
  yield {action:'answer',modulus};
 }
 const iterator=actions();
 return {next:()=>iterator.next().value??null};
}
