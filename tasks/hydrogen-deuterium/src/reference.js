import {referenceTools} from '../shared/bench-metrology.js';
import {G,spectrumView,sourceView,calibrationView} from './geometry.js';
import {PLATE,linearize,nominalK,flatFromBlocks,averageFlats,correctedOpticalGate} from './readout.js';
import {calibrateLittrow,calibratedPixel,analyzeNeOrders,opticalRatio,pixelBandwidthRatio} from './calibration.js';

export function createPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,v,key,spec)=>turnTo(id,v,()=>readDisplay()[key],spec.pitch);
 function* gate(l,r) {yield* set('left',l,'left',G.cursor);yield* set('right',r,'right',G.cursor);}
 function* select(source) {
  for(let i=0;readDisplay().source!==source;i++) {
   if(i>=3)throw Error('Source selector did not respond');yield camera.hit('source','press');
  }
 }
 function* expose() {yield camera.hit('acquire','press');yield wait(readDisplay().exposureS+.2);}
 function* photo(name,caption,pose=spectrumView(state)) {
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function reading(label,localOnly=false) {
  const m=readDisplay();
  if(m.status!=='READY'||!m.gate||m.gate.clipped||(!localOnly&&m.overload))
   throw Error('Completed, unclipped measuring gate required');
  const r={label,source:m.frame.source,serial:m.frame.serial,slitUm:m.frame.slitUm,
   exposureS:m.frame.exposureS,baseline:m.baseline,...m.gate};
  summary.readings.push(r);return r;
 }
 function* background(localOnly=false) {
  yield* gate(280,340);yield camera.hit('gate','press');
  const r=reading('illuminated off-line baseline',localOnly);
  // B is a displayed rounded gate mean; its small Jensen bias is budgeted.
  return linearize(r.baseline);
 }
 function* sweep(label,left,right,localOnly=false) {
  // A two-pixel L movement removes exactly two integer ADC codes from Σ.
  // The old endpoint plus that sum difference determines both, without any
  // hidden detector-array access or interpolated 'measurement'.
  yield* gate(left-1,right);let current=reading(label+' cumulative gate',localOnly);
  const samples=[];let p=left-1;
  while(p<=right) {
   samples.push({pixel:p,code:current.leftCount});
   if(p===right)break;
   let next,other;
   if(p+2<=right) {
    yield* set('left',p+2,'left',G.cursor);next=reading(label+' cumulative gate',localOnly);
    other=current.raw-next.raw-current.leftCount;
   } else other=current.raw-current.leftCount;
   if(!Number.isInteger(other)||other<0||other>=65535)throw Error('Invalid sum-difference code');
   samples.push({pixel:p+1,code:other});
   summary.readings.push({label:label+' exact sum-difference code',pixel:p+1,adc:other,
    oldSum:current.raw,newSum:next?.raw??null,oldEndpoint:current.leftCount,
    derivation:next?'difference of displayed sums':'remaining code in displayed two-pixel gate'});
   if(!next)break;
   p+=2;current=next;
  }
  return samples;
 }
 function* continuumBlocks(label,left,right) {
  const start=left-10,end=start+5*Math.ceil((right+10-start+1)/5)-1,blocks=[];
  yield* gate(start-1,end);let previous=reading(label+' cumulative boundary',true);
  for(let l=start;l<=end;l+=5) {
   const r=l+4;yield* set('left',r,'left',G.cursor);
   const next=reading(label+' cumulative boundary',true);
   const sum=previous.raw-next.raw-previous.leftCount+next.leftCount;
   blocks.push({left:l,right:r,n:5,mean:sum/5,before:previous.leftCount,end:next.leftCount});
   summary.readings.push({label:label+' block mean from native sums',left:l,right:r,
    oldSum:previous.raw,newSum:next.raw,before:previous.leftCount,end:next.leftCount,mean:sum/5});
   previous=next;
  }
  return blocks;
 }
 function bounds(rawCentroid) {
  if(rawCentroid===null)throw Error('No calibration line in the displayed gate');
  // The raw log-code centroid is only a coarse locator. The bounded scan
  // covers the complete narrow optical input, not an inferred hidden trace.
  const centre=rawCentroid-nominalK();
  return [Math.round(centre-45),Math.round(centre+45)];
 }
 function* actions() {
  note('Overview','The spectrometer integrates gates within a single frame. The readout uses a calibrated LN converter and cascaded RC front end.',false);
  yield* photo('discharge tube','The Ne standard lamp and the mixed H+D discharge tube share the spectrometer entrance.',sourceView(state));
  yield front();
  yield* photo('Reference Scale','Read the standard wavelengths, cascaded RC specifications, and LN converter scale and factory reference codes.',calibrationView(state));
  yield front();if(!readDisplay().power)yield camera.hit('power','press');
  yield* select('H+D');yield wait(8);yield* expose();
  if(!readDisplay().zoom)yield camera.hit('zoom','press');
  yield* photo('initial spectrum','Raw LN ADC waveform from the initial long exposure with a wide slit. '+(readDisplay().overload?'Actual ADC limit reached.':'The current frame is unclipped.'));
  yield front();yield* set('exposure',1,'exposureS',G.exposure);
  yield* photo('Held frame','Set the exposure to 1.0 s. HOLD and FRAME still refer to the previous acquisition.');
  yield front();yield* expose();
  yield* photo('Wide slit','Acquire a new wide-slit frame with a shorter exposure. The raw LN ADC codes still show overlapping optical lines and RC tails.');
  yield front();yield* select('dark');yield* expose();yield* gate(200,280);
  if(readDisplay().zoom)yield camera.hit('zoom','press');
  yield* photo('dark spectrum','Record the raw LN codes in a 1 s dark exposure with the light blocked. The illumination continuum is absent.');
  const dark1=linearize(reading('1 s dark raw-code mean').mean);
  yield front();yield* select('Ne');yield* set('slit',20,'slitUm',G.slit);
  yield* set('exposure',3,'exposureS',G.exposure);yield* expose();
  const bNe=yield* background(),k=nominalK();
  yield* gate(60,180);if(!readDisplay().zoom)yield camera.hit('zoom','press');
  yield* photo('Standard Line One','Inspect the Ne 653.2882 nm main line and grating satellites. Recover pixel codes from the endpoint and differences of raw gate sums. Use the specified clock for the RC response.');
  const first=reading('first Ne raw group'),[l1,r1]=bounds(first.centroid);
  const s1=yield* sweep('Ne1 native codes',l1,r1);
  const ne1=analyzeNeOrders(s1,bNe,k);
  summary.readings.push({label:'Ne1 measured principal and adjacent-order areas',...ne1});
  yield* gate(Math.round(ne1.minus.centroid)-9,Math.round(ne1.plus.centroid)+9);
  yield* photo('Grating response','Inspect the Ne main line and its optical satellites on both sides in the raw LN ADC trace. These satellites arise from the grating.');
  yield front();yield* gate(880,990);
  yield* photo('Standard Line Two','Use the recovered centroids of the Ne 659.8953 nm line and the other Ne main line to calibrate the Littrow wavelength geometry. Identify the satellites separately.');
  const second=reading('second Ne raw group'),[l2,r2]=bounds(second.centroid);
  const s2=yield* sweep('Ne2 native codes',l2,r2);
  const ne2=analyzeNeOrders(s2,bNe,k);
  const geometryCal=calibrateLittrow(ne1.zero.centroid,ne2.zero.centroid);
  const transferCal={...geometryCal,orders:[ne1,ne2]};
  summary.readings.push({label:'measured Ne grating/wavelength calibration',...transferCal});
  const pixel=nm=>calibratedPixel(nm,geometryCal);
  const left=Math.round(pixel(PLATE.D-.10)),right=Math.round(pixel(PLATE.H+.10));
  const split=Math.floor((pixel(PLATE.D)+pixel(PLATE.H))/2);
  // Independent high-count continuum flats use the existing Ne source.
  // The standard lines may clip elsewhere; every used gate/sample is checked.
  yield front();yield* select('dark');
  yield* set('slit',120,'slitUm',G.slit);yield* set('exposure',5,'exposureS',G.exposure);
  yield* expose();yield* gate(200,280);
  yield* photo('Long exposure dark spectrum','Retain the raw codes from a 5 s dark exposure for subtraction from the continuum flat field at the same exposure.');
  const dark5=linearize(reading('5 s dark raw-code mean').mean);
  yield front();yield* select('Ne');
  const flats=[];
  for(let j=0;j<2;j++) {
   yield* expose();const bFlat=yield* background(true);
   const blocks=yield* continuumBlocks('Ne continuum flat '+(j+1),left,right);
   flats.push(flatFromBlocks(blocks,left,right,dark5,bFlat,k));
   yield* gate(left,right);
   yield* photo('Continuum flat field '+(j+1),'A 120 µm, 5 s Ne continuous spectrum covers the isotope pixels. This gate is GATE CLEAR; the Ne lines in the distance are saturated. The mean values of five pixels at the gate and the boundary have been recorded for a smooth relative response calibration.');
  }
  const flat=averageFlats(flats);
  summary.readings.push({label:'relative response interpolated from observed continuum blocks',pixels:flat});
  yield front();yield* select('H+D');
  yield* set('slit',20,'slitUm',G.slit);yield* set('exposure',1,'exposureS',G.exposure);
  yield* expose();const bHD=yield* background();
  yield* photo('Background','Read the mean off-line code in the new H+D frame. Use the same frame and the independently measured relative response for both isotopes.');
  yield* gate(left-10,right+28);
  yield* photo('Resolve the doublet','At 20 µm and 1.0 s, the mixed-tube spectrum contains main lines and optical satellites. The display shows LN ADC codes before linearization, flat-field correction, or deblending.');
  const samples=yield* sweep('H+D endpoint code',left,right);
  const width=p=>pixelBandwidthRatio(p,geometryCal);
  const D=correctedOpticalGate(samples,flat,left,split,dark1,bHD,k,width);
  const H=correctedOpticalGate(samples,flat,split+1,right,dark1,bHD,k,width);
  summary.readings.push({label:'same-frame main-window areas before grating de-mixing',short:D.area,long:H.area,k});
  yield* gate(left,split);
  const dRaw=reading('D raw log-code gate');
  yield* photo('Deuterium Integral','Deuterium gate '+left+'–'+split+' px, raw LN NET = '+dRaw.net+
   ' counts. This gate also includes a hydrogen optical side line. Recover the line area and separate the contributions using the measured Ne coefficients.');
  yield* gate(split+1,right);
  const hRaw=reading('H raw log-code gate');
  yield* photo('Hydrogen Integral','Hydrogen gate '+(split+1)+'–'+right+' px, raw LN NET = '+hRaw.net+
   ' counts. This gate also includes a deuterium side line. Apply the transfer matrix to both main gates from the same frame.');
  if(D.area<=0||H.area<=0||dRaw.serial!==hRaw.serial)throw Error('Invalid same-frame areas');
  const ratio=Math.round(opticalRatio(D.area,H.area,transferCal)*10000)/10000;
  note('Result','Unmix the two main-gate areas from one frame using the measured Ne main- and side-line transfer coefficients. I_D/I_H ≈ '+ratio.toFixed(4)+' (dimensionless).',true,5.5);
  yield {action:'answer',ratio};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
