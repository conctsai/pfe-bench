import {referenceTools} from '../shared/bench-metrology.js';
import {G,form,gaugeSeat,meterView,ringView,plateView,gaugeView,gaugePlateView,carrierView} from './geometry.js';
import {thinWirePair} from './optical-reading.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const read=()=>{
  const r=readDisplay();
  if(r.overload||!Number.isFinite(r.forceMN))throw Error('Force meter exceeding the range');
  return {forceMN:r.forceMN,stageMm:r.stageMm,gaugeMm:r.gaugeMm,carrierState:r.carrierState,gaugeHigh:r.gaugeHigh};
 };
 const setStage=d=>turnTo('stage',d,()=>read().stageMm,G.stagePitch);
 const round=x=>Math.round(x*1000)/1000;
 function* setGauge(x) {
  x=round(x);
  const fine=Math.abs(x-read().gaugeMm)<.9;
  yield* turnTo(fine?'gaugeFine':'gaugeCoarse',x,()=>read().gaugeMm,fine?G.gauge.finePitch:G.gauge.coarsePitch);
 }
 function* photo(name,caption,pose=meterView(state)) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 const move=(right,down,lift)=>({action:'move',right,down,lift,frame:'world'});
 function* carry(to) {
  const from=to==='gauge'?'force':'gauge';
  yield front();
  yield* photo(to==='gauge'?'Remove the dry ring':'Retrieving the Carrier','C1 Carrier is handled with a top grip; the thin ring is not subjected to clamping pressure.',carrierView(state,from));
  yield camera.hit('carrier','pick');yield move(0,0,4);yield move(0,-24,0);
  yield front();
  // This handling pitch is engraved on the gauge certificate. It is NOT a ring dimension.
  let remaining=(to==='gauge'?-1:1)*(form(state).ring[0]-gaugeSeat(state)[0]);
  while(Math.abs(remaining)>1e-6) {
   const step=Math.max(-250,Math.min(250,remaining));yield move(step,0,0);remaining-=step;
  }
  yield move(0,24,0);yield {action:'release'};
  if(read().carrierState!==(to==='gauge'?'OPTICAL SEAT':'FORCE SEAT'))throw Error('The carrier frame has not been seated yet.');
  yield front();
  yield* photo(to==='gauge'?'Dry ring on the seat':'Recycle',to==='gauge'?
   'The same thin ring is located in the dry optical mount; the lower objective lens maintains a gap with the thread.':'C1 has returned to the force measuring fork station; the ring, suspension wire, and original solution tank are aligned again.',carrierView(state,to));
 }
 function* findWire(start) {
  if(read().gaugeHigh)yield camera.hit('objective','press');
  for(let q=start;q<=G.gauge.max;q+=6) {
   yield* setGauge(q);
   const image=renderer.opticalPixels(),edges=thinWirePair(image,G.gauge.lowField);
   if(!edges)continue;
   const centre=read().gaugeMm+((edges[0]+edges[1])/2-image.width/2)*G.gauge.lowField/image.width;
   yield* setGauge(centre);yield camera.hit('objective','press');
   if(!thinWirePair(renderer.opticalPixels(),G.gauge.highField))throw Error('High-power field of view unovershadowed ring filament');
   return;
  }
  throw Error('No fine ring contour was found in the optical field of view.');
 }
 function* edge(index,name,caption) {
  // Pixel locations are from the actual LCD optical image, not analytic hidden edges.
  const image=renderer.opticalPixels(),pair=thinWirePair(image,G.gauge.highField);
  if(!pair)throw Error('Lack of readable thread edges');
  yield* setGauge(read().gaugeMm+(pair[index]-image.width/2)*G.gauge.highField/image.width);
  const x=read().gaugeMm;
  summary.readings.push({kind:name,Xmm:x});
  yield* photo(name,`${caption}. The encoder reads X = ${x.toFixed(3)} mm.`,gaugeView(state));
  return x;
 }
 function* actions() {
  note('Overview','Ring puller and non-contact optical measuring tool; C1 is the only ring carrier used in this experiment.',false);
  yield* photo('Stiffness Plate','The force stiffness, density, wettability conditions, and displacement reference are all publicly calibrated constants.',plateView(state));
  yield front();yield* setStage(9);yield wait(1.6);
  // A public overhead look clears the foreground enclosure before focusing the base plate.
  yield {action:'look',horizontal:-10,vertical:46};
  yield* photo('Optical Calibration','The measuring tools indicate the stroke, encoder resolution, two-stage field of view, and the distance between the carrier mounts.',gaugePlateView(state));
  yield* carry('gauge');
  yield front();yield* photo('Measuring Instrument Field of View','On the measuring microscope, the projection and reticle appear on the left. Read the encoder position on the right.',gaugeView(state));
  yield* findWire(0);
  const lo=yield* edge(0,'left outer edge','Mark the outer edge of the left-hand ring wire');
  const li=yield* edge(1,'inner left edge','Marking the inner edge of the left-hand ring wire');
  yield* findWire(li+6);
  const ri=yield* edge(0,'right inner edge','Marking the inner edge of the right-hand ring wire');
  const ro=yield* edge(1,'right outer edge','Marking the outer edge of the right-hand ring wire');
  const Dout=ro-lo,Din=ri-li,Rmm=(Dout+Din)/4,amm=(Dout-Din)/4;
  summary.readings.push({kind:'Dry ring geometry',DoutMm:Dout,DinMm:Din,meanRadiusMm:Rmm,wireDiameterMm:2*amm});
  yield* carry('force');yield wait(1.6);
  yield front();yield camera.hit('tare','press');yield camera.hit('clear','press');
  yield* photo('Tare','Seat the dry ring in air and tare it. The force display reads 0.00 mN.');
  yield front();yield* setStage(-1.2);yield wait(1.4);yield camera.hit('clear','press');
  summary.readings.push({kind:'submerge',...read()});
  yield* photo('Wetting the ring','Raise the liquid bath until the entire ring is wetted.',ringView(state));yield front();
  let peakShot=false,risingShot=false,released=false,peakMN=-Infinity,peakStageMm=null;
  for(let i=0;i<57;i++) {
   const d=Number((-.6+i*.15).toFixed(2));yield* setStage(d);yield wait(1.4);
   const r=read();if(r.forceMN>peakMN){peakMN=r.forceMN;peakStageMm=r.stageMm;}
   summary.readings.push({kind:'scanning',stageMm:r.stageMm,forceMN:r.forceMN});
   if(!risingShot&&r.forceMN>8) {
    risingShot=true;yield* photo('rising branch','After descending point by point, wait and read the original force and position point by point.');yield front();
   }
   if(!peakShot&&peakMN>8&&r.forceMN<peakMN-.12&&r.forceMN>peakMN*.5) {
    peakShot=true;yield* photo('peak region','The force peak has been surpassed, and the meniscus surfaces on both sides are still connected to the liquid tank.',ringView(state));yield front();
   }
   if(peakMN>8&&Math.abs(r.forceMN)<.12&&d>peakStageMm+.15) {
    released=true;yield* photo('Film rupture','The stable liquid bridge disappears; the original ring detaches from the liquid surface.',ringView(state));yield front();break;
   }
  }
  if(!released)throw Error('The force has not returned to zero to confirm film rupture.');
  const measured={...read(),peakMN,peakStageMm};summary.readings.push({kind:'Maximum sample value',...measured});
  yield* photo('reading',`The maximum sampling value is ${measured.peakMN.toFixed(2)} mN, and the liquid tank position is ${measured.peakStageMm.toFixed(2)} mm; the real-time force has returned to zero.`);
  // All numeric reduction inputs are measured native digits/pixels or engraved calibration.
  const R=Rmm/1000,a=amm/1000,k=form(state).stiffness;
  const h=(measured.peakStageMm-measured.peakMN/k)/1000;
  const gamma=Number((measured.peakMN/(4*Math.PI*R)-1000*G.density*G.gravity*(a*h-Math.PI*a*a/4)).toFixed(1));
  note('Result','Apply the thin-ring pressure correction using the dry-ring geometry, measured peak force, and calibrated stiffness. Submit gamma in mN/m.',true,5.5);
  yield {action:'answer',gamma};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
