import {boreMeterView,masterContactView,apertureContactView,apertureReverseView,masterPlateView,mountView,boreSpecificationView,carrierScaleView,receiverDriveView} from './aperture-render.js';

// Only native counter, dial, position and certificate observations enter this
// policy. No bracket datum, bore profile, hidden diameter or raw encoder total.
export function* measureAperture({camera,front,acquire,photo,summary}) {
 const read=()=>{
  const r=acquire('metrology');
  return {...r,rawMm:Number((.5*r.revolutions+.01*r.fineDivision).toFixed(2))};
 };
 let current;
 function* at(control,field,position,pitch) {
  yield camera.hit('bore','turn',-20);
  const p=read()[field];
  yield camera.hit(control,'turn',(position-p)/pitch);
  yield camera.hit('bore','turn',20);
  return current=read();
 }
 const caption=r=>`${r.revolutions} REV, pointer at division ${r.fineDivision}. ${r.station}, CROSS ${r.crossMm.toFixed(2)} mm, PROBE ${r.probeMm.toFixed(2)} mm.`;
 yield* photo('comparator-specification','Comparator Nameplate: Independent dimensions standard for spherical probes and rods.',boreSpecificationView());
 yield front();yield* photo('master-certificate','Benchmark Ring Calibration Certificate: Diameter of cylindrical holes, uncertainty, and calibration temperature.',masterPlateView());
 const certificate=acquire('masterCertificate');
 yield front();yield camera.hit('bore','turn',-20);yield camera.hit('probe','turn',20);yield camera.hit('bore','turn',20);
 yield* photo('master-start','Rotary counting of the comparator, circumferential pointer, and initial lateral position.',boreMeterView());
 current=read();if(current.probeMm<9.99)throw Error('Master probe did not enter');
 summary.centerSamples=[current];
 let best=current,direction=-1;
 let next=yield* at('cross','crossMm',best.crossMm-.25,.25);summary.centerSamples.push(next);
 if(next.rawMm<best.rawMm) {direction=1;next=yield* at('cross','crossMm',best.crossMm+.25,.25);summary.centerSamples.push(next);}
 for(let k=0;k<12;k++) {
  if(next.rawMm<best.rawMm||Math.abs(next.crossMm-best.crossMm)<.009)break;
  best=next;
  next=yield* at('cross','crossMm',best.crossMm+direction*.25,.25);summary.centerSamples.push(next);
 }
 // A broad symmetric three-point refinement resolves the centre more
 // accurately than choosing an arbitrary point on a 0.01 mm quantized plateau.
 const centre=best,left=yield* at('cross','crossMm',centre.crossMm-.5,.25),right=yield* at('cross','crossMm',centre.crossMm+.5,.25);
 summary.centerSamples.push(left,right);
 const curvature=left.rawMm-2*centre.rawMm+right.rawMm;
 const delta=curvature<0?Math.max(-.25,Math.min(.25,.25*(left.rawMm-right.rawMm)/curvature)):0;
 current=yield* at('cross','crossMm',centre.crossMm+delta,.25);
 let master;
 yield* photo('master-reading',()=>{master=read();return 'Actual scale near the maximum opening of the reference ring:'+caption(master);},boreMeterView());
 yield front();yield* photo('master-contact','Lateral adjustment of the reference ring contact; two spherical probes close to the ends of the diameter.',masterContactView());
 yield front();yield camera.hit('bore','turn',-20);yield camera.hit('probe','turn',-20);
 yield camera.hit('collar','turn',-2);yield camera.hit('carrier','turn',7);yield camera.hit('traverse','turn',6.5);
 yield camera.hit('probe','turn',20);yield camera.hit('bore','turn',20);
 yield* photo('aperture-depth-start','Initial probe depth, rotation count, and circumferential indication at the maintenance end of the orifice plate.',boreMeterView());
 current=read();best=current;summary.depthSamples=[current];
 // Static depth scan brackets the lowest contact indication. This is a robust
 // public method, not a required history; a correct geometric correction is legal.
 for(let k=0;k<8;k++) {
  const candidate=yield* at('probe','probeMm',current.probeMm-.5,2);summary.depthSamples.push(candidate);
  if(candidate.clutch&&candidate.rawMm<best.rawMm)best=candidate;
  else if(candidate.rawMm>best.rawMm+.015)break;
 }
 const coarse=best;
 for(const p of [coarse.probeMm-.1,coarse.probeMm+.1]) {
  const candidate=yield* at('probe','probeMm',p,2);summary.depthSamples.push(candidate);
  if(candidate.clutch&&candidate.rawMm<best.rawMm)best=candidate;
 }
 current=yield* at('probe','probeMm',best.probeMm,2);
 let sample;
 yield* photo('aperture-reading',()=>{sample=read();return 'Minimum contact indication scale at the orifice:'+caption(sample);},boreMeterView());
 yield front();yield* photo('aperture-contact','The spherical probe lies near the narrow section of the orifice. The downstream face has a visible relief chamfer.',apertureContactView());
 yield front();yield* photo('aperture-reverse','Observing the same circular cutting edge and spherical probe from the upstream side; the hole plate has not been replaced.',apertureReverseView());
 const diameterMm=Number((certificate.masterMm+sample.rawMm-master.rawMm).toFixed(2));
 if(!(diameterMm>3&&diameterMm<6))throw Error('Invalid bore metrology');
 summary.aperture={masterMm:certificate.masterMm,masterRawMm:master.rawMm,apertureRawMm:sample.rawMm,diameterMm,
  masterCounter:[master.revolutions,master.fineDivision],apertureCounter:[sample.revolutions,sample.fineDivision],crossMm:master.crossMm,probeMm:sample.probeMm};
 yield front();yield camera.hit('bore','turn',-20);yield camera.hit('probe','turn',-20);
 yield camera.hit('carrier','turn',-7);yield camera.hit('collar','turn',2);
 yield* photo('sealed-status','Comparator Status Screen: Probe removed, hole opening slide seat returned, sealing collet pressed in.',boreMeterView());
 const seated=read();if(!seated.sealed||seated.probeMm!==0)throw Error('Aperture not seated / probe not retracted');
 yield front();yield* photo('sealed-mount','The orifice plate returns to its original position and is pressed tightly; the measuring head has been retracted, and the upstream gate is closed.',mountView());
 yield front();yield* photo('carrier-scale','Inspection of the millimeter scale on the sliding seat and the working end pointer.',carrierScaleView());
 yield front();yield* photo('receiver-drive','Water wheel handle plate: 25 mm / rev; parking position not adjusted yet.',receiverDriveView());
 yield front();return diameterMm;
}
