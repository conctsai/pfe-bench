import {referenceTools} from '../shared/bench-metrology.js';
import {H,coupledMeterView,coupledDetectorView,coupledScopeView} from './coupled-geometry.js';
import {sourceCollection,coupledDeadTime} from './coupled-physics.js';

// Recorded counts, indicated clocks, raw DC/AC readings and component ratings
// only. No specimen, RNG, event stream or answer oracle is available here.
export function createCoupledPolicy(state,renderer,view,readDisplay) {
 const {camera,summary,note,front,wait}=referenceTools(state,renderer,view);
 const read=()=>readDisplay();let cert,decode,clockScale,rippleV;
 function* photo(name,pose=coupledMeterView()) {
  yield front();yield camera.lookAt(pose.target,pose.horizontal,pose.vertical,pose.zoom);
  note(name,name,false);
 }
 function* adjust(id,target,current,pitch) {
  for(let i=0;Math.abs(target-current())>1e-6;i++) {
   if(i===6)throw Error('Indicated control travel failed: '+id);
   yield front();yield camera.hit(id,'turn',Math.max(-20,Math.min(20,(target-current())/pitch)));
  }
 }
 const mode=()=>['ZERO','MID','REF','HV'].indexOf(read().monitorMode);
 function monitor() {return decode(read().monitorV)/cert.dividerRatio;}
 function* gate(name,a,b) {
  for(const [id,target] of [['shutterA',a],['shutterB',b]])
   yield* adjust(id,target,()=>read()[id+'deg'],45);
  yield wait(20);yield* photo(name+'-start');
  const initial=read(),startS=initial.clockS/clockScale;
  const distanceA=initial.distanceAmm,distanceB=initial.distanceBmm;
  const record={startS,T:0,N:0,rippleV,...cert,voltages:[[0,monitor()]],
   transmissionA:sourceCollection(distanceA,a,initial.aimAdeg),
   transmissionB:sourceCollection(distanceB,b,initial.aimBdeg,1,'B')};
  yield front();yield camera.hit('start','press');
  yield camera.lookAt(H.screen.center,0,76,2.75);
  while(read().running) {
   yield wait(120);
   const r=read();record.voltages.push([r.time/clockScale,monitor()]);
   summary.readings.push({channel:name,N:r.count,T:r.time,clock:r.clockS,monitorV:r.monitorV});
   note(name+'-raw',name+' raw gate',false);
  }
  const final=read();if(final.status!=='DONE'||final.overflow)throw Error('Raw gate incomplete');
  record.N=final.count;record.T=final.time/clockScale;
  summary.records??=[];summary.records.push(record);return record;
 }
 function* actions() {
  yield* photo('detector',coupledDetectorView());
  yield* photo('component-certificate',{target:[802,-228,2.1],horizontal:0,vertical:84,zoom:2.1});
  cert={...read().certificate};summary.certificate=cert;
  if(!read().power){yield front();yield camera.hit('power','press');}
  if(read().running){yield front();yield camera.hit('start','press');}
  const refs=[];
  for(let i=0;i<3;i++) {
   yield* adjust('monitor',i,mode,1);yield* photo('reference-'+i);
   refs.push(read().monitorV);summary.readings.push({channel:'reference-'+i,V:refs[i]});
  }
  const [zero,mid,one]=refs,curvature=2*(one-2*mid+zero),gain=2*(mid-zero)-curvature/2;
  decode=y=>2*(y-zero)/(gain+Math.sqrt(gain*gain+4*curvature*(y-zero)));
  yield* adjust('monitor',3,mode,1);
  yield* adjust('gate',60,()=>read().gateSeconds,60);
  if(read().input!=='REF'){yield front();yield camera.hit('input','press');}
  yield front();yield camera.hit('start','press');yield wait(120);yield* photo('clock-reference');
  const r=read();clockScale=1000*r.time/r.count;summary.clockReference={N:r.count,T:r.time,clockScale};
  yield front();yield camera.hit('input','press');
  yield* adjust('gate',1200,()=>read().gateSeconds,60);
  yield* adjust('distanceA',30,()=>read().distanceAmm,20);
  yield* adjust('distanceB',32,()=>read().distanceBmm,20);
  for(const id of ['A','B']) {
   const angle=Math.round(Math.atan2(H.sourceOffset,read()['distance'+id+'mm'])*1800/Math.PI)/10;
   yield* adjust('aim'+id,angle,()=>read()['aim'+id+'deg'],15);
  }
  yield* adjust('voltage',1000,()=>read().voltageV,100);yield wait(120);
  yield* photo('aligned-carriages',coupledDetectorView());
  yield* adjust('scopeSpan',20,()=>read().scopeSpanMs,10);
  yield* adjust('scopeGain',.1,()=>read().scopeGainV,.025);
  yield* adjust('scopeTrigger',0,()=>read().scopeTriggerV,.1);
  yield front();yield camera.hit('scopeCapture','press');yield wait(.1);
  const samples=[];
  for(const ms of [0,5,10,15,20]) {
   yield* adjust('scopeCursor',ms,()=>read().scopeCursorMs,10);
   yield* photo('ac-cursor-'+ms,coupledScopeView());
   const v=read().scopeCursorV;if(!Number.isFinite(v))throw Error('Unresolved raw AC cursor');
   samples.push(v);summary.readings.push({channel:'ac-cursor',ms,V:v});
  }
  const wtm=2*Math.PI*50*.12;
  rippleV=(Math.max(...samples)-Math.min(...samples))/2/cert.dividerRatio*Math.hypot(1,wtm)/wtm;
  const records=[];
  for(const [name,a,b] of [['closed',0,0],['source-a',90,0],['source-b',0,90],['combined',90,90]])
   records.push(yield* gate(name,a,b));
  const deadTime=coupledDeadTime(records)*1e6;
  summary.reduction={deadTime,rippleV,units:'microseconds',basis:'raw four-gate inverse'};
  note('result','Count gates and DC/AC measurements',false);
  yield {action:'answer',deadTime};
 }
 const iterator=actions();return {next:()=>iterator.next().value??null};
}
