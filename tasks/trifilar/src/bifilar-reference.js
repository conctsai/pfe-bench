import {referenceTools} from '../shared/bench-metrology.js';
import {B} from './bifilar-geometry.js';
import {inertiaFromPeriod} from './bifilar-physics.js';
import {massView,controlsView,headView,specimenView,scaleView,timerView,motionView} from './bifilar-render.js';

// Author metrology controller, not an image-only agent. It reads only the same
// quantized clock, calibrated lengths/mass and 0.1-degree interpolated index that
// the operator can see. No inertia, ballast, energy or predicted period is read.
export function createBifilarPolicy(state,renderer,view,read) {
 const {camera,summary,note,turnTo,front,wait}=referenceTools(state,renderer,view);
 note('overview','Suspend X directly as a bifilar pendulum about a vertical axis. Use its known total mass and cross-check the period measurements at two suspension lengths.',false);
 const hit=(id,action='press')=>camera.hit(id,action);
 function* photo(name,caption,pose){
  yield front();note(name,caption);
  yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
 }
 const setLength=v=>turnTo('length',v,()=>read().lengthMm,B.lengthPitch);
 const setAngle=v=>turnTo('twist',v,()=>read().angleDeg,B.gripPitch);
 function* arrest(){yield front();if(!read().brake)yield hit('grip');}
 function* resetClock(){if(read().running)yield hit('timer:start');yield hit('timer:reset');}

 function* timeCycles(N){
  let previous=read().angleDeg,started=false,count=0,lastCrossClock=0;
  for(let actions=0;actions<900;actions++){
   const r=read(),now=r.angleDeg,falling=now<=previous;
   const crossed=previous>0&&now<=0;previous=now;
   if(crossed){
    if(!started){started=true;yield hit('timer:start');continue;}
    count++;
    if(count===N){yield hit('timer:start');return read().clockSeconds;}
    const interval=r.clockSeconds-lastCrossClock;lastCrossClock=r.clockSeconds;
    // Once a complete recurrence has actually been observed, skip part of the
    // next cycle. No hidden frequency is used. The remaining passage is sampled.
    yield wait(Math.min(2,interval*.82));continue;
   }
   yield wait(now>0&&now<1.1&&falling ? .005 : .06);
  }
  throw Error('No complete bifilar timing interval observed');
 }

 function* measurement(index,length,N){
  yield* arrest();yield* setLength(length);yield* setAngle(0);
  const geometry=read();
  yield* photo('length-'+index,'Measurement '+index+'. Pay out both lines to '+geometry.lengthMm.toFixed(1)+' mm. Their free lengths are equal. The side scale agrees with the height of the stationary contacts.',controlsView());
  yield* photo('ruler-'+index,'The vertical scale zero lies in the plane of the upper attachment points. The tracking cursor on the independent frame indicates '+geometry.lengthMm.toFixed(1)+' mm. The specimen rises on twisting. Read the line length at rest.',scaleView(state));
  yield* photo('body-'+index,'The two suspension wires attach directly to X at the ±55 mm marks. The total spacing is 110 mm, with half-spacing a = 0.055 m. The outer ring holds the scale and carries no load.',specimenView(state));
  yield front();yield* resetClock();yield* setAngle(4);
  note('release-'+index,'The clamp sets an initial angular displacement of about 4°. Release the radial brake without imparting a push. Start the stopwatch separately.');
  yield hit('grip');
  yield* photo('motion-'+index,'Observation of true torsional vibration and two-line geometry. Only complete cycles are counted when passing through the zero line in the same direction; a single one-way pass through the zero line does not count as a cycle.',motionView(state));
  const elapsed=yield* timeCycles(N);
  yield* photo('clock-'+index,N+' full periods. Stopwatch time = '+elapsed.toFixed(state.instrument.timer==='analog'?1:2)+' s. T = t / '+N+'.',timerView());
  const period=elapsed/N;
  const measurement={massKg:geometry.massKg,bodySpanMm:geometry.bodySpanMm,upperSpanMm:geometry.upperSpanMm,
   headAngleDeg:geometry.headAngleDeg,lengthMm:geometry.lengthMm,cycles:N,elapsedSeconds:elapsed,periodSeconds:period};
  measurement.inertia=inertiaFromPeriod({massKg:measurement.massKg,halfSpacingM:measurement.bodySpanMm/2000,
   lengthM:measurement.lengthMm/1000,periodS:period});
  summary.readings.push(measurement);return measurement;
 }

 function* actions(){
  yield* photo('mass','Obtain the independent total suspension mass certificate and the local g value. Two symmetric, extremely lightweight indicator pieces have been included in the mass calculation; they are not load-bearing fixtures.',massView());
  yield* photo('attachment-head','Read the millimeter scale at the upper anchors. Both wires share a payout mechanism and allow small symmetric adjustments.',headView());
  yield* photo('initial-alignment','Check the separation and orientation of the upper anchors against the attachment points on the body.',controlsView());
  yield* arrest();
  yield* turnTo('span',read().bodySpanMm,()=>read().upperSpanMm,B.spanPitch);
  yield* turnTo('azimuth',0,()=>read().headAngleDeg,B.headAnglePitch);
  yield* setAngle(0);
  yield* photo('parallel-head','Set the upper anchor spacing to 110.0 mm and the azimuth to 0°. At the body’s zero position, the upper and lower anchors align and the wires are parallel.',headView());
  const N=state.instrument.timer==='analog'?16:10;
  const one=yield* measurement(1,500,N);
  const two=yield* measurement(2,700,N);
  const I=(one.inertia+two.inertia)/2;
  summary.consistency={periodSquaredOverLength:[one.periodSeconds**2/(one.lengthMm/1000),two.periodSeconds**2/(two.lengthMm/1000)]};
  note('result','Use the small-angle bifilar relation I = M g a² T² / (4π² L). The two line lengths give '+one.inertia.toFixed(7)+' and '+two.inertia.toFixed(7)+' kg·m², with mean '+I.toFixed(7)+' kg·m². The pointer’s moment of inertia is below the resolution of this measurement.',true,7);
  yield {action:'answer',I:Number(I.toFixed(7))};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
