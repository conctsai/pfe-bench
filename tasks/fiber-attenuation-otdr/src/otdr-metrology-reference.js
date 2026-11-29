import {referenceTools} from '../shared/bench-metrology.js';
import {fiberView} from './otdr-geometry.js';
import {distanceKm} from './otdr-physics.js';

const faceView={target:[420,5,137],horizontal:0,vertical:82,zoom:2.05};
const snap=x=>Number((Math.round(x/.005)*.005).toFixed(3));
// Local interpolation of measured standard readings, not a receiver-law lookup.
export function measuredPower(levels,mv){
 const upper=levels.findIndex(p=>p.mv>=mv);
 const i=Math.max(0,Math.min(levels.length-3,(upper<0?levels.length-1:upper)-1));
 const [p,q,r]=levels.slice(i,i+3),h=q.db-p.db;
 if(Math.abs(r.db-q.db-h)>1e-9||!(p.mv<q.mv&&q.mv<r.mv))throw Error('Invalid measured reference grid');
 const a=q.mv,b=(r.mv-p.mv)/(2*h),c=(p.mv+r.mv-2*a)/(2*h*h),y=mv-a;
 const disc=b*b+4*c*y;
 if(!(disc>0))throw Error('Reference interpolation outside monotonic range');
 const db=q.db+2*y/(b+Math.sqrt(disc));
 return 10**(db/10);
}

export function radiusIntercept(points){
 if(points.length!==4)throw Error('Four radius readings required');
 const h=points[1].R-points[0].R;
 if(!(h>0)||points.slice(1).some((p,i)=>Math.abs(p.R-points[i].R-h)>.11))
  throw Error('Radius readings are not equally spaced');
 const [a,b,c,d]=points.map(p=>p.effective);
 const ratio=(a-c)/(b-d);
 if(!(ratio>1.05))throw Error('Radius response unresolved');
 const first=(ratio*c-b)/(ratio-1),second=(ratio*d-c)/(ratio-1);
 return (first+second)/2;
}

export function createMetrologyPolicy(state,renderer,view,read) {
 const {camera,note,front,wait,turnTo,summary}=referenceTools(state,renderer,view);
 state.referenceChapters=summary.chapters;
 const cursor=(id,x)=>turnTo(id,snap(x),()=>read()[id].distanceKm,.5);
 const input=x=>turnTo('input',x,()=>read().inputIndex,4);
 const pulse=x=>turnTo('pulse',x,()=>read().pulseNs,100);
 function* photo(name,caption,pose=faceView){
  note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* shoot(){yield camera.hit('run','press');yield wait(.00006);}
 function volts(){
  const d=read();
  if(d.cursorA.flag!=='OK'||d.cursorB.flag!=='OK')throw Error('Invalid raw ADC reading');
  return [d.cursorA.returnMv,d.cursorB.returnMv];
 }
 function* calibrate(label){
  yield* cursor('cursorA',.8);yield* cursor('cursorB',4.8);
  const levels=[];yield* input(2);
  for(let db=-90;db<=-30;db+=30){
   yield* turnTo('reference',db,()=>read().referenceDb,10);
   yield* shoot();const v=volts();levels.push({db:read().referenceDb,mv:(v[0]+v[1])/2});
   note(label+'-ref-'+db,`I / I0 ${read().referenceDb.toFixed(2)} dB: A ${(v[0]/1000).toFixed(4)} V; B ${(v[1]/1000).toFixed(4)} V.`,false);
  }
  const power=mv=>measuredPower(levels,mv);
  yield* input(1);yield* shoot();const v=volts(),dark=(power(v[0])+power(v[1]))/2;
  note(label+'-dark',`DARK: A ${(v[0]/1000).toFixed(4)} V; B ${(v[1]/1000).toFixed(4)} V.`,false);
  return {power,dark};
 }
 function* probe(x){
  yield* cursor('cursorA',x);
  const d=read().cursorA;if(d.returnMv===null)throw Error('Uncaptured cursor');
  return {...d};
 }
 function* timeCalibration(cal){
  yield* input(3);yield* shoot();
  const edges=[],delays=[10,40];
  for(const us of delays){
   const nominal=distanceKm(us*1e-6);
   let previous=null,high=null;
   for(let x=snap(nominal-.03);x<=nominal+.25;x=snap(x+.02)){
    const p=yield* probe(x);
    if(cal.power(p.returnMv)>1e-6){high=p;break;}previous=p;
   }
   if(!previous||!high)throw Error('Delay standard edge not observed');
   const mid=yield* probe((previous.distanceKm+high.distanceKm)/2);
   const lowX=cal.power(mid.returnMv)>1e-6?previous.distanceKm:mid.distanceKm;
   const highX=cal.power(mid.returnMv)>1e-6?mid.distanceKm:high.distanceKm;
   edges.push((lowX+highX)/2);
   yield* cursor('cursorA',lowX);yield* cursor('cursorB',highX);
   yield* photo('delay-'+us,`${us.toFixed(3)} us edge bracket: ${lowX.toFixed(3)} / ${highX.toFixed(3)} nominal km.`);
  }
  const scale=(edges[1]-edges[0])/distanceKm((delays[1]-delays[0])*1e-6);
  const offset=edges[0]-scale*distanceKm(delays[0]*1e-6);
  return {scale,offset,actual:x=>(x-offset)/scale,display:x=>snap(scale*x+offset)};
 }
 function* specimenLength(cal,clock){
  yield* input(0);yield* pulse(100);yield* shoot();
  let below=null;
  for(let x=1.8;x<=4.8;x=snap(x+.1)){
   const p=yield* probe(x);
   if(cal.power(p.returnMv)<cal.dark*1.035){below=x;break;}
  }
  if(below===null)throw Error('No observed termination and dark tail');
  let best=null;
  for(let x=snap(below-.15);x<=below+.005;x=snap(x+.01)){
   const p=yield* probe(x);if(!best||p.returnMv>best.returnMv)best=p;
  }
  if(cal.power(best.returnMv)<cal.dark*20)throw Error('Termination reflection unresolved');
  yield* cursor('cursorA',best.distanceKm);
  yield* photo('termination',`A ${best.distanceKm.toFixed(3)} nominal km; ${(best.returnMv/1000).toFixed(4)} V.`);
  return clock.actual(best.distanceKm)-read().launchKm-distanceKm(read().pulseNs*1e-9);
 }
 function* condition(T,R){
  yield front();
  yield* turnTo('temperature',T,()=>read().temperatureSetC,5);
  yield* turnTo('radius',R,()=>read().radiusSetMm,5);
  yield wait(56);
  yield* photo('receiver-'+T+'-'+R,'APD receiver: native T1, T2, radius and cursor readings.');
 }
 function* pair(cal,clock,length,label){
  const a=.30,b=.75,losses=[];
  let observedT=null,observedR=null;
  for(const reverse of [false,true]){
   yield front();if((read().direction==='END 2')!==reverse)yield camera.hit('end','press');
   yield* photo(label+'-'+(reverse?'end2':'end1'),reverse?'END 2':'END 1');
   const xA=.5+(reverse?length-b:a),xB=.5+(reverse?length-a:b);
   yield* cursor('cursorA',clock.display(xA));yield* cursor('cursorB',clock.display(xB));
   const readings=[];
   for(const width of [100]){
    yield* pulse(width);yield* input(0);yield* shoot();const d=read(),v=volts();
    const pA=cal.power(v[0])-cal.dark,pB=cal.power(v[1])-cal.dark;
    if(!(pA>pB&&pB>0))throw Error('No valid descending reciprocal interval');
    const dx=clock.actual(d.cursorB.distanceKm)-clock.actual(d.cursorA.distanceKm);
    readings.push(10*Math.log10(pA/pB)/dx);
    observedT=d.captureTemperatureC;observedR=d.captureRadiusMm;
    note(label+'-'+d.direction+'-'+width+'-'+readings.length,
     `${d.direction} ${width} ns: A ${d.cursorA.distanceKm.toFixed(3)} km / ${(v[0]/1000).toFixed(4)} V; B ${d.cursorB.distanceKm.toFixed(3)} km / ${(v[1]/1000).toFixed(4)} V; T ${observedT.toFixed(1)} C; R ${observedR.toFixed(1)} mm.`,false);
   }
   losses.push(readings.reduce((x,y)=>x+y,0)/readings.length);
  }
  return {effective:(losses[0]+losses[1])/4,T:observedT,R:observedR};
 }
 function* actions(){
  note('overview','Fiber, reciprocal routing unit, thermal mandrel and pulsed APD receiver.',false);
  if(!read().power)yield camera.hit('power','press');
  if(!read().connected)yield camera.hit('connect','press');
  yield* photo('standards','Current source and delay standards.',
   {target:[768,104,47],horizontal:0,vertical:82,zoom:4.3});
  const measurements=[];let clock=null,length=null;
  for(const [i,[T,R]]of [[22,20],[34,20],[34,28],[34,36],[34,44]].entries()){
   yield* condition(T,R);
   const cal=yield* calibrate('condition-'+i);
   if(!clock)clock=yield* timeCalibration(cal);
   yield front();if(read().direction==='END 2')yield camera.hit('end','press');
   yield* photo('dut-'+i,'DUT');
   if(length===null)length=yield* specimenLength(cal,clock);
   measurements.push(yield* pair(cal,clock,length,'condition-'+i));
  }
  const [p,q]=measurements,k=(q.effective-p.effective)/(q.T-p.T);
  const radial=measurements.slice(1).map(x=>({...x,effective:x.effective-k*(x.T-q.T)}));
  const attenuation=radiusIntercept(radial)-k*(q.T-20);
  if(!Number.isFinite(attenuation))throw Error('Measured inverse system is singular');
  note('result',`Measured reference-condition attenuation: ${attenuation.toFixed(4)} dB/km.`,true,6);
  yield {action:'answer',attenuation};
 }
 const it=actions();return {next:()=>it.next().value??null};
}
