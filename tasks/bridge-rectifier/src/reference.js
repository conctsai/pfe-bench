import {referenceTools} from '../shared/bench-metrology.js';
import {G,scopeView,circuitView,sourceView} from './geometry.js';
export function createPolicy(state,renderer,view,read){
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const setV=v=>turnTo('voltage',v,()=>read().sourceRmsV,G.source.pitch);
 const range=i=>turnTo('volts',i,()=>read().voltsIndex,4);
 const position=v=>turnTo('offset',v,()=>read().offsetV,G.scope.offsetPitch);
 function* photo(name,caption,pose=scopeView(state)){note(name,caption);yield front();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);yield front();}
 function wave(){const m=read();if(!m.acquired||m.clipped||!m.samples.length)throw Error('Need unclipped native acquisition');
  const lo=Math.min(...m.samples),hi=Math.max(...m.samples);return {m,lo,hi};}
 function average(m){
  // Integrate an integer number of line periods in the actual plotted trace.
  const period=1000/m.frequencyHz,T=Math.floor((m.sampleTimesMs.at(-1)-m.sampleTimesMs[0])/period+.002)*period;
  const end=m.sampleTimesMs.at(-1),start=end-T;let sum=0,duration=0;
  for(let j=1;j<m.samples.length;j++){const a=m.sampleTimesMs[j-1],b=m.sampleTimesMs[j];if(a<start-1e-7)continue;sum+=(m.samples[j-1]+m.samples[j])*.5*(b-a);duration+=b-a;}
  if(duration<period*.99)throw Error('Less than one complete displayed cycle');return sum/duration;
 }
 function* actions(){
  note('Overview','Filtered bridge measurement from a raw scope trace.',false);
  if(read().power)yield camera.hit('power','press');
  yield* range(5);yield* turnTo('time',4,()=>read().timeIndex,4);yield* position(0);
  if(read().coupling!=='DC')yield camera.hit('coupling','press');
  yield wait(.8);yield* photo('zero','Source off: record the native electrical baseline.');
  const baseline=average(wave().m);summary.baselineV=baseline;
  for(const id of ['d1','d2','d3','d4'])if(!read().links[id])yield camera.hit(id,'press');
  for(const id of ['cap','load'])if(read().links[id])yield camera.hit(id,'press');
  yield camera.hit('power','press');
  const peaks=[];for(const U of [6,12]){yield* setV(U);yield wait(.8);yield* photo('range-check','Observe the unfiltered waveform at a known source voltage.');peaks.push({U,peak:wave().hi});}
  const gain=(peaks[1].peak-peaks[0].peak)/(Math.SQRT2*(peaks[1].U-peaks[0].U));
  if(!(gain>.6&&gain<1.5))throw Error('Unresolved native gain');summary.gainCalibration={peaks,gain};
  yield camera.hit('power','press');for(const id of ['cap','load'])if(!read().links[id])yield camera.hit(id,'press');
  const p=read().plate;yield* setV(p.voltage);yield* turnTo('frequency',p.frequency,()=>read().frequencyHz,G.source.frequencyPitch);
  yield* photo('circuit','Closed bridge, capacitor and passive load.',circuitView(state));
  yield camera.hit('power','press');yield wait(3);
  const initial=wave();yield* position(Math.round((initial.lo+initial.hi)/2*2)/2);
  const ix=G.scope.volts.findIndex(v=>8*v>1.35*(initial.hi-initial.lo)+.25);yield* range(ix<0?5:ix);yield wait(1);
  const measured=wave(),rawMean=average(measured.m),dc=(rawMean-baseline)/gain,ripple=(measured.hi-measured.lo)/gain;
  summary.readings.push({source:p,rawMean,low:measured.lo,high:measured.hi,baseline,gain,dc,ripple});
  yield* photo('measurement','Read the whole-cycle waveform, not the midpoint of its extrema.');
  note('Result',`DC ${dc.toFixed(3)} V, ripple ${ripple.toFixed(3)} V`,true,5);
  yield {action:'answer',dc:Number(dc.toFixed(3)),ripple:Number(ripple.toFixed(3))};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
