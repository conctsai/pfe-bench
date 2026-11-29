import {referenceTools} from '../shared/bench-metrology.js';
import {G,TIME_MS,CONTROLS,scopeView,tubeView,lengthView,strikerView,railView,rangeView} from './design-geometry.js';

// Author metrology on the exact, quantized voltages rendered by the DSO.
// No source event times, propagation speed, or non-displayed path data enter.
export function positivePeaks(samples,channel) {
 if(!samples.length)throw Error('No acquired voltages');
 const max=Math.max(...samples.map(p=>p[channel])),threshold=.12*max,out=[];
 if(max<.01)throw Error('Signal below usable voltage range');
 for(let first=0;first<samples.length;first++) {
  if(samples[first][channel]<=threshold)continue;
  let end=first;while(end+1<samples.length&&samples[end+1][channel]>threshold)end++;
  let peak=-Infinity,indices=[];
  for(let j=first;j<=end;j++){const v=samples[j][channel];if(v>peak+1e-10){peak=v;indices=[j];}else if(Math.abs(v-peak)<1e-10)indices.push(j);}
  const middle=(indices[0]+indices.at(-1))/2,j=Math.round(middle),dt=samples[1][0]-samples[0][0];
  let position=middle;
  if(indices.length===1&&j>1&&j+1<samples.length) {
   const l=samples[j-1][channel],m=samples[j][channel],r=samples[j+1][channel],den=l-2*m+r;
   if(den<0)position=j+Math.max(-.5,Math.min(.5,.5*(l-r)/den));
  }
  if(end>first)out.push({timeMs:samples[0][0]+position*dt,volts:peak});
  first=end;
 }
 return out;
}

export function createDesignPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const set=(id,v)=>turnTo(id,id.startsWith('cursor')?Math.round(v*1e4)/1e4:v,()=>state.knobs[id],CONTROLS[id].rate);
 function* photo(name,caption,pose) {
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* settle(seconds) {for(let left=seconds;left>1e-9;left-=2)yield wait(Math.min(2,left));}
 function measured() {
  const r=readDisplay();if(r.scopeStatus!=='HOLD'||r.clipped)throw Error('A complete, unclipped acquisition is required');return r;
 }
 function* cursors(a,b) {
  yield front();const tb=readDisplay().timebaseMs;
  yield* set('cursorA',a/tb);yield* set('cursorB',b/tb);
 }
 function* tubeActions() {
  note('tube-overview','Single microphone: Using the first wave as a time reference, the closed-end echo travels twice the length of the tube.',false);
  yield* photo('tube-apparatus','A narrow probe at the opening, a spring-loaded source, and a rigid closed end; sound waves propagate within the tube.',tubeView(state));
  yield* photo('tube-length','Read the millimeter scale and calibration plate for the distance from the tube-mouth measurement plane to the inner face of the closed end.',lengthView(state));
  const length=readDisplay().lengthMm;
  yield front();if(!state.on)yield camera.hit('power','press');
  yield* set('timebase',4);yield* set('gain',3);
  yield camera.hit('arm','press');
  yield* photo('tube-armed','Arm the recorder and wait for the microphone’s rising edge. The acoustic trace begins after the trigger.',scopeView(state));
  yield front();yield camera.hit('fire','press');yield wait(.018);
  yield* photo('tube-motion','The released reed moves according to spring dynamics, having not yet touched the upper stop.',strikerView(state));
  yield wait(.12);
  if(readDisplay().clipped) {
   yield front();yield* set('gain',4);yield camera.hit('arm','press');yield camera.hit('fire','press');yield wait(.14);
  }
  const r=measured(),peaks=positivePeaks(r.samples,1);
  if(peaks.length<2)throw Error('First arrival and first echo are not resolved');
  yield* cursors(peaks[0].timeMs,peaks[1].timeMs);
  yield* set('gain',2); // digital expansion of the held, unclipped ADC record
  yield* photo('tube-cursors','Set cursor A on the first incident peak and B on the first positive echo peak. Read the time difference.',scopeView(state));
  const reading=readDisplay(),answer=Number((2*length/(reading.cursorB_ms-reading.cursorA_ms)).toFixed(2));
  summary.method='single microphone, first arrival / rigid-end echo';
  summary.readings.push({lengthMm:length,A_ms:reading.cursorA_ms,B_ms:reading.cursorB_ms,deltaMs:(reading.cursorB_ms-reading.cursorA_ms)});
  summary.calculated_c=answer;summary.answer={c:answer};
  note('tube-result','c = 2 × '+length.toFixed(1)+' / '+(reading.cursorB_ms-reading.cursorA_ms).toFixed(3)+' = '+answer.toFixed(2)+' m/s',true,5.5);
  yield {action:'answer',c:answer};
 }
 function* pulseActions() {
  note('overview','Acquire voltage waveforms at each point along the guide rail; independently measure the spatial spacing and time.',false);
  yield* photo('apparatus','Transducer, guide rail, and actual reflecting plate',railView(state));
  yield front();if(!state.on)yield camera.hit('power','press');
  yield* turnTo('lateral',0,()=>state.lateralMm,G.lateralRate);
  yield* set('timebase',3);yield* set('gain',3);yield* set('level',1);
  const rows=[];
  for(const x of [240,410,610,810]) {
   yield front();yield* turnTo('range',x,()=>state.commandedMm,G.rangeRate);
   yield* settle(Math.abs(state.positionMm-x)/G.motorSpeed+1.8);
   yield* photo('range-'+x,'Reading end face distance from the actual position indication',rangeView(state));
   yield front();yield camera.hit('arm','press');yield camera.hit('fire','press');yield wait(.12);
   const raw=measured(),tx=positivePeaks(raw.samples,1),rx=positivePeaks(raw.samples,2);
   // Identify a separate received packet in the actual voltage raster. Early
   // simultaneous electrical feedthrough is excluded by its invariant timing.
   const a=tx[0],candidates=rx.filter(q=>q.timeMs>a.timeMs+.5);
   if(!a||!candidates.length)throw Error('Acoustic packet unresolved');
   const maximum=Math.max(...candidates.map(q=>q.volts));
   const b=candidates.find(q=>q.volts>.8*maximum);
   yield* cursors(a.timeMs,b.timeMs);
   yield* photo('wave-'+x,'The manual cursors are located at the reference packet and the earliest separated acoustic packet.',scopeView(state));
   const r=readDisplay(),row={pathMm:Math.hypot(r.axialMm,r.lateralMm),A_ms:r.cursorA_ms,B_ms:r.cursorB_ms,deltaMs:r.cursorB_ms-r.cursorA_ms};
   rows.push(row);summary.readings.push(row);
  }
  const mx=rows.reduce((v,r)=>v+r.pathMm,0)/rows.length,my=rows.reduce((v,r)=>v+r.deltaMs,0)/rows.length;
  const slope=rows.reduce((v,r)=>v+(r.pathMm-mx)*(r.deltaMs-my),0)/rows.reduce((v,r)=>v+(r.pathMm-mx)**2,0);
  const c=Number((1/slope).toFixed(3));
  summary.answer={c};summary.calculated_c=c;summary.method='OLS arrival-time differences versus independently read path length, free intercept';
  summary.differentialCheck=(rows.at(-1).pathMm-rows[0].pathMm)/(rows.at(-1).deltaMs-rows[0].deltaMs);
  summary.calculation={slopeMsPerMm:slope,interceptMs:my-slope*mx,c};summary.calculationCalls=8;
  note('result','Determine the speed from the slope of travel time against distance at four positions. Fit the intercept independently.',true,5);
  yield {action:'answer',c};
 }
 const iterator=state.instrument.design==='tube-echo'?tubeActions():pulseActions();
 return {next:()=>iterator.next().value??null};
}
