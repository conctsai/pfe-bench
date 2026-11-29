import {referenceTools} from '../shared/bench-metrology.js';
import {O,traceView,fiberView} from './otdr-geometry.js';
import {distanceKm} from './otdr-physics.js';
export function createProfilePolicy(state,renderer,view,read){
 const {camera,summary,note,front,wait,turnTo}=referenceTools(state,renderer,view);
 state.referenceChapters=summary.chapters;
 const snap=x=>Number((Math.round(x/O.sampleKm)*O.sampleKm).toFixed(3));
 const cursor=(id,x)=>turnTo(id,snap(x),()=>read()[id].distanceKm,O.cursorPitchKm);
 const pulse=x=>turnTo('pulse',x,()=>read().pulseNs,O.pulsePitchNs);
 function* photo(name,caption,pose=traceView()){note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);}
 function* acquire(reverse){
  yield front();if(read().running)yield camera.hit('run','press');
  if(state.reverse!==reverse)yield camera.hit('end','press');
  yield camera.hit('run','press');yield wait(.25);yield camera.hit('run','press');
 }
 function choose(d){
  let peak=-Infinity,end=null,event=null;
  d.samplesDb.forEach((db,i)=>{const x=i*O.sampleKm;if(x>d.launchKm+1.3&&db!==null&&db>peak){peak=db;end=x;}});
  if(end===null)throw Error('No far-end reflection');
  for(let i=Math.ceil((d.launchKm+.3)/O.sampleKm);i<Math.round(end/O.sampleKm)-10;i++){
   if(d.samplesDb[i]-d.samplesDb[i-1]>.14){event=i*O.sampleKm;break;}
  }
  if(event===null)throw Error('No visible internal event');
  const b=snap(event-d.launchKm-.20),a=snap(b-.45);
  if(a<.2)throw Error('First clear physical interval too short');
  return {a,b,length:snap(end-d.launchKm-distanceKm(d.pulseNs*1e-9))};
 }
 function* measure(name,a,b){
  yield front();yield* cursor('cursorB',O.rangeKm-.05);
  const dark=read().cursorB.returnDb;
  yield* cursor('cursorA',a);yield* cursor('cursorB',b);
  const d=read(),A=d.cursorA,B=d.cursorB;
  if(A.flag!=='OK'||B.flag!=='OK'||dark===null)throw Error('Missing native cursor/dark reading');
  const darkP=10**(dark/10),pa=10**(A.returnDb/10)-darkP,pb=10**(B.returnDb/10)-darkP;
  if(!(pa>pb&&pb>0))throw Error('No descending measured interval');
  const rawLossDb=10*Math.log10(pa/pb),r={name,direction:d.direction,pulseNs:d.pulseNs,A:{...A},B:{...B},darkDb:dark,rawLossDb};
  summary.readings.push(r);
  yield* photo(name,`${d.direction}: A ${A.distanceKm.toFixed(3)} km / ${A.returnDb.toFixed(2)} dB; B ${B.distanceKm.toFixed(3)} km / ${B.returnDb.toFixed(2)} dB; dark ${dark.toFixed(2)} dB.`);
  return r;
 }
 function* actions(){
  note('overview','同一试件的双端 OTDR：单模捕获系数可随位置变化。',false);
  if(!read().power)yield camera.hit('power','press');
  if(!read().connected)yield camera.hit('connect','press');
  yield* pulse(100);yield* acquire(false);
  yield* photo('path','固定双端选择器切换同一试件，未选端保持开路。',fiberView());
  const interval=choose(read()),estimates=[];
  for(const width of [100,200]){
   yield front();if(read().running)yield camera.hit('run','press');yield* pulse(width);
   yield* acquire(false);
   const a=snap(interval.a+(width===200?.025:0)),b=snap(interval.b-(width===200?.025:0));
   const f=yield* measure('forward-'+width,O.launchKm+a,O.launchKm+b);
   yield* acquire(true);
   const r=yield* measure('reverse-'+width,O.launchKm+interval.length-b,O.launchKm+interval.length-a);
   estimates.push((f.rawLossDb+r.rawLossDb)/(4*(b-a)));
  }
  if(Math.abs(estimates[0]-estimates[1])>.02)throw Error('Reciprocal pulse checks disagree');
  const attenuation=(estimates[0]+estimates[1])/2;
  note('result',`同一物理区间的双向原始损耗合并并扣暗底：${estimates.map(x=>x.toFixed(4)).join(', ')} dB/km，平均 ${attenuation.toFixed(4)}。`,true,6);
  yield {action:'answer',attenuation};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
