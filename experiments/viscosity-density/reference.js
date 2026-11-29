import {project} from '../shared/stage.js';
import {TIMER} from '../viscosity/geometry.js';
import {sphereCertificate, identifyLiquid} from '../viscosity/physics.js';

export function createDensityPolicy(s, renderer, getView, readClock) {
  function click(action,id) {
    const point=renderer.controlPoint(id,getView());
    if (!point) throw Error('Occluded control: '+id);
    return {action,...point};
  }
  function inspect(point,zoom,vertical=0) {
    const v=getView(), p=project(v,point);
    return {action:'look',horizontal:-v.horizontal,vertical:vertical-v.vertical,
      zoom,focus_x:p.x,focus_y:p.y};
  }
  function record(source,detail={}) {
    s.referenceMeasurements.push({step:s.action_index,source,...detail});
  }
  function* moveTo(ball,destination) {
    for (let i=0;i<6;i++) {
      const d=destination.map((x,k)=>x===null?0:x-ball.position[k]);
      const distance=Math.hypot(...d);
      if (distance<.02) return;
      const f=Math.min(1,240/distance);
      yield {action:'move',right:f*d[0],down:f*d[1],lift:f*d[2],frame:'world'};
    }
    throw Error('Reference placement blocked');
  }
  function* setMarker(id,z) {
    for (let i=0;i<6;i++) {
      const delta=z-s.markers[id];
      if (Math.abs(delta)<.02) return;
      yield {...click('turn','adjust:'+id),turns:Math.max(-20,Math.min(20,delta/5))};
    }
    throw Error('Reference marker blocked');
  }
  function* reach(ball,id) {
    const level=s.markers[id];
    for (let i=0;i<240;i++) {
      const remaining=ball.position[2]-level;
      if (remaining<=.013) {
        record('crossing',{ball:ball.id,marker:id});
        return;
      }
      const speed=-ball.velocity[2];
      const seconds=speed<.05 ? .08 : Math.min(2,Math.max(.001,(remaining-.003)/speed));
      yield {action:'wait',seconds};
    }
    throw Error('Sphere did not reach marker');
  }

  function* run() {
    yield inspect([-185,-29.5,136],4);
    const cert=Object.fromEntries(Object.values(s.balls).map(b=>[b.id,sphereCertificate(b)]));
    record('certificate',{cert});
    yield {action:'front'};
    yield inspect([185,-100.5,150],4);
    const tubeDiameter=2*s.tube.inner;
    record('tube-label',{tubeDiameter});
    yield {action:'front'};
    yield* setMarker('lower',115);
    yield* setMarker('upper',465);
    for (const key of ['upper','lower']) {
      yield inspect([-99,-.5,s.markers[key]],5);
      record('ruler',{marker:key,mm:Math.round((s.markers[key]-s.tube.bottom)*2)/2});
      yield {action:'front'};
    }
    const ticks=s.referenceMeasurements.filter(r=>r.source==='ruler');
    const distance=ticks[0].mm-ticks[1].mm;
    const balls=Object.values(s.balls).sort((a,b)=>b.density-a.density);
    const samples=[];
    for (const ball of [balls[0],balls.at(-1)]) {
      if (s.running) yield click('press','timer:start');
      yield click('press','timer:reset');
      yield inspect(ball.position,5,20);
      yield click('pick',ball.id);
      yield {action:'front'};
      yield* moveTo(ball,[null,null,582]);
      yield* moveTo(ball,[0,0,582]);
      yield* moveTo(ball,[0,0,525]);
      yield {action:'release'};
      yield inspect([0,0,310],1.58);
      yield* reach(ball,'upper');
      yield click('press','timer:start');
      yield* reach(ball,'lower');
      yield click('press','timer:start');
      yield inspect([TIMER.x,-65.1,TIMER.z+12],3.4);
      const sample={ball:ball.id,...cert[ball.id],distance,time:readClock()};
      record('clock',sample);
      samples.push(sample);
      yield {action:'front'};
    }
    const fit=identifyLiquid(samples,tubeDiameter);
    record('estimate',fit);
    yield {action:'answer',eta:Number(fit.eta.toFixed(4)),rho:Math.round(fit.rho)};
  }
  const iterator=run();
  return {next:()=>iterator.next().value};
}
