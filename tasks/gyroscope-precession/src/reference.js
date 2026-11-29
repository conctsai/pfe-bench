import {referenceTools} from '../shared/bench-metrology.js';
import {G,layoutFor} from './geometry.js';
import {tachView,timerView,rotorView,leverView} from './render.js';

export function createPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 const lever=x=>turnTo('lever',x,()=>read().leverMm,G.lever.perTurn);
 const speed=x=>turnTo('speed',x,()=>read().setRPM,G.spin.perTurn);
 summary.arithmetic=[];
 const calc=(expression,value)=>{summary.arithmetic.push({expression,value});return value;};
 function* photo(name,caption,pose) {
  yield front();note(name,caption);yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 function* capture(label,zero) {
  yield front();yield camera.hit('timer','press');
  const layout=layoutFor(state.variant),a=layout.tach,b=layout.timer;
  const target=[(a.center[0]+b.center[0])/2,-220,0];
  yield camera.lookAt(target,0,78,state.variant==='bench'?1.30:2.10);
  const rows=[];
  for(let j=0;j<70;j++) {
   yield wait(8);
   const time=read().timer.seconds,held=read().timer.status==='held';
   if(time===0)continue;
   const rpm=read().rpm;
   if(time>0)rows.push({timeS:time,rpm});
   if(held)break;
  }
  if(read().timer.status!=='held'||rows.length<3)throw Error('Missing full optical interval');
  const time=read().timer.seconds,turns=read().timer.turns,r=read();
  // The timer freezes at its index edge; use only this frozen interval and
  // raw tachometer samples. The first/last short fragments use endpoint hold.
  let integral=0,previous={timeS:0,rpm:rows[0].rpm};
  for(const row of rows) {
   const dt=row.timeS-previous.timeS;
   if(dt>0)integral+=calc('(t1-t0)/2*(1/(n0-zero)+1/(n1-zero))',dt/2*(1/(previous.rpm-zero)+1/(row.rpm-zero)));
   previous=row;
  }
  const K=calc('4*pi^2*N/(60*integral_dt_over_rpm)',4*Math.PI*Math.PI*turns/(60*integral));
  const row={label,leverMm:r.leverMm,massG:r.massG,timeS:time,turns,rawSpinSamples:rows,K};
  summary.readings.push(row);return row;
 }
 function* actions() {
  note('overview','Horizontal shaft, sliding weights, tachometer, and single-window optical timer.',false,4);
  yield* photo('structure','Actual installation position of the rotor and weights.',rotorView(state));
  yield front();if(!read().clamped)yield camera.hit('clamp','press');
  if(read().power)yield camera.hit('motor','press');yield wait(30);
  yield* photo('tach-zero','Speed indication of a stationary rotor.',tachView(state));
  const zero=read().rpm;summary.readings.push({label:'stationary',rpm:zero});
  const groups=[];
  for(const [j,x] of [90,130].entries()) {
   yield front();if(!read().clamped)yield camera.hit('clamp','press');
   if(read().power){yield camera.hit('motor','press');yield wait(30);}
   yield* lever(x);yield* speed(2400);
   yield* photo('lever-'+j,`The center index of the weight reads ${read().leverMm.toFixed(1)} mm.`,leverView(state));
   yield front();yield camera.hit('motor','press');yield wait(15);
   yield camera.hit('clamp','press');yield wait(8);
   const row=yield* capture('load-'+j,zero);groups.push(row);
   note('interval-'+j,`${row.turns} turns in ${row.timeS.toFixed(2)} s. The simultaneous rotational-speed reading has been saved.`,false,4);
  }
  const a=groups[0],b=groups[1];
  const estimate=calc('mass_kg*g*(r1-r0)_m/(K1-K0)',(a.massG/1000)*G.gravity*(b.leverMm-a.leverMm)/1000/(b.K-a.K));
  summary.calculation={zeroRPM:zero,loadMeasurements:groups,inertia:estimate};
  summary.publicCallsIncludingArithmetic=state.action_index+2+summary.arithmetic.length;
  if(summary.publicCallsIncludingArithmetic>250)throw Error('Public reference budget exceeded');
  note('answer',`Moment of inertia = ${estimate.toPrecision(5)} kg·m².`,true,5);
  yield {action:'answer',inertia:estimate};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
