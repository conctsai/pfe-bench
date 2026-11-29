import {referenceTools} from '../shared/bench-metrology.js';
import {B,braggViews} from './bragg-geometry.js';

// Three-point interpolation of *measured* optical powers, used only to make
// subsequent manual-equivalent fine knob settings. No optical model imported.
function vertex(rows,key){
 const x=rows.map(r=>r.encoderDeg),y=rows.map(r=>r[key]);let A=0,C=0;
 for(let i=0;i<3;i++){
  const j=(i+1)%3,k=(i+2)%3,den=(x[i]-x[j])*(x[i]-x[k]);
  A+=y[i]/den;C-=y[i]*(x[j]+x[k])/den;
 }
 const v=A<0?-C/(2*A):x[1];return Math.max(x[0],Math.min(x[2],v));
}
export function createBraggPolicy(state,renderer,view,readDisplay){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 // Only raw LCD readings, lamp states and the laser's wavelength marking.
 const read=()=>{
  const d=readDisplay();return {frequencyMHz:d.frequencyMHz,setPowerW:d.setPowerW,rfPowerW:d.rfPowerW,
   angleSetDeg:d.angleSetDeg,encoderDeg:d.encoderDeg,leftMw:d.leftMw,zeroMw:d.zeroMw,rightMw:d.rightMw,
   wavelengthNm:d.wavelengthNm,laser:d.laser,rf:d.rf};
 };
 const frequency=f=>turnTo('frequency',f,()=>read().frequencyMHz,B.frequency.pitch);
 const power=p=>turnTo('amplitude',p,()=>read().setPowerW,B.amplitude.pitch);
 function* angle(degrees){
  const q=Math.round(degrees*1e4)/1e4,d=read();
  yield* turnTo('angle',q,()=>read().angleSetDeg,B.angle.pitch);
  yield wait(Math.ceil((Math.abs(q-d.encoderDeg)/B.drive.rateDegS+1.8)*100)/100);
 }
 function* photo(name,caption,pose){yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 let baseline;function observe(kind){const d=read();d.rawLeftMw=d.leftMw;d.rawRightMw=d.rightMw;if(baseline)for(const key of ['leftMw','rightMw']){const [a,b]=baseline;const slope=(b[key]-a[key])/(b.encoderDeg-a.encoderDeg);d[key]-=a[key]+slope*(d.encoderDeg-a.encoderDeg);}if(Math.abs(d.angleSetDeg-d.encoderDeg)>.0001)throw Error('Encoder has not settled');summary.readings.push({kind,...d});return d;}
 function* refine(coarse,key,name){
  yield front();const local=[];
  for(let j=-3;j<=3;j++){yield* angle(coarse.encoderDeg+j*.01);local.push(observe(name+'-fine'));}
  let best=0;for(let i=1;i<local.length;i++)if(local[i][key]>local[best][key])best=i;
  if(best===0||best===local.length-1)throw Error('Angular maximum not bracketed '+JSON.stringify({coarse,key,local,baseline}));
  const q=vertex(local.slice(best-1,best+2),key),fine=[];
  for(const dq of [-.004,0,.004]){yield* angle(q+dq);fine.push(observe(name+'-bracket'));}
  yield* angle(vertex(fine,key));const peak=observe(name+'-maximum');
  yield* photo(name,`At f = ${peak.frequencyMHz.toFixed(2)} MHz, fine-tune the stage to maximize channel ${key==='rightMw'?'3':'1'} power. Read θ = ${peak.encoderDeg.toFixed(4)}° and P = ${peak[key].toFixed(4)} mW.`,braggViews.meter());
  return peak;
 }
 function* actions(){
  note('bragg-overview','Measure the speed of sound in the crystal.',false,3);
  yield* photo('bragg-calibration','Read the 632.8 nm wavelength marked on the source.',{target:[600,-278,170],zoom:5,vertical:70,horizontal:0});
  yield front();
  if(read().rf){yield camera.hit('rf','press');yield wait(1.8);}
  if(read().laser)yield camera.hit('laser','press');
  yield* frequency(90);yield* power(.64);yield* angle(0);
  yield camera.hit('laser','press');
  yield wait(1.8);const zero=observe('rf-off-baseline');
  yield* photo('bragg-baseline',`With RF off, the optical power on channel 2 is ${zero.zeroMw.toFixed(4)} mW.`,braggViews.meter());
  yield front();const dark=[];for(const a of [-.8,.8]){yield* angle(a);dark.push(observe('rf-off-angular-background'));}baseline=dark;summary.opticalBackground=dark;yield* angle(0);yield camera.hit('rf','press');yield wait(1.8);observe('unmatched');
  yield* photo('bragg-drive','Set RF to 90.00 MHz and 0.64 W.',braggViews.source());
  yield front();const coarse=[];
  for(let i=0;i<=32;i++){
   yield* angle(-.8+i*.05);const d=observe('coarse-scan');coarse.push(d);
   if(i===0){yield* photo('bragg-scan','Scan the angle point by point. After settling, record optical power on all three channels.',braggViews.meter());yield front();}
  }
  const maximum=key=>coarse.reduce((a,b)=>b[key]>a[key]?b:a);
  const negative=yield* refine(maximum('rightMw'),'rightMw','bragg-negative-peak');
  const positive=yield* refine(maximum('leftMw'),'leftMw','bragg-positive-peak');
  const airDeg=(positive.encoderDeg-negative.encoderDeg)/2,air=airDeg*Math.PI/180;
  // Combining Bragg and Snell gives the external-angle expression; no
  // removed refractive-index inscription is required to determine the speed.
  const period=positive.wavelengthNm*1e-9/(2*Math.sin(air));
  const speed=positive.frequencyMHz*1e6*period;
  note('bragg-result',`Half the separation of the two peaks, α = ${airDeg.toFixed(4)}°, cancels the mounting offset. The Bragg and refraction relations give Λ = λ₀/(2 sin α) ≈ ${(period*1e6).toFixed(2)} μm and v = fΛ = ${speed.toFixed(0)} m/s.`,true,5);
  yield {action:'answer',speed};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
