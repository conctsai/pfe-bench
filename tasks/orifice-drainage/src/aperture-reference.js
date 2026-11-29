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
 const caption=r=>`${r.revolutions} REV，指针第 ${r.fineDivision} 格；${r.station}，CROSS ${r.crossMm.toFixed(2)} mm，PROBE ${r.probeMm.toFixed(2)} mm。`;
 yield* photo('comparator-specification','比较仪铭牌：球形测头与细杆的独立尺寸标准。',boreSpecificationView());
 yield front();yield* photo('master-certificate','基准环校准证书：圆柱孔的直径、不确定度和校准温度。',masterPlateView());
 const certificate=acquire('masterCertificate');
 yield front();yield camera.hit('bore','turn',-20);yield camera.hit('probe','turn',20);yield camera.hit('bore','turn',20);
 yield* photo('master-start','比较仪的回转计数、圆周指针与初始横向位置。',boreMeterView());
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
 yield* photo('master-reading',()=>{master=read();return '基准环最大张开附近的实刻度：'+caption(master);},boreMeterView());
 yield front();yield* photo('master-contact','横向调整后的基准环接触；两颗球形测头接近直径两端。',masterContactView());
 yield front();yield camera.hit('bore','turn',-20);yield camera.hit('probe','turn',-20);
 yield camera.hit('collar','turn',-2);yield camera.hit('carrier','turn',7);yield camera.hit('traverse','turn',6.5);
 yield camera.hit('probe','turn',20);yield camera.hit('bore','turn',20);
 yield* photo('aperture-depth-start','孔口片检修端的初始探头深度、回转计数与圆周示值。',boreMeterView());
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
 yield* photo('aperture-reading',()=>{sample=read();return '孔口最小接触示值处的实刻度：'+caption(sample);},boreMeterView());
 yield front();yield* photo('aperture-contact','球形测头位于圆孔的窄截面附近；下游孔面有明显退刀斜面。',apertureContactView());
 yield front();yield* photo('aperture-reverse','从上游一侧观察同一圆形刃口和球形测头；孔口片未更换。',apertureReverseView());
 const diameterMm=Number((certificate.masterMm+sample.rawMm-master.rawMm).toFixed(2));
 if(!(diameterMm>3&&diameterMm<6))throw Error('Invalid bore metrology');
 summary.aperture={masterMm:certificate.masterMm,masterRawMm:master.rawMm,apertureRawMm:sample.rawMm,diameterMm,
  masterCounter:[master.revolutions,master.fineDivision],apertureCounter:[sample.revolutions,sample.fineDivision],crossMm:master.crossMm,probeMm:sample.probeMm};
 yield front();yield camera.hit('bore','turn',-20);yield camera.hit('probe','turn',-20);
 yield camera.hit('carrier','turn',-7);yield camera.hit('collar','turn',2);
 yield* photo('sealed-status','比较仪状态屏：测头退出，孔口滑座返回，密封夹头压紧。',boreMeterView());
 const seated=read();if(!seated.sealed||seated.probeMm!==0)throw Error('Aperture not seated / probe not retracted');
 yield front();yield* photo('sealed-mount','孔口片返回原工作座并压紧；测头已退离，上游闸板关闭。',mountView());
 yield front();yield* photo('carrier-scale','检修滑座的毫米刻度与工作端指针。',carrierScaleView());
 yield front();yield* photo('receiver-drive','接水车手轮铭牌：25 mm / rev；车位尚未调整。',receiverDriveView());
 yield front();return diameterMm;
}
