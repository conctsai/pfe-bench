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
  note('tube-overview','单麦克风：以首波作时间自参考，闭端回波走过两倍管长',false);
  yield* photo('tube-apparatus','开口处细探头、弹簧弹指源和刚性闭端；声波在管内传播',tubeView(state));
  yield* photo('tube-length','读取管口测量面到内端面的原生毫米标尺和校准长度牌',lengthView(state));
  const length=readDisplay().lengthMm;
  yield front();if(!state.on)yield camera.hit('power','press');
  yield* set('timebase',4);yield* set('gain',3);
  yield camera.hit('arm','press');
  yield* photo('tube-armed','ARM 后等待麦克风上升沿；此时还没有声波记录',scopeView(state));
  yield front();yield camera.hit('fire','press');yield wait(.018);
  yield* photo('tube-motion','释放的簧片按弹簧动力学运动，尚未碰到上方止挡',strikerView(state));
  yield wait(.12);
  if(readDisplay().clipped) {
   yield front();yield* set('gain',4);yield camera.hit('arm','press');yield camera.hit('fire','press');yield wait(.14);
  }
  const r=measured(),peaks=positivePeaks(r.samples,1);
  if(peaks.length<2)throw Error('First arrival and first echo are not resolved');
  yield* cursors(peaks[0].timeMs,peaks[1].timeMs);
  yield* set('gain',2); // digital expansion of the held, unclipped ADC record
  yield* photo('tube-cursors','A 对准首波峰，B 对准第一次正回声峰；读取手动游标时差',scopeView(state));
  const reading=readDisplay(),answer=Number((2*length/(reading.cursorB_ms-reading.cursorA_ms)).toFixed(2));
  summary.method='single microphone, first arrival / rigid-end echo';
  summary.readings.push({lengthMm:length,A_ms:reading.cursorA_ms,B_ms:reading.cursorB_ms,deltaMs:(reading.cursorB_ms-reading.cursorA_ms)});
  summary.calculated_c=answer;summary.answer={c:answer};
  note('tube-result','c = 2 × '+length.toFixed(1)+' / '+(reading.cursorB_ms-reading.cursorA_ms).toFixed(3)+' = '+answer.toFixed(2)+' m/s',true,5.5);
  yield {action:'answer',c:answer};
 }
 function* pulseActions() {
  note('overview','沿导轨逐点采集两路电压波形；独立读取空间间距和时刻',false);
  yield* photo('apparatus','换能器、导轨与实际反射板',railView(state));
  yield front();if(!state.on)yield camera.hit('power','press');
  yield* turnTo('lateral',0,()=>state.lateralMm,G.lateralRate);
  yield* set('timebase',3);yield* set('gain',3);yield* set('level',1);
  const rows=[];
  for(const x of [240,410,610,810]) {
   yield front();yield* turnTo('range',x,()=>state.commandedMm,G.rangeRate);
   yield* settle(Math.abs(state.positionMm-x)/G.motorSpeed+1.8);
   yield* photo('range-'+x,'从实际位置示值读取端面间距',rangeView(state));
   yield front();yield camera.hit('arm','press');yield camera.hit('fire','press');yield wait(.12);
   const raw=measured(),tx=positivePeaks(raw.samples,1),rx=positivePeaks(raw.samples,2);
   // Identify a separate received packet in the actual voltage raster. Early
   // simultaneous electrical feedthrough is excluded by its invariant timing.
   const a=tx[0],candidates=rx.filter(q=>q.timeMs>a.timeMs+.5);
   if(!a||!candidates.length)throw Error('Acoustic packet unresolved');
   const maximum=Math.max(...candidates.map(q=>q.volts));
   const b=candidates.find(q=>q.volts>.8*maximum);
   yield* cursors(a.timeMs,b.timeMs);
   yield* photo('wave-'+x,'手动游标分别位于参考包与最早分离的声学包',scopeView(state));
   const r=readDisplay(),row={pathMm:Math.hypot(r.axialMm,r.lateralMm),A_ms:r.cursorA_ms,B_ms:r.cursorB_ms,deltaMs:r.cursorB_ms-r.cursorA_ms};
   rows.push(row);summary.readings.push(row);
  }
  const mx=rows.reduce((v,r)=>v+r.pathMm,0)/rows.length,my=rows.reduce((v,r)=>v+r.deltaMs,0)/rows.length;
  const slope=rows.reduce((v,r)=>v+(r.pathMm-mx)*(r.deltaMs-my),0)/rows.reduce((v,r)=>v+(r.pathMm-mx)**2,0);
  const c=Number((1/slope).toFixed(3));
  summary.answer={c};summary.calculated_c=c;summary.method='OLS arrival-time differences versus independently read path length, free intercept';
  summary.differentialCheck=(rows.at(-1).pathMm-rows[0].pathMm)/(rows.at(-1).deltaMs-rows[0].deltaMs);
  summary.calculation={slopeMsPerMm:slope,interceptMs:my-slope*mx,c};summary.calculationCalls=8;
  note('result','由四个空间位置的传播延迟斜率反演速度；截距作为独立未知量',true,5);
  yield {action:'answer',c};
 }
 const iterator=state.instrument.design==='tube-echo'?tubeActions():pulseActions();
 return {next:()=>iterator.next().value??null};
}
